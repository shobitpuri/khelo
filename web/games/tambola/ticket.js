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

const rowsOf = ticket => Array.from({ length: ROWS }, (_, row) => ticket.slice(row * COLUMNS, (row + 1) * COLUMNS).filter(Boolean));
const between = (from, to) => rows => rows.flat().filter(n => n >= from && n <= to);
const corners = ([top, , bottom]) => [top[0], top[4], bottom[0], bottom[4]];
const centre = ([, middle]) => [middle[2]];

/* The numbers each prize needs, from the five of every row. Every other prize needs them all. */
const NEEDS = {
  top: ([top]) => top,
  middle: ([, middle]) => middle,
  bottom: ([, , bottom]) => bottom,
  corners,
  star: rows => [...corners(rows), ...centre(rows)],
  ladoo: centre,
  pyramid: ([top, middle, bottom]) => [top[2], middle[1], middle[3], bottom[0], bottom[2], bottom[4]],
  temperature: rows => [Math.min(...rows.flat()), Math.max(...rows.flat())],
  breakfast: between(1, 29),
  lunch: between(30, 59),
  dinner: between(60, 90)
};

function needed(ticket, prize) {
  const rows = rowsOf(ticket);
  return NEEDS[prize] ? NEEDS[prize](rows) : rows.flat();
}

export function hasPrize(ticket, marked, prize) {
  const wanted = needed(ticket, prize);
  const done = wanted.filter(n => marked.includes(n)).length;
  return done >= (prize === 'early' ? IN_A_ROW : wanted.length);
}

/* The ticket in small: o is a number the prize still needs, x one that is marked. */
export function shapeOf(ticket, marked, prize) {
  if (prize === 'early') return 'x'.repeat(Math.min(IN_A_ROW, marked.length)).padEnd(IN_A_ROW, 'o');
  const wanted = needed(ticket, prize);
  return ticket.map(n => (!n ? ' ' : !wanted.includes(n) ? '.' : marked.includes(n) ? 'x' : 'o')).join('');
}
