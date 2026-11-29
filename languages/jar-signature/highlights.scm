; JAR signature file (META-INF/*.SF) highlighting for Zed.
; Signature files use the manifest format: this is a copy of
; languages/manifest/highlights.scm and must stay identical below this header.
; When several patterns capture the same node, the later one wins.

(name) @property

":" @punctuation.delimiter

(value) @string

; Version numbers: Manifest-Version, Implementation-Version, Specification-Version, ...
(header
  name: (name) @property
  value: (value) @number
  (#match? @property "-Version$"))

; Class names
(header
  name: (name) @property
  value: (value) @type
  (#match? @property "^(Main-Class|Launcher-Agent-Class|Premain-Class|Agent-Class|Automatic-Module-Name)$"))

; Booleans: Multi-Release, Sealed, Can-Redefine-Classes, Enable-Native-Access, ...
(header
  value: (value) @boolean
  (#match? @boolean "^[ ]*(true|false)[ ]*$"))

; Structural headers: the version header that starts the main section and
; `Name`, which starts each per-entry section.
((name) @keyword
  (#match? @keyword "^(Manifest-Version|Signature-Version|Name)$"))
