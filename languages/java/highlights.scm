; Java syntax highlighting for Zed.
;
; Ordering: general patterns first, specific ones later. When several patterns
; capture the same node, the later one wins.
; Only capture names supported by Zed themes are used.

; ---------------------------------------------------------------------------
; Identifiers (fallbacks)
; ---------------------------------------------------------------------------

(identifier) @variable

; Capitalised identifiers are conventionally types (e.g. `Math.max`,
; `import java.util.List;`, `provides a.Plugin with b.Impl;`)
((identifier) @type
  (#match? @type "^[A-Z]"))

; Conventional constant names (ALL_CAPS)
((identifier) @constant
  (#match? @constant "^_*[A-Z][A-Z0-9_]+$"))

; ---------------------------------------------------------------------------
; Types
; ---------------------------------------------------------------------------

(type_identifier) @type

[
  (boolean_type)
  (integral_type)
  (floating_point_type)
  (void_type)
] @type.builtin

; `var` (Java 10 local variable type inference) is a reserved type name
((type_identifier) @keyword
  (#eq? @keyword "var"))

(class_declaration
  name: (identifier) @type)

(interface_declaration
  name: (identifier) @type)

(enum_declaration
  name: (identifier) @type)

(record_declaration
  name: (identifier) @type)

(annotation_type_declaration
  name: (identifier) @type)

(type_parameter
  (type_identifier) @type)

; Capitalised qualifiers are usually types: Foo.bar, Foo.baz(), Foo::qux
((field_access
  object: (identifier) @type)
  (#match? @type "^[A-Z]"))

((method_invocation
  object: (identifier) @type)
  (#match? @type "^[A-Z]"))

((method_reference
  .
  (identifier) @type)
  (#match? @type "^[A-Z]"))

((scoped_identifier
  scope: (identifier) @type)
  (#match? @type "^[A-Z]"))

; Record patterns: `case Point(var x, _)`
(record_pattern
  (identifier) @type)

; Re-apply constant styling for ALL_CAPS qualifiers such as `CONSTANTS.X`
((field_access
  object: (identifier) @constant)
  (#match? @constant "^_*[A-Z][A-Z0-9_]+$"))

; ---------------------------------------------------------------------------
; Functions, methods and constructors
; ---------------------------------------------------------------------------

(method_declaration
  name: (identifier) @function)

(annotation_type_element_declaration
  name: (identifier) @function)

(method_invocation
  name: (identifier) @function)

(method_reference
  (identifier) @function .)

(constructor_declaration
  name: (identifier) @constructor)

(compact_constructor_declaration
  name: (identifier) @constructor)

(object_creation_expression
  type: (type_identifier) @constructor)

(object_creation_expression
  type: (generic_type
    (type_identifier) @constructor))

(method_reference
  "new" @constructor)

; ---------------------------------------------------------------------------
; Variables, parameters, fields
; ---------------------------------------------------------------------------

(formal_parameter
  name: (identifier) @variable.parameter)

(spread_parameter
  (variable_declarator
    name: (identifier) @variable.parameter))

(catch_formal_parameter
  name: (identifier) @variable.parameter)

(lambda_expression
  parameters: (identifier) @variable.parameter)

(inferred_parameters
  (identifier) @variable.parameter)

(receiver_parameter
  (identifier) @variable.parameter)

(field_declaration
  declarator: (variable_declarator
    name: (identifier) @property))

(field_access
  field: (identifier) @property)

(element_value_pair
  key: (identifier) @property)

((field_declaration
  declarator: (variable_declarator
    name: (identifier) @constant))
  (#match? @constant "^_*[A-Z][A-Z0-9_]+$"))

((field_access
  field: (identifier) @constant)
  (#match? @constant "^_*[A-Z][A-Z0-9_]+$"))

(enum_constant
  name: (identifier) @variant)

[
  (this)
  (super)
] @variable.special

; Unnamed variables and patterns (Java 22): `_`
(underscore_pattern) @variable.special

((identifier) @variable.special
  (#eq? @variable.special "_"))

; ---------------------------------------------------------------------------
; Annotations
; ---------------------------------------------------------------------------

(annotation
  "@" @attribute
  name: (identifier) @attribute)

(annotation
  "@" @attribute
  name: (scoped_identifier
    (identifier) @attribute))

(marker_annotation
  "@" @attribute
  name: (identifier) @attribute)

(marker_annotation
  "@" @attribute
  name: (scoped_identifier
    (identifier) @attribute))

"@interface" @keyword

; ---------------------------------------------------------------------------
; Labels
; ---------------------------------------------------------------------------

(labeled_statement
  (identifier) @label)

(break_statement
  (identifier) @label)

(continue_statement
  (identifier) @label)

; ---------------------------------------------------------------------------
; Packages, imports and modules
; ---------------------------------------------------------------------------

(package_declaration
  (identifier) @variable)

(module_declaration
  name: (identifier) @variable)

; ---------------------------------------------------------------------------
; Literals
; ---------------------------------------------------------------------------

[
  (decimal_integer_literal)
  (hex_integer_literal)
  (octal_integer_literal)
  (binary_integer_literal)
  (decimal_floating_point_literal)
  (hex_floating_point_literal)
] @number

(string_literal) @string

(character_literal) @string.special

(escape_sequence) @string.escape

[
  (true)
  (false)
] @boolean

(null_literal) @constant.builtin

; ---------------------------------------------------------------------------
; Keywords
; ---------------------------------------------------------------------------

[
  "abstract"
  "assert"
  "break"
  "case"
  "catch"
  "class"
  "continue"
  "default"
  "do"
  "else"
  "enum"
  "extends"
  "final"
  "finally"
  "for"
  "if"
  "implements"
  "import"
  "instanceof"
  "interface"
  "native"
  "new"
  "non-sealed"
  "package"
  "permits"
  "private"
  "protected"
  "public"
  "record"
  "return"
  "sealed"
  "static"
  "strictfp"
  "switch"
  "synchronized"
  "throw"
  "throws"
  "transient"
  "try"
  "volatile"
  "when"
  "while"
  "yield"
  ; module declarations / module imports (contextual keywords)
  "exports"
  "module"
  "open"
  "opens"
  "provides"
  "requires"
  "to"
  "transitive"
  "uses"
  "with"
] @keyword

; ---------------------------------------------------------------------------
; Operators and punctuation
; ---------------------------------------------------------------------------

[
  "="
  "+="
  "-="
  "*="
  "/="
  "%="
  "&="
  "|="
  "^="
  "<<="
  ">>="
  ">>>="
  "=="
  "!="
  "<"
  "<="
  ">"
  ">="
  "+"
  "-"
  "*"
  "/"
  "%"
  "++"
  "--"
  "&"
  "|"
  "^"
  "~"
  "<<"
  ">>"
  ">>>"
  "&&"
  "||"
  "!"
  "?"
  ":"
  "->"
  "::"
] @operator

(asterisk) @operator

; Generic angle brackets are punctuation, not comparison operators
(type_arguments
  [
    "<"
    ">"
  ] @punctuation.bracket)

(type_parameters
  [
    "<"
    ">"
  ] @punctuation.bracket)

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

[
  ";"
  ","
  "."
  "..."
] @punctuation.delimiter

; ---------------------------------------------------------------------------
; Comments (last, so nothing inside overrides them)
; ---------------------------------------------------------------------------

[
  (line_comment)
  (block_comment)
] @comment

((block_comment) @comment.doc
  (#match? @comment.doc "^/\\*\\*[^/]"))
