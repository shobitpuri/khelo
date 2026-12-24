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

/* ---------- endless: only the last three marks stay ---------- */

export const KEEP = 3;

export function placeEndless(marks, who, square) {
  const mine = [...marks[who], square].slice(-KEEP);
  return who === 0 ? [mine, marks[1]] : [marks[0], mine];
}

export function cellsOf(marks) {
  const cells = Array(9).fill(-1);
  marks.forEach((squares, who) => squares.forEach(square => { cells[square] = who; }));
  return cells;
}

function endlessScore(marks, me, turn, depth) {
  const cells = cellsOf(marks);
  const line = winningLine(cells);
  if (line) return cells[line[0]] === me ? 10 + depth : -10 - depth;
  if (!depth) return 0;
  const results = openSquares(cells).map(square => endlessScore(placeEndless(marks, turn, square), me, 1 - turn, depth - 1));
  return turn === me ? Math.max(...results) : Math.min(...results);
}

export function bestEndless(marks, me, depth = 5) {
  const scored = openSquares(cellsOf(marks)).map(square => ({ square, value: endlessScore(placeEndless(marks, me, square), me, 1 - me, depth) }));
  const best = Math.max(...scored.map(option => option.value));
  return scored.filter(option => option.value === best).map(option => option.square);
}
