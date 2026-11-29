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

## Installation

This extension is not in the Zed registry. Install it as a dev extension from a clone:

```sh
git clone https://github.com/behrangsa/zedbeans.git ~/zed-extensions/zedbeans
```

In Zed, open the command palette, run **`zed: install dev extension`** and select the
cloned folder. Zed fetches the grammar from GitHub and compiles it; nothing else needs
to be installed. Keep the clone where it is: Zed links to it rather than copying it.

To update: `git pull` in the clone, then click **Rebuild** on the extension in Zed's
Extensions page.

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

Zed fetches the grammar from this GitHub repository: `repository` plus `rev` (and
`path = "tree-sitter-java"`) in `extension.toml`. `rev` must name a commit that
is already pushed. After changing the grammar:

1. Commit and push the grammar change.
2. Set `rev` in `extension.toml` to that commit, then commit and push again.
3. Click **Rebuild** on the extension in Zed's Extensions page.
