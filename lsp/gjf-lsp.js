#!/usr/bin/env node
// Minimal, dependency-free Language Server that formats Java with google-java-format.
//
// Usage:
//   node gjf-lsp.js --gjf <path-to-native-google-java-format>
//   node gjf-lsp.js --java <path-to-java> --jar <path-to-google-java-format-all-deps.jar>
//
// It only provides textDocument/formatting and textDocument/rangeFormatting.
// Each request runs google-java-format once, with the document text on stdin.
"use strict";

const { spawn } = require("node:child_process");
const { appendFileSync } = require("node:fs");
const { fileURLToPath } = require("node:url");

// Set GJF_LSP_TRACE=/path/to/file to append every JSON-RPC message to that file.
const TRACE_FILE = process.env.GJF_LSP_TRACE;
function trace(direction, message) {
  if (!TRACE_FILE) return;
  try {
    appendFileSync(TRACE_FILE, `${new Date().toISOString()} ${direction} ${JSON.stringify(message)}\n`);
  } catch {
    // Tracing must never break the server.
  }
}

const FORMAT_TIMEOUT_MS = 30_000;

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === "--gjf" || key === "--java" || key === "--jar") {
      out[key.slice(2)] = argv[++i];
    }
  }
  if (!out.gjf && !(out.java && out.jar)) {
    process.stderr.write("usage: gjf-lsp.js --gjf <binary> | --java <java> --jar <jar>\n");
    process.exit(2);
  }
  return out;
}

const target = parseArgs(process.argv.slice(2));

// ---------------------------------------------------------------------------
// Options -> google-java-format flags
// ---------------------------------------------------------------------------

let options = {};

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Accept either the bare settings object or one nested under the server name.
function setOptions(value) {
  if (!isObject(value)) return;
  options = isObject(value["google-java-format"]) ? value["google-java-format"] : value;
}

function gjfFlags() {
  const flags = [];
  if (options.style === "aosp") flags.push("--aosp");
  else if (options.style === "google") flags.push("--google-style");
  if (Number.isInteger(options.maxLineLength) && options.maxLineLength > 0) {
    flags.push(`--max-line-length=${options.maxLineLength}`);
  }
  if (options.skipSortingImports) flags.push("--skip-sorting-imports");
  if (options.skipRemovingUnusedImports) flags.push("--skip-removing-unused-imports");
  if (options.skipReflowingLongStrings) flags.push("--skip-reflowing-long-strings");
  if (options.skipJavadocFormatting) flags.push("--skip-javadoc-formatting");
  if (options.skipReorderingModifiers) flags.push("--skip-reordering-modifiers");
  if (Array.isArray(options.extraArgs)) {
    for (const a of options.extraArgs) if (typeof a === "string") flags.push(a);
  }
  return flags;
}

// ---------------------------------------------------------------------------
// Running google-java-format
// ---------------------------------------------------------------------------

