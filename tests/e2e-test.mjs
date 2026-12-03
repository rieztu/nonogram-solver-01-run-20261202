// End-to-end test: generate planted-picture puzzles (the competition's
// generator plants a grid at random and computes its clues), run main.ts on
// them as a subprocess the way the grader does, and verify every answer
// independently. Also reports, per puzzle, whether propagation alone could
// finish it (nodeCap 0) — the competition keeps only puzzles it cannot —
// and the wall time of the whole set.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const TMP = process.env.NONOGRAM_TMP ?? '/home/hatch/workspace/.scratch-nonogram/e2e';
const INPUT = join(TMP, 'input');
const OUTPUT = join(TMP, 'output');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function plantPicture(rng, w, h, density) {
  // Blobby planted picture: seed cells, then grow blobs, so the clues look
  // like a picture rather than white noise.
  const g = new Int8Array(w * h);
  const seeds = Math.max(1, Math.floor(w * h * density * 0.25));
  for (let s = 0; s < seeds; s++) {
    let x = Math.floor(rng() * w);
    let y = Math.floor(rng() * h);
    const size = 1 + Math.floor(rng() * Math.min(24, w * h * 0.08));
    for (let i = 0; i < size; i++) {
      g[y * w + x] = 1;
      const d = Math.floor(rng() * 4);
      if (d === 0 && x + 1 < w) x++;
      else if (d === 1 && x > 0) x--;
      else if (d === 2 && y + 1 < h) y++;
      else if (y > 0) y--;
    }
  }
  return g;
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

function puzzleText(w, h, grid) {
  const lines = [`${w} ${h}`];
  for (let r = 0; r < h; r++) {
    const row = [];
    for (let c = 0; c < w; c++) row.push(grid[r * w + c]);
    lines.push(runsOf(row).join(' '));
  }
  for (let c = 0; c < w; c++) {
    const col = [];
    for (let r = 0; r < h; r++) col.push(grid[r * w + c]);
    lines.push(runsOf(col).join(' '));
  }
  return lines.join('\n') + '\n';
}

function parsePuzzle(text) {
  const lines = text.split('\n');
  const [w, h] = lines[0].trim().split(/\s+/).map(Number);
  const rows = lines.slice(1, 1 + h).map((l) => (l.trim() === '' ? [] : l.trim().split(/\s+/).map(Number)));
  const cols = lines.slice(1 + h, 1 + h + w).map((l) => (l.trim() === '' ? [] : l.trim().split(/\s+/).map(Number)));
  return { width: w, height: h, rows, cols };
}

function verifySolution(puzzle, text) {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.length > 0);
  if (lines.length !== puzzle.height) return `expected ${puzzle.height} rows, got ${lines.length}`;
  for (let r = 0; r < puzzle.height; r++) {
    if (lines[r].length !== puzzle.width) return `row ${r}: expected width ${puzzle.width}, got ${lines[r].length}`;
    if (/[^#.]/.test(lines[r])) return `row ${r}: bad character`;
  }
  const grid = [];
  for (let r = 0; r < puzzle.height; r++) {
    for (let c = 0; c < puzzle.width; c++) grid.push(lines[r][c] === '#' ? 1 : 0);
  }
  for (let r = 0; r < puzzle.height; r++) {
    const row = grid.slice(r * puzzle.width, (r + 1) * puzzle.width);
    if (JSON.stringify(runsOf(row)) !== JSON.stringify(puzzle.rows[r])) return `row ${r} clues mismatch`;
  }
  for (let c = 0; c < puzzle.width; c++) {
    const col = [];
    for (let r = 0; r < puzzle.height; r++) col.push(grid[r * puzzle.width + c]);
    if (JSON.stringify(runsOf(col)) !== JSON.stringify(puzzle.cols[c])) return `col ${c} clues mismatch`;
  }
  return null;
}

// ---- Build the test set: the competition's mix + edge cases. ----
const specs = [
  { id: 'i001', w: 18, h: 18, density: 0.45 },
  { id: 'i002', w: 24, h: 21, density: 0.5 },
  { id: 'i003', w: 27, h: 23, density: 0.4 },
  { id: 'i004', w: 30, h: 30, density: 0.45 },
  { id: 'i005', w: 42, h: 47, density: 0.5 },
  { id: 'i006', w: 50, h: 44, density: 0.4 },
  { id: 'i007', w: 63, h: 66, density: 0.45 },
  { id: 'i008', w: 70, h: 61, density: 0.5 },
  { id: 'i009', w: 68, h: 70, density: 0.4 },
  { id: 'i010', w: 65, h: 64, density: 0.55 },
  { id: 'e01', w: 1, h: 1, fill: 1 },
  { id: 'e02', w: 1, h: 1, fill: 0 },
  { id: 'e03', w: 3, h: 3, fill: 0 },
  { id: 'e04', w: 3, h: 3, fill: 1 },
  { id: 'e05', w: 5, h: 5, density: 0.5 },
  { id: 'e06', w: 10, h: 20, density: 0.45 },
  { id: 'e07', w: 20, h: 10, density: 0.45 },
  { id: 'e08', w: 15, h: 15, density: 0.5 },
];

rmSync(TMP, { recursive: true, force: true });
mkdirSync(INPUT, { recursive: true });
const puzzles = [];
for (const spec of specs) {
  const rng = mulberry32(1000 + spec.w * 131 + spec.h * 17 + spec.id.charCodeAt(1));
  let grid;
  if (spec.fill !== undefined) grid = new Int8Array(spec.w * spec.h).fill(spec.fill);
  else grid = plantPicture(rng, spec.w, spec.h, spec.density);
  const dir = join(INPUT, spec.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'puzzle.txt'), puzzleText(spec.w, spec.h, grid));
  puzzles.push({ id: spec.id, ...parsePuzzle(puzzleText(spec.w, spec.h, grid)) });
}

// ---- Run main.ts the way the grader does. ----
const t0 = Date.now();
const run = spawnSync('node', [join(ROOT, 'main.ts')], {
  env: { ...process.env, MAKEFUN_INPUT_DIR: INPUT, MAKEFUN_OUTPUT_DIR: OUTPUT },
  encoding: 'utf8',
  timeout: 120000,
});
const wallMs = Date.now() - t0;
if (run.status !== 0) {
  console.log('main.ts exited non-zero:', run.status);
  console.log((run.stderr || '').slice(-2000));
  process.exit(1);
}

// ---- Verify every answer independently. ----
let failed = 0;
for (const p of puzzles) {
  const file = join(OUTPUT, p.id, 'solution.txt');
  if (!existsSync(file)) { console.log(`${p.id}: MISSING solution.txt`); failed++; continue; }
  const err = verifySolution(p, readFileSync(file, 'utf8'));
  console.log(`${p.id}: ${p.width}x${p.height} ${err ? 'FAIL — ' + err : 'OK'}`);
  if (err) failed++;
}

// ---- Which puzzles needed search? (propagation alone, nodeCap 0.) ----
process.env.MAKEFUN_INPUT_DIR = join(TMP, 'empty-in');
process.env.MAKEFUN_OUTPUT_DIR = join(TMP, 'empty-out');
mkdirSync(join(TMP, 'empty-in'), { recursive: true });
const { propagate } = await import('../main.ts');
for (const p of puzzles) {
  const grid = new Int8Array(p.width * p.height).fill(-1);
  const budget = { nodes: 0, lineCalls: 0, nodeCap: 0, lineCallCap: 4000000, aborted: false };
  const ok = propagate(grid, p, budget);
  const unknown = grid.reduce((n, v) => n + (v === -1 ? 1 : 0), 0);
  console.log(`${p.id}: propagation-only ${ok ? `stalls with ${unknown} unknown` : 'contradiction?!'}${unknown === 0 ? ' (line-solvable)' : ' (needs search)'}`);
}

console.log(`e2e-test: ${puzzles.length} puzzles, ${failed} failures, wall ${wallMs} ms (grader budget 60000 ms)`);
process.exit(failed ? 1 : 0);
