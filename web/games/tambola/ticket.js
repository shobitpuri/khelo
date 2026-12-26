/* A ticket: 3 rows of 9 squares with 5 numbers in each row. */

const ROWS = 3;
const COLUMNS = 9;
const IN_A_ROW = 5;
const NUMBERS = 15;
const TRIES = 500;

function countPerColumn(below) {
  const counts = Array(COLUMNS).fill(1);
  let extra = NUMBERS - COLUMNS;
  while (extra > 0) {
    const column = below(COLUMNS);
    if (counts[column] === ROWS) continue;
    counts[column] += 1;
    extra -= 1;
  }
  return counts;
}

/* Which squares get a number, or null when the rows don't come out even. */
function layoutFor(counts, below) {
  const filled = [0, 0, 0];
  const layout = filled.map(() => Array(COLUMNS).fill(false));
  const order = counts.map((_, column) => column).sort((a, b) => counts[b] - counts[a] || below(3) - 1);
  for (const column of order) {
    const rows = [0, 1, 2].sort((a, b) => filled[a] - filled[b] || below(3) - 1).slice(0, counts[column]);
    if (rows.some(row => filled[row] >= IN_A_ROW)) return null;
    rows.forEach(row => {
      layout[row][column] = true;
      filled[row] += 1;
    });
  }
  return filled.every(count => count === IN_A_ROW) ? layout : null;
}

function numbersIn(column) {
  const low = column === 0 ? 1 : column * 10;
  const high = column === COLUMNS - 1 ? 90 : column * 10 + 9;
  return Array.from({ length: high - low + 1 }, (_, k) => low + k);
}

export function makeTicket({ below, shuffle }) {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const counts = countPerColumn(below);
    const layout = layoutFor(counts, below);
    if (!layout) continue;
    const cells = Array(ROWS * COLUMNS).fill(0);
    counts.forEach((count, column) => {
      const numbers = shuffle(numbersIn(column)).slice(0, count).sort((a, b) => a - b);
      layout.forEach((row, r) => {
        if (row[column]) cells[r * COLUMNS + column] = numbers.shift();
      });
    });
    return cells;
  }
  throw new Error('could not make a ticket');
}

function needed(ticket, prize) {
  const row = ['top', 'middle', 'bottom'].indexOf(prize);
  const squares = row < 0 ? ticket : ticket.slice(row * COLUMNS, (row + 1) * COLUMNS);
  return squares.filter(Boolean);
}

export function hasPrize(ticket, marked, prize) {
  const done = needed(ticket, prize).filter(n => marked.includes(n)).length;
  if (prize === 'early') return done >= IN_A_ROW;
  return done === needed(ticket, prize).length;
}
