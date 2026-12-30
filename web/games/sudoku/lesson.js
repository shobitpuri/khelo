import { letter, spot, squares } from '../shared/lessonparts.js';

const ink = n => (n ? `<span class="l-number">${n}</span>` : '<span class="l-number"></span>');

const pad = (s, numbers, y = 52) => numbers.forEach((n, k) => letter(s, `k${n}`, String(n), 50 + (k - (numbers.length - 1) / 2) * 14, y, { w: 12, cls: 'gold' }));

async function rows(s) {
  const row = [4, 1, 7, 3, 0, 9, 8, 2, 6];
  const at = squares(s, 'board', { cols: 9, rows: 1, size: 10.4, y: 22, cell: c => ink(row[c]) });
  await s.say('Every <b>row</b> holds all the numbers from 1 to 9, each only once. No sums, just looking.');
  s.add('hole', '<span></span>', ...at(4, 0), { w: 9.4, h: 9.4, cls: 'spot lit' });
  pad(s, [2, 5, 8]);
  await s.ask('Which number is missing?', 'k5', { wrong: { k2: 'There is a 2 already, near the end.', k8: 'There is an 8 already.' }, sound: 'pencil' });
  await s.move('k5', ...at(4, 0), { ms: 420, scale: 0.75, sound: 'pencil' });
  s.write('5! The same goes for every <b>column</b>, from top to bottom.');
}

async function boxes(s) {
  const box = [8, 3, 5, 1, 0, 9, 6, 2, 4];
  const at = squares(s, 'board', { cols: 3, rows: 3, size: 13, x: 34, y: 31, cell: (c, r, i) => ink(box[i]) });
  await s.say('And every <b>box</b> of nine squares holds 1 to 9 as well.');
  s.add('hole', '<span></span>', ...at(1, 1), { w: 12, h: 12, cls: 'spot lit' });
  [3, 7, 9].forEach((n, k) => letter(s, `k${n}`, String(n), 78, 13 + k * 18, { w: 13, cls: 'gold' }));
  await s.ask('What belongs in the middle?', 'k7', { wrong: { k3: 'There is a 3 already, at the top.', k9: 'There is a 9 already, on the right.' }, sound: 'pencil' });
  await s.move('k7', ...at(1, 1), { ms: 420, scale: 0.85, sound: 'pencil' });
  s.write('Row, column and box: each number once in all three.');
}

async function thinking(s) {
  const grid = [[2, 0, 6, 0, 0, 7, 0], [0, 4, 5, 0, 0, 0, 1], [9, 0, 8, 0, 7, 0, 0]];
  const at = squares(s, 'board', { cols: 7, rows: 3, size: 13.2, y: 29, cell: (c, r) => (c === 3 ? '<span class="l-gap"></span>' : ink(grid[r][c])) });
  await s.say('Now both ideas together. The left box still needs a <b>7</b>.');
  for (const [name, col, row] of [['a', 1, 0], ['b', 0, 1], ['c', 1, 2]]) spot(s, name, at(col, row), 12, `Row ${row + 1}, column ${col + 1}`);
  await s.ask('Look along the rows to the right. Where can the 7 go?', 'b', { wrong: { a: 'The top row has a 7 already, on the right.', c: 'The bottom row has a 7 already, on the right.' }, sound: 'pencil' });
  s.remove(['a', 'b', 'c']);
  letter(s, 'seven', '7', ...at(0, 1), { w: 10.6, cls: 'gold' });
  s.sound('good');
  s.write('Two rows have their 7, so only the middle one is left. That is how you solve it all. Not sure yet? <b>Notes</b> lets you write small numbers.');
}

export const scenes = [rows, boxes, thinking];
