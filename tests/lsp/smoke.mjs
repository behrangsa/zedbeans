// End-to-end test of lsp/gjf-lsp.js: drives it over stdio the way Zed does and
// compares results with running google-java-format directly.
//
//   node tests/lsp/smoke.mjs /path/to/google-java-format
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const gjf = process.argv[2] || process.env.GJF;
if (!gjf) {
  console.error("usage: node tests/lsp/smoke.mjs <google-java-format binary>");
  process.exit(2);
}

const gjfDirect = (text, args = []) =>
  execFileSync(gjf, [...args, "-"], { input: text, encoding: "utf8" });

// --- minimal LSP client -------------------------------------------------------
// `configuration` (optional) is what this fake client answers to the server's
// workspace/configuration requests, like Zed does from the extension's settings.
function startServer({ configuration } = {}) {
  const child = spawn(process.execPath, [path.join(root, "lsp/gjf-lsp.js"), "--gjf", gjf], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  let buf = Buffer.alloc(0);
  let nextId = 1;
  const pending = new Map();
  const notifications = [];
  const configWaiters = [];
  let write;
  child.stdout.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      const end = buf.indexOf("\r\n\r\n");
      if (end < 0) return;
      const len = Number(/Content-Length: (\d+)/i.exec(buf.subarray(0, end).toString())[1]);
      if (buf.length < end + 4 + len) return;
      const msg = JSON.parse(buf.subarray(end + 4, end + 4 + len).toString("utf8"));
      buf = buf.subarray(end + 4 + len);
      if (msg.method === "workspace/configuration" && msg.id !== undefined) {
        write({ id: msg.id, result: msg.params.items.map((item) => (item.section ? null : configuration ?? null)) });
        configWaiters.splice(0).forEach((resolve) => resolve(msg));
      } else if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else notifications.push(msg);
    }
  });
  write = (msg) => {
    const body = JSON.stringify({ jsonrpc: "2.0", ...msg });
    child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  };
  const request = (method, params) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      write({ id, method, params });
    });
  const notify = (method, params) => write({ method, params });
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  const nextConfigurationRequest = () => new Promise((resolve) => configWaiters.push(resolve));
  return { request, notify, exited, notifications, nextConfigurationRequest };
}

// --- applying LSP edits -----------------------------------------------------------
function offsetAt(text, { line, character }) {
  let l = 0, i = 0;
  while (l < line && i < text.length) {
    const c = text[i++];
    if (c === "\r") { if (text[i] === "\n") i++; l++; }
    else if (c === "\n") l++;
  }
  return i + character;
}
function applyEdits(text, edits) {
  const sorted = [...edits].sort((a, b) => offsetAt(text, b.range.start) - offsetAt(text, a.range.start));
  for (const e of sorted) {
    text = text.slice(0, offsetAt(text, e.range.start)) + e.newText + text.slice(offsetAt(text, e.range.end));
  }
  return text;
}

// --- tests ----------------------------------------------------------------------------
let failures = 0;
async function test(name, fn) {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (err) { failures++; console.log(`FAIL ${name}\n     ${err.message.split("\n").join("\n     ")}`); }
}

const fixture = path.join(root, "tests/fixtures/Unformatted.java");
const uri = pathToFileURL(fixture).href;
const messy = readFileSync(fixture, "utf8");

async function session(initializationOptions, body, { configuration, capabilities = {} } = {}) {
  const s = startServer({ configuration });
  const init = await s.request("initialize", { processId: process.pid, rootUri: null, capabilities, initializationOptions });
  s.notify("initialized", {});
  await body(s, init);
  await s.request("shutdown", null);
  s.notify("exit", null);
  assert.equal(await s.exited, 0, "server should exit with 0 after shutdown+exit");
}

await test("initialize advertises formatting capabilities", () =>
  session(undefined, async (_s, init) => {
    assert.equal(init.result.capabilities.documentFormattingProvider, true);
    assert.equal(init.result.capabilities.documentRangeFormattingProvider, true);
  }));

