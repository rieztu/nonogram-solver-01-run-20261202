// Brute-force check of solveLine (from main.ts) on small random lines.
// For every random clue + random partial knowledge, enumerate all 2^n
// assignments, keep those matching the clue and the known cells, and compare
// the forced cells (filled in all survivors / empty in all survivors) with
// what solveLine reports. Also checks the ok=false cases.
import { solveLine } from '../main.ts';

const UNKNOWN = -1, EMPTY = 0, FILLED = 1;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runsOf(line) {
  const runs = [];
  let cur = 0;
  for (const v of line) {
    if (v === 1) cur++;
    else if (cur > 0) { runs.push(cur); cur = 0; }
  }
  if (cur > 0) runs.push(cur);
  return runs;
}

function bruteForce(clue, known) {
  const n = known.length;
  const survivors = [];
  for (let mask = 0; mask < (1 << n); mask++) {
    const line = new Int8Array(n);
    let ok = true;
    for (let i = 0; i < n; i++) {
      line[i] = (mask >> i) & 1;
      if (known[i] !== UNKNOWN && known[i] !== line[i]) { ok = false; break; }
    }
    if (!ok) continue;
    const r = runsOf(line);
    if (r.length === clue.length && r.every((v, i) => v === clue[i])) survivors.push(line);
  }
  const forced = new Int8Array(n).fill(UNKNOWN);
  if (survivors.length > 0) {
    for (let i = 0; i < n; i++) {
      if (survivors.every((s) => s[i] === 1)) forced[i] = FILLED;
      else if (survivors.every((s) => s[i] === 0)) forced[i] = EMPTY;
    }
  }
  return { ok: survivors.length > 0, forced, count: survivors.length };
}

function randomClue(rng, n) {
  // Random clue that fits in n cells.
  const blocks = [];
  let used = 0;
  const k = Math.floor(rng() * 4); // 0..3 blocks
  for (let j = 0; j < k; j++) {
    const maxLen = n - used - (k - j - 1);
    if (maxLen <= 0) break;
    const len = 1 + Math.floor(rng() * Math.min(maxLen, 4));
    blocks.push(len);
    used += len + 1;
  }
  return blocks;
}

let checked = 0, failed = 0;
const rng = mulberry32(20261203);
for (let trial = 0; trial < 20000; trial++) {
  const n = 1 + Math.floor(rng() * 11); // 1..11
  const clue = randomClue(rng, n);
  const known = new Int8Array(n).fill(UNKNOWN);
  for (let i = 0; i < n; i++) {
    const r = rng();
    if (r < 0.25) known[i] = FILLED;
    else if (r < 0.5) known[i] = EMPTY;
  }
  const got = solveLine(clue, known);
  const want = bruteForce(clue, known);
  checked++;
  let bad = '';
  if (got.ok !== want.ok) bad = `ok: got ${got.ok}, want ${want.ok}`;
  else if (got.ok) {
    for (let i = 0; i < n; i++) {
      if (got.forced[i] !== want.forced[i]) { bad = `cell ${i}: got ${got.forced[i]}, want ${want.forced[i]}`; break; }
    }
  }
  if (bad) {
    failed++;
    if (failed <= 5) {
      console.log(`FAIL trial ${trial}: n=${n} clue=${JSON.stringify(clue)} known=${JSON.stringify([...known])} :: ${bad} (survivors=${want.count})`);
    }
  }
}
// Exhaustive sweep of every clue on tiny lines with no knowledge.
for (let n = 1; n <= 6; n++) {
  const gen = (pos, cur, out) => {
    if (pos > n) return;
    out.push([...cur]);
    for (let len = 1; len <= n - pos; len++) {
      cur.push(len);
      gen(pos + len + 1, cur, out);
      cur.pop();
    }
  };
  const clues = [];
  gen(0, [], clues);
  for (const clue of clues) {
    const known = new Int8Array(n).fill(UNKNOWN);
    const got = solveLine(clue, known);
    const want = bruteForce(clue, known);
    checked++;
    if (got.ok !== want.ok || (got.ok && ![...got.forced].every((v, i) => v === want.forced[i]))) {
      failed++;
      console.log(`FAIL exhaustive: n=${n} clue=${JSON.stringify(clue)} got ok=${got.ok} forced=${JSON.stringify([...got.forced])} want ok=${want.ok} forced=${JSON.stringify([...want.forced])}`);
    }
  }
}
console.log(`line-test: ${checked} cases, ${failed} failures`);
process.exit(failed ? 1 : 0);