function runGjf(text, uri, extraFlags) {
  const args = [...gjfFlags(), ...extraFlags];
  try {
    if (uri.startsWith("file:")) args.push(`--assume-filename=${fileURLToPath(uri)}`);
  } catch {
    // Non-file URI: diagnostics just say <stdin>.
  }
  args.push("-");

  const [command, fullArgs] = target.gjf
    ? [target.gjf, args]
    : [target.java, ["-jar", target.jar, ...args]];

  return new Promise((resolve, reject) => {
    const child = spawn(command, fullArgs, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stdout = [];
    const stderr = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`google-java-format timed out after ${FORMAT_TIMEOUT_MS / 1000}s`));
    }, FORMAT_TIMEOUT_MS);

    child.stdout.on("data", (d) => stdout.push(d));
    child.stderr.on("data", (d) => stderr.push(d));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`failed to run ${command}: ${err.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(stdout).toString("utf8"));
      else reject(new Error(Buffer.concat(stderr).toString("utf8").trim() || `google-java-format exited with code ${code}`));
    });
    child.stdin.on("error", () => {}); // the process may exit before reading all input
    child.stdin.end(text, "utf8");
  });
}

// ---------------------------------------------------------------------------
// Text edits
// ---------------------------------------------------------------------------

// LSP position (UTF-16 code units, which is how JS strings index) for an offset.
function positionAt(text, offset) {
  let line = 0;
  let lineStart = 0;
  for (let i = 0; i < offset; i++) {
    const ch = text.charCodeAt(i);
    if (ch === 10 /* \n */) {
      line++;
      lineStart = i + 1;
    } else if (ch === 13 /* \r */) {
      if (text.charCodeAt(i + 1) === 10) continue; // \r\n: the \n ends the line
      line++;
      lineStart = i + 1;
    }
  }
  return { line, character: offset - lineStart };
}

function isHighSurrogate(c) { return c >= 0xd800 && c <= 0xdbff; }
function isLowSurrogate(c) { return c >= 0xdc00 && c <= 0xdfff; }

// A single edit covering only the region that differs, so the cursor and
// scroll position outside that region are left alone.
function minimalEdit(oldText, newText) {
  if (oldText === newText) return [];
  const max = Math.min(oldText.length, newText.length);
  let prefix = 0;
  while (prefix < max && oldText.charCodeAt(prefix) === newText.charCodeAt(prefix)) prefix++;
  // Don't split a surrogate pair or a \r\n line terminator.
  while (prefix > 0 && (isHighSurrogate(oldText.charCodeAt(prefix - 1)) ||
         (oldText.charCodeAt(prefix - 1) === 13 && oldText.charCodeAt(prefix) === 10))) prefix--;

  let suffix = 0;
  while (suffix < max - prefix &&
         oldText.charCodeAt(oldText.length - 1 - suffix) === newText.charCodeAt(newText.length - 1 - suffix)) suffix++;
  while (suffix > 0 && (isLowSurrogate(oldText.charCodeAt(oldText.length - suffix)) ||
         (oldText.charCodeAt(oldText.length - suffix) === 10 && oldText.charCodeAt(oldText.length - suffix - 1) === 13))) suffix--;

  return [{
    range: { start: positionAt(oldText, prefix), end: positionAt(oldText, oldText.length - suffix) },
    newText: newText.slice(prefix, newText.length - suffix),
  }];
}

// ---------------------------------------------------------------------------
// JSON-RPC over stdio
// ---------------------------------------------------------------------------

function send(message) {
  trace("->", message);
  const body = JSON.stringify({ jsonrpc: "2.0", ...message });
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`);
}

function respond(id, result) { send({ id, result }); }
function respondError(id, code, message) { send({ id, error: { code, message } }); }
function log(type, message) { send({ method: "window/logMessage", params: { type, message } }); }

const ErrorCodes = { MethodNotFound: -32601, InvalidParams: -32602, InvalidRequest: -32600, RequestFailed: -32803 };
const MessageType = { Error: 1, Warning: 2, Info: 3 };

const documents = new Map();
let shutdownRequested = false;
let clientSupportsConfiguration = false;

// Requests this server sends to the client, keyed by id.
let nextRequestId = 1;
const pendingRequests = new Map();
function request(method, params, onResult) {
  const id = `gjf-${nextRequestId++}`;
  pendingRequests.set(id, onResult);
  send({ id, method, params });
}

// Pull the current settings from the client (workspace/configuration).
// Zed answers from the extension's workspace configuration, which is the
// `lsp.google-java-format.settings` object.
function pullConfiguration() {
  if (!clientSupportsConfiguration) return;
  request("workspace/configuration", { items: [{ section: "google-java-format" }, {}] }, (result) => {
    if (Array.isArray(result)) {
      const found = result.find(isObject);
      if (found) setOptions(found);
    }
  });
}

