// Whitespace Squeezer — fastest Node 22 normalizer.
//
// Byte-level, single pass, in-place compaction: the output is never longer
// than the input, so we rewrite the input Buffer at a write cursor that
// never passes the read cursor and emit the used prefix. No decoding, no
// regex, no extra allocation proportional to the input.
//
// Only 0x20 (space) and 0x09 (tab) are whitespace; 0x0A is the line break.
// Every other byte — BOM, NBSP, ideographic space, VT, FF, CR, and all
// UTF-8 multibyte bytes (>= 0x80, which can never collide with the three
// ASCII specials) — is ordinary content and passes through byte-identical.
// Newlines are copied exactly: never added, removed, or appended at EOF.
//
// State machine (both paths):
//   0 = at line start, no content yet on this line (blanks are dropped,
//       which trims leading blanks; blank-only lines stay empty)
//   1 = inside line content
//   2 = a single space for the current blank run has been written
//       eagerly; if the line ends (newline or EOF) before more content,
//       the write cursor steps back over it (trims trailing blanks).
//       Further blanks in the run write nothing (collapse to one space).
//
// Two interchangeable loops, chosen by sampling three 8 KiB windows:
//   - eager byte loop: best for ordinary prose / short words;
//   - run loop: scans ordinary runs and memmoves them with copyWithin,
//     and skips blank runs in a tight loop — best for long words/lines
//     or very long blank runs (e.g. 200,000 blanks inside a line).
// Both are strictly linear; there is no quadratic case.
// getBuiltinModule (Node >= 22.3) avoids ESM loader startup cost and
// works whether this .ts file is loaded as CJS or ESM.
const { readdirSync, readFileSync, writeFileSync, mkdirSync } =
  process.getBuiltinModule("node:fs");

function eager(buf) {
  const n = buf.length;
  let w = 0;
  let state = 0;
  for (let i = 0; i < n; i++) {
    const c = buf[i];
    if (c > 32) {
      state = 1;
      buf[w++] = c;
    } else if (c === 32 || c === 9) {
      if (state === 1) {
        buf[w++] = 32;
        state = 2;
      }
    } else if (c === 10) {
      if (state === 2) w--;
      buf[w++] = 10;
      state = 0;
    } else {
      // Rare ordinary control byte (VT, FF, CR, NUL, ...): content.
      state = 1;
      buf[w++] = c;
    }
  }
  if (state === 2) w--;
  return buf.subarray(0, w);
}

function runwise(buf) {
  const n = buf.length;
  let w = 0;
  let i = 0;
  let state = 0;
  while (i < n) {
    let j = i;
    while (j < n && buf[j] > 32) j++;
    if (j > i) {
      state = 1;
      if (w !== i) {
        if (j - i >= 24) buf.copyWithin(w, i, j);
        else for (let k = i; k < j; k++) buf[w + k - i] = buf[k];
      }
      w += j - i;
      i = j;
      continue;
    }
    const c = buf[i++];
    if (c === 10) {
      if (state === 2) w--;
      buf[w++] = 10;
      state = 0;
    } else if (c === 32 || c === 9) {
      if (state === 1) {
        buf[w++] = 32;
        state = 2;
      }
      while (i < n && (buf[i] === 32 || buf[i] === 9)) i++;
    } else {
      state = 1;
      buf[w++] = c;
    }
  }
  if (state === 2) w--;
  return buf.subarray(0, w);
}

function normalize(buf) {
  const n = buf.length;
  if (n < 65536) return eager(buf);
  // Sample start / middle / end windows; estimate average ordinary-run
  // and blank-run lengths to pick the faster loop for this input shape.
  let ord = 0, ordRuns = 0, blank = 0, blankRuns = 0;
  const starts = [0, (n >> 1) - 4096, n - 8192];
  for (let s = 0; s < 3; s++) {
    const a = starts[s];
    const b = a + 8192;
    let prev = 0;
    for (let i = a; i < b; i++) {
      const c = buf[i];
      if (c > 32) {
        ord++;
        if (prev !== 1) ordRuns++;
        prev = 1;
      } else if (c === 32 || c === 9) {
        blank++;
        if (prev !== 2) blankRuns++;
        prev = 2;
      } else {
        prev = 3;
      }
    }
  }
  const avgOrd = ordRuns ? ord / ordRuns : 0;
  const avgBlank = blankRuns ? blank / blankRuns : 0;
  return avgOrd >= 12 || avgBlank >= 16 ? runwise(buf) : eager(buf);
}

let names = null;
try {
  names = readdirSync("/input");
} catch {
  names = null;
}

if (names !== null) {
  const name = names.find((f) => f.endsWith(".in"));
  const out = normalize(readFileSync("/input/" + name));
  const dest = "/output/" + name.slice(0, -3) + ".out";
  try {
    writeFileSync(dest, out);
  } catch {
    mkdirSync("/output", { recursive: true });
    writeFileSync(dest, out);
  }
} else if (process.argv[2]) {
  // Local testing fallback: node main.ts <file> > out
  process.stdout.write(normalize(readFileSync(process.argv[2])));
}
