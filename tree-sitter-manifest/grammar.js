/**
 * @file Tree-sitter grammar for JAR manifest files (META-INF/MANIFEST.MF)
 * @license MIT
 *
 * Follows the JAR File Specification:
 *   section:      *header +newline
 *   header:       name ":" value
 *   name:         alphanum *headerchar          (headerchar = alphanum | "-" | "_")
 *   value:        SPACE *otherchar newline *continuation
 *   continuation: SPACE *otherchar newline
 *
 * The grammar is lenient because it is used for highlighting, not validation:
 * the space after ":" is optional, the 72-byte line limit is not enforced, and
 * the last line may lack a newline.
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const NEWLINE = /\r\n|\r|\n/;

module.exports = grammar({
  name: 'manifest',

  extras: _ => [],

  rules: {
    // Blank lines separate the main section from the per-entry sections.
    manifest: $ => repeat(choice($.section, $._newline)),

    section: $ => prec.right(repeat1($.header)),

    header: $ => prec.right(seq(
      field('name', $.name),
      ':',
      optional(field('value', $.value)),
      optional($._newline),
    )),

    name: _ => /[A-Za-z0-9][A-Za-z0-9_-]*/,

    value: $ => choice(
      seq($._chunk, repeat($._continuation)),
      repeat1($._continuation),
    ),

    // Higher lexical precedence than `name`: right after ":" both are valid.
    _chunk: _ => token(prec(1, /[^\r\n]+/)),

    // A line starting with a single space continues the previous value.
    _continuation: _ => token(seq(NEWLINE, ' ', /[^\r\n]*/)),

    _newline: _ => NEWLINE,
  },
});
