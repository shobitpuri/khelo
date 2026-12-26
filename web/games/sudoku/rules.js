/* Sudoku puzzles with exactly one answer. */

const ALL = 0b111111111;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export const rowOf = i => Math.floor(i / 9);
export const columnOf = i => i % 9;
export const boxOf = i => Math.floor(rowOf(i) / 3) * 3 + Math.floor(columnOf(i) / 3);
export const sees = (i, j) => i !== j && (rowOf(i) === rowOf(j) || columnOf(i) === columnOf(j) || boxOf(i) === boxOf(j));

const bit = n => 1 << (n - 1);
const bitsIn = mask => DIGITS.filter(n => mask & bit(n));

/* Counts answers, up to `most`. Always fills the square with the fewest choices. */
function solve(cells, most, order = list => list) {
  const rows = Array(9).fill(ALL);
  const columns = Array(9).fill(ALL);
  const boxes = Array(9).fill(ALL);
  const grid = [...cells];
  const flip = (i, n) => {
    rows[rowOf(i)] ^= bit(n);
    columns[columnOf(i)] ^= bit(n);
    boxes[boxOf(i)] ^= bit(n);
  };
  grid.forEach((n, i) => { if (n) flip(i, n); });
  let found = 0;
  let answer = null;

  function fill() {
    let best = -1;
    let choices = null;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const options = bitsIn(rows[rowOf(i)] & columns[columnOf(i)] & boxes[boxOf(i)]);
      if (!choices || options.length < choices.length) [best, choices] = [i, options];
      if (choices.length < 2) break;
    }
    if (best < 0) {
      found += 1;
      answer = answer || [...grid];
      return;
    }
    for (const n of order(choices)) {
      grid[best] = n;
      flip(best, n);
      fill();
      flip(best, n);
      grid[best] = 0;
      if (found >= most) return;
    }
  }

  fill();
  return { found, answer };
}

export const answersOf = cells => solve(cells, 2).found;

/* A full grid, then squares emptied in opposite pairs while one answer remains. */
export function newPuzzle(givens, tools) {
  const { answer } = solve(Array(81).fill(0), 1, list => tools.shuffle([...list]));
  const cells = [...answer];
  let filled = 81;
  for (const i of tools.shuffle(Array.from({ length: 41 }, (_, k) => k))) {
    if (filled <= givens) break;
    const pair = [...new Set([i, 80 - i])];
    pair.forEach(k => { cells[k] = 0; });
    if (answersOf(cells) === 1) filled -= pair.length;
    else pair.forEach(k => { cells[k] = answer[k]; });
  }
  return { cells, answer };
}