await test("formatting matches google-java-format output", () =>
  session(undefined, async (s) => {
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: messy } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: { tabSize: 2, insertSpaces: true } });
    assert.ok(Array.isArray(res.result), JSON.stringify(res.error));
    assert.equal(applyEdits(messy, res.result), gjfDirect(messy));
  }));

await test("already formatted document yields no edits", () =>
  session(undefined, async (s) => {
    const clean = gjfDirect(messy);
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: clean } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.deepEqual(res.result, []);
  }));

await test("didChange (full sync) is used for formatting", () =>
  session(undefined, async (s) => {
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: "class A{}\n" } });
    s.notify("textDocument/didChange", { textDocument: { uri, version: 2 }, contentChanges: [{ text: messy }] });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.equal(applyEdits(messy, res.result), gjfDirect(messy));
  }));

await test("CRLF line endings and non-BMP characters produce correct edits", () =>
  session(undefined, async (s) => {
    const text = 'class   U {\r\n  String s = "\u{1F600} smile";   void f( ){ int x=1;}\r\n}\r\n';
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.equal(applyEdits(text, res.result), gjfDirect(text));
  }));

await test("aosp style via initializationOptions", () =>
  session({ style: "aosp" }, async (s) => {
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: messy } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.equal(applyEdits(messy, res.result), gjfDirect(messy, ["--aosp"]));
  }));

await test("options via workspace/didChangeConfiguration", () =>
  session(undefined, async (s) => {
    s.notify("workspace/didChangeConfiguration", { settings: { style: "aosp", maxLineLength: 80, skipRemovingUnusedImports: true } });
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: messy } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.equal(applyEdits(messy, res.result),
      gjfDirect(messy, ["--aosp", "--max-line-length=80", "--skip-removing-unused-imports"]));
  }));

await test("options pulled via workspace/configuration (Zed's model)", () =>
  session(undefined, async (s) => {
    // Initial pull after `initialized`.
    await s.nextConfigurationRequest();
    // Zed sends didChangeConfiguration without the settings; the server must pull them.
    const pulled = s.nextConfigurationRequest();
    s.notify("workspace/didChangeConfiguration", { settings: null });
    await pulled;
    await new Promise((r) => setTimeout(r, 50)); // let the server process the response
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: messy } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.equal(applyEdits(messy, res.result), gjfDirect(messy, ["--aosp"]));
  }, { configuration: { style: "aosp" }, capabilities: { workspace: { configuration: true } } }));

await test("range formatting only touches the selected lines", () =>
  session(undefined, async (s) => {
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: messy } });
    const range = { start: { line: 11, character: 0 }, end: { line: 12, character: 0 } }; // the `add` method line
    const res = await s.request("textDocument/rangeFormatting", { textDocument: { uri }, range, options: {} });
    assert.ok(Array.isArray(res.result), JSON.stringify(res.error));
    assert.equal(applyEdits(messy, res.result), gjfDirect(messy, ["--lines=12:12"]));
    assert.notEqual(applyEdits(messy, res.result), gjfDirect(messy));
  }));

await test("syntax error returns an error and no edits", () =>
  session(undefined, async (s) => {
    const broken = "class B { void f( { }\n";
    s.notify("textDocument/didOpen", { textDocument: { uri, languageId: "java", version: 1, text: broken } });
    const res = await s.request("textDocument/formatting", { textDocument: { uri }, options: {} });
    assert.equal(res.result, undefined);
    assert.equal(res.error.code, -32803);
    assert.match(res.error.message, /Unformatted\.java:1:/, "error should name the file via --assume-filename");
    assert.ok(s.notifications.some((n) => n.method === "window/logMessage" && n.params.type === 1));
  }));

await test("unknown request gets MethodNotFound", () =>
  session(undefined, async (s) => {
    const res = await s.request("textDocument/hover", { textDocument: { uri }, position: { line: 0, character: 0 } });
    assert.equal(res.error.code, -32601);
  }));

console.log(failures ? `\n${failures} test(s) failed` : "\nall tests passed");
process.exit(failures ? 1 : 0);
