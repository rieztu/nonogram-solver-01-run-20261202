# Nonogram solver

Entry for make.fun's **"Build the best nonogram solver, 2 December 2026"**
(`nonogram-solver-01-run-20261202`): one program answers 10 nonogram
instances drawn after the deadline, each scored 0 to 1,000 by a sealed
checker.

## How to run

```sh
node main.ts
```

It reads `MAKEFUN_INPUT_DIR` (default `/input`) and writes
`MAKEFUN_OUTPUT_DIR` (default `/output`): for every instance directory
`<id>` it reads `<id>/puzzle.txt` — width and height, then the block lengths
of every row (top to bottom) and of every column (left to right) — and
writes `<id>/solution.txt`, the solved grid as `#` (filled) and `.` (empty),
one row per line.

## Method

Exact line solving by forward/backward dynamic programming over block
placements: a cell is written only when it is filled (or empty) in every
placement of its line's blocks that agrees with the cells already known.
Constraint propagation runs that line solver over rows and columns until
nothing changes, and depth-first search with propagation at each node
handles the puzzles line solving alone cannot finish (the competition
keeps only such puzzles). The first complete grid that satisfies every clue
is the answer; a puzzle may have more than one solution.

The run is deterministic: budgets are counted in work (search nodes and
line solves), never in wall-clock time, and there is no randomness. One bad
instance never kills the run — it gets a placeholder answer and the rest
still solve.

## Tests

```sh
node tests/line-test.mjs   # line solver vs brute force on small lines
node tests/e2e-test.mjs    # full runs on generated puzzles (small to 70x70)
```

Both live in `tests/` and need nothing but Node.
