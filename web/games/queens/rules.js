/* Queens: one queen in every row, column and coloured area, and none touching, not even at a corner. */

const NEXT_TO = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const REPAIRS = 400;

const rowOf = (i, size) => Math.floor(i / size);
const columnOf = (i, size) => i % size;

export function clash(i, j, areas, size) {
  const rows = Math.abs(rowOf(i, size) - rowOf(j, size));
  const columns = Math.abs(columnOf(i, size) - columnOf(j, size));
  return !rows || !columns || areas[i] === areas[j] || (rows === 1 && columns === 1);
}

export const clashing = (queens, areas, size) => queens.filter(i => queens.some(j => j !== i && clash(i, j, areas, size)));

/* Queens by row that solve it, up to `most` ways. */
export function solutions(areas, size, most = 2) {
  const found = [];
  const columns = [];
  const used = new Set();
  function place(row) {
    if (row === size) {
      found.push([...columns]);
      return;
    }
    for (let column = 0; column < size && found.length < most; column++) {
      const area = areas[row * size + column];
      if (columns.includes(column) || used.has(area) || (row && Math.abs(columns[row - 1] - column) < 2)) continue;
      columns.push(column);
      used.add(area);
      place(row + 1);
      columns.pop();
      used.delete(area);
    }
  }
  place(0);
  return found;
}

function randomQueens(size, tools) {
  const columns = [];
  function place(row) {
    if (row === size) return true;
    for (const column of tools.shuffle(Array.from({ length: size }, (_, k) => k))) {
      if (columns.includes(column) || (row && Math.abs(columns[row - 1] - column) < 2)) continue;
      columns.push(column);
      if (place(row + 1)) return true;
      columns.pop();
    }
    return false;
  }
  place(0);
  return columns;
}

function around(i, size) {
  const row = rowOf(i, size);
  const column = columnOf(i, size);
  return NEXT_TO.map(([dr, dc]) => [row + dr, column + dc]).filter(([r, c]) => r >= 0 && c >= 0 && r < size && c < size).map(([r, c]) => r * size + c);
}

/* Each queen's area grows square by square until the board is full. */
function growAreas(queens, size, tools) {
  const areas = Array(size * size).fill(-1);
  queens.forEach((column, row) => { areas[row * size + column] = row; });
  for (let empty = size * size - size; empty > 0; empty--) {
    const edges = areas.flatMap((area, i) => (area < 0 ? around(i, size).filter(j => areas[j] >= 0).map(j => [i, areas[j]]) : []));
    const [square, area] = edges[tools.below(edges.length)];
    areas[square] = area;
  }
  return areas;
}

function staysWhole(areas, square, size) {
  const area = areas[square];
  const squares = areas.flatMap((other, i) => (other === area && i !== square ? [i] : []));
  const seen = new Set([squares[0]]);
  const queue = [squares[0]];
  while (queue.length) {
    for (const next of around(queue.pop(), size)) {
      if (next === square || areas[next] !== area || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen.size === squares.length;
}

/* Gives a square of the unwanted answer to a neighbour, so that answer stops working. */
function repair(areas, queens, size, tools) {
  const wanted = queens.join();
  for (let n = 0; n < REPAIRS; n++) {
    const others = solutions(areas, size, 2).filter(columns => columns.join() !== wanted);
    if (!others.length) return true;
    const squares = tools.shuffle(others[0].map((column, row) => row * size + column).filter((square, row) => others[0][row] !== queens[row]));
    const change = squares.flatMap(square => around(square, size).filter(j => areas[j] !== areas[square]).map(j => [square, areas[j]])).find(([square]) => staysWhole(areas, square, size));
    if (!change) return false;
    areas[change[0]] = change[1];
  }
  return false;
}

export function newBoard(size, tools) {
  for (;;) {
    const queens = randomQueens(size, tools);
    const areas = growAreas(queens, size, tools);
    const singles = queens.filter((_, area) => areas.filter(other => other === area).length === 1).length;
    if (singles < 2 && repair(areas, queens, size, tools)) return { areas, queens: queens.map((column, row) => row * size + column) };
  }
}