async function format(id, params, extraFlags) {
  const uri = params?.textDocument?.uri;
  const text = documents.get(uri);
  if (text === undefined) {
    respondError(id, ErrorCodes.InvalidParams, `unknown document: ${uri}`);
    return;
  }
  try {
    const formatted = await runGjf(text, uri, extraFlags);
    // Only apply if the document didn't change while formatting.
    if (documents.get(uri) !== text) {
      respondError(id, ErrorCodes.RequestFailed, "document changed while formatting");
      return;
    }
    respond(id, minimalEdit(text, formatted));
  } catch (err) {
    log(MessageType.Error, `google-java-format: ${err.message}`);
    respondError(id, ErrorCodes.RequestFailed, `google-java-format: ${err.message}`);
  }
}

function handle(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;

  // A response to one of our own requests.
  if (method === undefined) {
    const onResult = pendingRequests.get(id);
    pendingRequests.delete(id);
    if (onResult && msg.error === undefined) onResult(msg.result);
    return;
  }

  switch (method) {
    case "initialize":
      clientSupportsConfiguration = params?.capabilities?.workspace?.configuration === true;
      setOptions(params?.initializationOptions);
      respond(id, {
        capabilities: {
          textDocumentSync: { openClose: true, change: 1 /* Full */ },
          documentFormattingProvider: true,
          documentRangeFormattingProvider: true,
        },
        serverInfo: { name: "google-java-format", version: "zedbeans" },
      });
      return;
    case "initialized":
      pullConfiguration();
      return;
    case "workspace/didChangeConfiguration":
      // Push model: settings in the notification. Pull model: settings is
      // null/empty and the server is expected to ask. Support both.
      setOptions(params?.settings);
      pullConfiguration();
      return;
    case "textDocument/didOpen":
      documents.set(params.textDocument.uri, params.textDocument.text);
      return;
    case "textDocument/didChange": {
      const changes = params.contentChanges || [];
      if (changes.length > 0) documents.set(params.textDocument.uri, changes[changes.length - 1].text);
      return;
    }
    case "textDocument/didClose":
      documents.delete(params.textDocument.uri);
      return;
    case "textDocument/formatting":
      format(id, params, []);
      return;
    case "textDocument/rangeFormatting": {
      const start = params.range.start.line;
      let end = params.range.end.line;
      if (params.range.end.character === 0 && end > start) end--; // selection ends at start of next line
      format(id, params, [`--lines=${start + 1}:${end + 1}`]);
      return;
    }
    case "shutdown":
      shutdownRequested = true;
      respond(id, null);
      return;
    case "exit":
      process.exit(shutdownRequested ? 0 : 1);
      return;
    default:
      if (isRequest) respondError(id, ErrorCodes.MethodNotFound, `unsupported method: ${method}`);
      // Unknown notifications ($/cancelRequest, $/setTrace, ...) are ignored.
  }
}

let buffer = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) return;
    const header = buffer.subarray(0, headerEnd).toString("ascii");
    const match = /Content-Length:\s*(\d+)/i.exec(header);
    if (!match) {
      // Malformed header: drop it and resynchronise.
      buffer = buffer.subarray(headerEnd + 4);
      continue;
    }
    const length = Number(match[1]);
    const bodyStart = headerEnd + 4;
    if (buffer.length < bodyStart + length) return;
    const body = buffer.subarray(bodyStart, bodyStart + length).toString("utf8");
    buffer = buffer.subarray(bodyStart + length);
    let msg;
    try {
      msg = JSON.parse(body);
    } catch (err) {
      process.stderr.write(`gjf-lsp: invalid JSON: ${err.message}\n`);
      continue;
    }
    trace("<-", msg);
    try {
      handle(msg);
    } catch (err) {
      process.stderr.write(`gjf-lsp: ${err.stack || err}\n`);
      if (msg.id !== undefined && msg.id !== null) respondError(msg.id, ErrorCodes.InvalidRequest, String(err.message || err));
    }
  }
});

process.stdin.on("end", () => process.exit(shutdownRequested ? 0 : 1));
