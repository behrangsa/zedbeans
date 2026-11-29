; Java .properties highlighting for Zed.
; Adapted from tree-sitter-grammars/tree-sitter-properties queries/highlights.scm (MIT).
; When several patterns capture the same node, the later one wins.

(comment) @comment

(key) @property

(value) @string

; Escapes in keys (`key\ with\ spaces`) and values (`\t`, `é`)
(key
  (escape) @string.escape)

(value
  (escape) @string.escape)

(property
  [
    "="
    ":"
  ] @operator)

; Array-style indices: servers[0]
((index) @number
  (#match? @number "^[0-9]+$"))

[
  "["
  "]"
] @punctuation.bracket

"." @punctuation.delimiter

; Spring / Maven style substitutions: ${name}, ${ENV_VAR:default}, ${key::secret}
(substitution
  (key) @variable)

((substitution
  (key) @constant)
  (#match? @constant "^[A-Z0-9_]+$"))

(substitution
  ":" @punctuation.special)

(substitution
  "::" @punctuation.special
  (secret) @embedded)

[
  "${"
  "}"
] @punctuation.special
