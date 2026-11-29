# ZedBeans Java Syntax

A Zed extension that provides **syntax highlighting for `.java` files and nothing else**:
no language server, outline, indentation rules, bracket matching, comment toggling or runnables.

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
```

Zed loads the grammar from this repository through a `file://` URL plus `rev` in
`extension.toml`. After changing the grammar:

1. Commit.
2. Set `rev` to the new commit.
3. Click **Rebuild** on the extension in Zed's Extensions page.

Install it with the command palette: **`zed: install dev extension`**, then pick this directory.
