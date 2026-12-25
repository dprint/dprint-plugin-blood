# dprint-plugin-blood

[![npm version](https://img.shields.io/npm/v/@dprint/blood.svg)](https://www.npmjs.com/package/@dprint/blood) [![CI](https://github.com/dprint/dprint-plugin-blood/workflows/CI/badge.svg)](https://github.com/dprint/dprint-plugin-blood/actions?query=workflow%3ACI)

[Blood](https://github.com/anomalyco/blood) code formatter plugin for [dprint](https://github.com/dprint/dprint), written in Blood itself and compiled to a zero-import WebAssembly module. It formats `.blood` source and manifest files (`package.blood`, `workspace.blood`).

## Install

[Install](https://dprint.dev/install/) and [setup](https://dprint.dev/setup/) dprint.

Then in your project's directory with a dprint.json file, run:

```shellsession
dprint add blood
```

## Configuration

To add configuration, specify a `"blood"` key in your `dprint.json`:

```jsonc
{
  "blood": {
    "lineWidth": 100,
    "indentWidth": 4,
    "trailingCommas": "onlyMultiLine",
  },
  "plugins": [
    // ...etc...
  ],
}
```

| Option                               | Default                   | Description                                                                                     |
| ------------------------------------ | ------------------------- | ----------------------------------------------------------------------------------------------- |
| `lineWidth`                          | `100`                     | Target maximum line width.                                                                      |
| `useTabs`                            | `false`                   | Indent with tabs instead of spaces.                                                             |
| `indentWidth`                        | `4`                       | Number of spaces per indent level (or tab width when wrapping).                                 |
| `newLineKind`                        | `"auto"`                  | `"auto"`, `"lf"`, or `"crlf"`.                                                                  |
| `bracePosition`                      | `"sameLineUnlessHanging"` | `"sameLine"`, `"nextLine"`, or `"sameLineUnlessHanging"`.                                       |
| `singleLineBlocks`                   | `"maintain"`              | `"maintain"`, `"never"`, or `"prefer"` for single-expression `{ ... }` blocks.                  |
| `effectsPosition`                    | `"nextLine"`              | `"maintain"`, `"sameLine"`, or `"nextLine"` for `needs` and `fails` clauses.                    |
| `contractsPosition`                  | `"nextLine"`              | `"maintain"`, `"sameLine"`, or `"nextLine"` for `requires`/`ensures` clauses.                   |
| `blankLinesBetweenItems`             | `"maintain"`              | `"maintain"` (group compact items) or `"always"` (separate every top-level item).               |
| `nextControlFlowPosition`            | `"sameLine"`              | `"sameLine"` or `"nextLine"` for `else` and `catch`.                                            |
| `operatorPosition`                   | `"nextLine"`              | `"nextLine"` or `"sameLine"` for wrapped binary operators.                                      |
| `binaryExpression.linePerExpression` | `false`                   | Place every operand of a wrapped binary expression on its own line.                             |
| `memberExpression.linePerExpression` | `false`                   | Place each step in a wrapped member or call chain on its own line.                              |
| `spaceSurroundingProperties`         | `true`                    | Add spaces inside single-line braced property/item lists (`{ x: 1 }` vs `{x: 1}`).              |
| `preferSingleLine`                   | `false`                   | Collapse multi-line lists onto a single line when they fit within `lineWidth`.                  |
| `trailingCommas`                     | `"onlyMultiLine"`         | `"never"`, `"always"`, or `"onlyMultiLine"`.                                                    |
| `semicolons`                         | `false`                   | `false` / `"asi"` (omit optional semicolons) or `true` / `"prefer"` (emit trailing semicolons). |
| `commentLine.forceSpaceAfterSlashes` | `true`                    | Ensure a space after `//` and `///` comment slashes.                                            |
| `ignoreNodeCommentText`              | `"dprint-ignore"`         | Leading comment directive to leave the next item, member, or statement as-is.                   |
| `ignoreFileCommentText`              | `"dprint-ignore-file"`    | Top-of-file comment directive to skip formatting the entire file.                               |

Range formatting is supported, and files with syntax errors report the line and column of the error rather than reformatting invalid code.

## JS Formatting API

- [JS Formatter](https://github.com/dprint/js-formatter) - Browser/Deno and Node
- [npm package](https://www.npmjs.com/package/@dprint/blood)

## Development

The plugin is implemented in Blood (`src/doc/`, `src/fmt/`, `src/plugin/`) and uses Blood's canonical parser programmatically extracted and patched from the `vendor/blood` git submodule (`scripts/sync_parser.ts`) to expose comments, shebangs, BOMs, token streams, and un-desugared syntax metadata.

Prerequisites: Blood `0.0.20`, Clang, LLD (`wasm-ld`), and Deno.

```sh
# initialize the upstream Blood submodule
git submodule update --init --depth 1

# regenerate and verify the extracted parser in src/parser/
deno task sync-parser
deno task check-parser

# type-check and build the Wasm module
blood check
deno task build

# run spec tests and the full upstream Blood corpus check against the Wasm module
deno task test
deno task test-corpus
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
