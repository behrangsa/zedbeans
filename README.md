# ZedBeans Java

A Zed extension for Java projects that provides:

- **Syntax highlighting** for `.java` files, covering every final Java language feature through Java 27.
- **Formatting** for `.java` files with the latest [google-java-format](https://github.com/google/google-java-format).
- **Syntax highlighting** for `.properties` files, JAR manifests (`MANIFEST.MF`) and JAR signature files (`*.SF`).

It has no outline, indentation rules, bracket matching, comment toggling, runnables,
code completion or diagnostics. Only `.java` files are formatted.

## Language coverage

It covers every **final** Java language feature through **Java 27**. Preview and incubator features are deliberately left out.
JDK 26 and 27 added no final syntax, so the newest constructs come from Java 25:

| Java | Feature |
|------|---------|
| 25 | Module import declarations (`import module java.base;`, JEP 511) |
| 25 | Compact source files and instance `main` methods (JEP 512) |
| 25 | Flexible constructor bodies: statements before `super(...)`/`this(...)` (JEP 513) |
| 22 | Unnamed variables and patterns (`_`) |
| 21 | Record patterns, pattern matching for `switch`, `case null, default`, `when` guards |
| 17 | `sealed` / `non-sealed` / `permits` |
| 16 | Records, pattern matching for `instanceof` |
| 15 | Text blocks (including the `\s` and `\<newline>` escapes) |
| 14 | Switch expressions and `yield` |
| 9–11 | Modules (`module-info.java`), `var` |
| ≤ 8 | Everything else: generics, annotations, lambdas, method references, … |

## Properties and manifests

| Language | Files | Grammar |
|----------|-------|---------|
| Java Properties | `*.properties` | [tree-sitter-grammars/tree-sitter-properties](https://github.com/tree-sitter-grammars/tree-sitter-properties) (MIT), used unmodified |
| JAR Manifest | `MANIFEST.MF`, `manifest.mf` | `tree-sitter-manifest/` in this repository |
| JAR Signature File | `*.SF` | `tree-sitter-manifest/` (same grammar) |

`.properties` highlighting covers:
- comments (`#`, `!`)
- keys, separators (`=`, `:`, whitespace) and values
- escapes, in keys as well as values
- line continuations
- `list[0]` indices
- Spring/Maven `${NAME:default}` substitutions

Manifest highlighting covers:
- header names and values, with continuation lines
- `Manifest-Version` and the `Name:` header that starts each per-entry section
- version numbers and class names (`Main-Class`, `Premain-Class`, …)
- `true`/`false` values

JAR signature files (`META-INF/*.SF`, written by `jarsigner`) use the manifest format. They
show up as their own language but get the same highlighting.

None of these file types are formatted: google-java-format only handles Java source.

## Formatting

The extension registers a language server named `google-java-format`. Its only job is
`textDocument/formatting` and `textDocument/rangeFormatting`. It's a small Node.js shim
(`lsp/gjf-lsp.js`, run with Zed's bundled Node), and each format request pipes the buffer
through google-java-format once.

When the server starts, the extension downloads the **latest google-java-format
release** from GitHub into its work directory. New releases are picked up on the next
Zed restart. If GitHub can't be reached, it uses the version it downloaded last.

| Platform | What's used |
|----------|-------------|
| Linux x86-64 / arm64, macOS Apple Silicon, Windows x86-64 | GraalVM native binary (no JDK needed) |
| Anything else, e.g. Intel macOS | `-all-deps.jar`, run with a JDK 21+ from `JAVA_HOME` or `PATH` |

### Required setting

Zed formats Java with Prettier by default. To use google-java-format instead, add this
to your Zed settings:

```jsonc
"languages": {
  "Java": {
    "formatter": { "language_server": { "name": "google-java-format" } }
    // "format_on_save": "on"   // optional
  }
}
```

Then run **`editor: format`** (Ctrl-Shift-I / Cmd-Shift-I). Formatting a selection uses
`--lines` and touches only those lines. If the file doesn't parse, nothing changes and
the error from google-java-format is written to Zed's log (`zed: open log`).

### Options

```jsonc
"lsp": {
  "google-java-format": {
    // Optional: use a specific binary or -all-deps.jar instead of the latest release.
    "binary": { "path": "/opt/google-java-format/google-java-format" },
    "settings": {
      "style": "google",                   // or "aosp" (4-space indentation)
      "maxLineLength": 100,
      "skipSortingImports": false,
      "skipRemovingUnusedImports": false,
      "skipReflowingLongStrings": false,
      "skipJavadocFormatting": false,
      "skipReorderingModifiers": false,
      "extraArgs": []                      // any other google-java-format flags
    }
  }
}
```

Changes to `settings` apply to the next format request; no restart is needed.

**Troubleshooting.** To log every message between Zed and the formatter server, set
`"binary": { "env": { "GJF_LSP_TRACE": "/tmp/gjf-lsp-trace.log" } }` under
`lsp.google-java-format`, then run `editor: restart language server`.

## Installation

This extension is not in the Zed registry. Install it as a dev extension from a clone:

```sh
git clone https://github.com/behrangsa/zedbeans.git ~/zed-extensions/zedbeans
```

In Zed, open the command palette, run **`zed: install dev extension`** and select the
cloned folder. Zed fetches the grammar from GitHub and compiles the grammar and the Rust extension. This needs
[Rust](https://rustup.rs) installed via rustup. Keep the clone where it is: Zed links to it rather than copying it.

To update: `git pull` in the clone, then click **Rebuild** on the extension in Zed's
Extensions page. Rebuilding stops the formatter server, and Zed doesn't restart it for
Java files that are already open. Run `editor: restart language server`, or reopen them.

## Grammar

`tree-sitter-java/` is a fork of
[tree-sitter/tree-sitter-java](https://github.com/tree-sitter/tree-sitter-java)
at commit `e10607b45ff745f5f876bfa3e94fbcc6b44bdc11` (v0.23.5). Changes:

- Added `import module <name>;` (JEP 511).
- `constructor_body` accepts statements before the explicit constructor invocation (JEP 513).
- `case P1, P2 [when g]` (several patterns per label), `case null, default` and `_` in type patterns.
- Removed String Templates (`STR."…"`, `\{…}`), a preview feature that was withdrawn.
- Escape sequences: `\uXXXX` with repeated `u`s, and the same escape node inside text blocks.

## Development

```sh
cd tree-sitter-java
npm install
npm run generate   # tree-sitter generate --abi 14
npm test           # corpus tests, including test/corpus/java25.txt
npx tree-sitter parse --quiet ../tests/fixtures/*.java              # must print nothing
npx tree-sitter query ../languages/java/highlights.scm ../tests/fixtures/Showcase.java
cd ..

# manifest grammar
cd tree-sitter-manifest && npx tree-sitter generate --abi 14 && npx tree-sitter test && cd ..

# formatter
cargo build --release --target wasm32-wasip2    # the Rust extension (src/lib.rs)
node tests/lsp/smoke.mjs /path/to/google-java-format   # LSP shim end-to-end tests
```

Building the extension needs Rust with the `wasm32-wasip2` target
(`rustup target add wasm32-wasip2`). Zed compiles it itself when you install or rebuild the dev extension.

Zed fetches the grammar from this GitHub repository: `repository` plus `rev` (and
`path = "tree-sitter-java"`) in `extension.toml`. `rev` must name a commit that
is already pushed. After changing the grammar:

1. Commit and push the grammar change.
2. Set `rev` in `extension.toml` to that commit, then commit and push again.
3. Click **Rebuild** on the extension in Zed's Extensions page.
