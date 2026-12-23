export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export function winningLine(cells) {
  return LINES.find(([a, b, c]) => cells[a] >= 0 && cells[a] === cells[b] && cells[a] === cells[c]) || null;
}

export const isFull = cells => cells.every(c => c >= 0);

export const openSquares = cells => cells.map((c, i) => i).filter(i => cells[i] < 0);

function score(cells, me, turn, depth) {
  const line = winningLine(cells);
  if (line) return cells[line[0]] === me ? 10 - depth : depth - 10;
  if (isFull(cells)) return 0;
  const results = openSquares(cells).map(i => {
    cells[i] = turn;
    const value = score(cells, me, 1 - turn, depth + 1);
    cells[i] = -1;
    return value;
  });
  return turn === me ? Math.max(...results) : Math.min(...results);
}

export function bestSquares(cells, me) {
  const work = cells.slice();
  let best = -Infinity;
  let squares = [];
  for (const i of openSquares(work)) {
    work[i] = me;
    const value = score(work, me, 1 - me, 1);
    work[i] = -1;
    if (value > best) {
      best = value;
      squares = [i];
    } else if (value === best) {
      squares.push(i);
    }
  }
  return squares;
}
