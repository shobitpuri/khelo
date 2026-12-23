export const ROWS = 6;
export const COLS = 7;
export const ORDER = [3, 2, 4, 1, 5, 0, 6];

/* ---------- rules ---------- */

export const WINDOWS = [];
for (let c = 0; c < COLS; c++) {
  for (let r = 0; r < ROWS; r++) {
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells = [0, 1, 2, 3].map(k => [c + dc * k, r + dr * k]);
      if (cells.every(([x, y]) => x >= 0 && x < COLS && y >= 0 && y < ROWS)) WINDOWS.push(cells);
    }
  }
}

export function gridFrom(moves) {
  const grid = Array.from({ length: COLS }, () => []);
  moves.forEach((c, i) => grid[c].push(i % 2));
  return grid;
}

export const at = (grid, c, r) => (r < grid[c].length ? grid[c][r] : -1);

export function lineAt(grid, c, r) {
  const who = grid[c][r];
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const cells = [[c, r]];
    for (const sign of [1, -1]) {
      let x = c + dc * sign;
      let y = r + dr * sign;
      while (x >= 0 && x < COLS && y >= 0 && y < ROWS && at(grid, x, y) === who) {
        cells.push([x, y]);
        x += dc * sign;
        y += dr * sign;
      }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}
