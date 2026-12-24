# makefun-whitespace-1224f

[![make.fun · u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/yyyu07/makefun-whitespace-1224f/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/yyyu07/makefun-whitespace-1224f/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)

Fast byte-level Node 22 whitespace normalizer: collapses space/tab runs, trims lines, preserves newline structure exactly. Entry for the [bounty on make.fun](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36).

# Whitespace Squeezer

Fastest Node 22 whitespace normalizer. `main.ts` runs with no arguments:
it finds the single `.in` file in `/input`, normalizes it, and writes
`/output/<same-id>.out` (creating `/output` if needed).

Normalization: every run of spaces/tabs collapses to a single space, each
line is trimmed of leading/trailing spaces/tabs, empty lines stay empty,
and the newline structure is preserved exactly (no trailing newline is
added). Only space (0x20) and tab (0x09) count as whitespace — BOM, NBSP,
ideographic space, VT, FF, and all other bytes pass through unchanged.

## Approach

- Byte-level processing on a `Buffer`: space/tab/newline are ASCII and
  UTF-8 multibyte bytes (>= 0x80) can never collide with them, so no
  decoding is needed and non-whitespace bytes stay byte-identical.
- Single linear pass with in-place compaction (output is never longer
  than input), so no input-sized extra allocation and no quadratic
  behaviour on runs of 200,000 blanks.
- A three-state machine (line start / content / blank run) writes the
  collapsed space eagerly and steps the write cursor back if the line
  ends first, which handles leading/trailing trim and run collapsing.
- Two interchangeable loops — a plain byte loop for prose-like input and
  a run-scanning loop using `copyWithin` memmoves for long words/lines
  or huge blank runs — selected by sampling three 8 KiB windows.
- Minimal startup: only `node:fs` is imported.

Local testing fallback: `node main.ts <file> > out` when `/input` does
not exist.
