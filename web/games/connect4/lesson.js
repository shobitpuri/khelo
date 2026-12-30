import { RED, YELLOW, disc } from '../shared/lessonparts.js';

const SIZE = 9.6;
const [COLS, ROWS] = [7, 6];
const DISC = 7.9;

/* A game so far, from the top row down: r red, y yellow. */
function board(s, rows = []) {
  const slots = '<div class="slot"></div>'.repeat(COLS * ROWS);
  const at = (col, row) => [50 + (col - 3) * SIZE, 32 + (row - 2.5) * SIZE];
  s.add('board', `<div class="c4board" style="width:100%">${slots}</div>`, 50, 32, { w: COLS * SIZE + 1.2, cls: 'under' });
  rows.forEach((line, k) => [...line].forEach((mark, col) => {
    if (mark !== '.') disc(s, `d${col}${ROWS - rows.length + k}`, mark === 'r' ? RED : YELLOW, at(col, ROWS - rows.length + k), DISC);
  }));
  return {
    at,
    columns: cols => cols.forEach(col => {
      s.add(`c${col}`, '<span></span>', at(col, 0)[0], 32, { w: SIZE - 0.8, h: SIZE * ROWS - 1, cls: 'spot under', label: `Column ${col + 1}` });
    }),
    async drop(name, colour, col, row) {
      disc(s, name, colour, [at(col, 0)[0], -6], DISC);
      await s.wait(40);
      await s.move(name, ...at(col, row), { ms: 260 + row * 70, sound: 'piece' });
    }
  };
}

async function dropping(s) {
  const { columns, drop } = board(s);
  await s.say('Take turns dropping a disc. It falls to the lowest empty place.');
  const all = Array.from({ length: COLS }, (_, col) => col);
  columns(all);
  const picked = Number((await s.ask('You are red. Tap any column.', all.map(col => `c${col}`)))[1]);
  s.remove(all.map(col => `c${col}`));
  await drop('one', RED, picked, 5);
  await s.wait(300);
  await drop('two', YELLOW, picked, 4);
  s.write('Yellow landed on top of yours. First with <b>four in a row</b> wins.');
}

async function four(s) {
  const { at, columns, drop } = board(s, ['..yy...', '.yrrr..']);
  await s.say('Four in a row can lie <b>across</b>, stand <b>upright</b> or go <b>slanting</b>.');
  columns([2, 5]);
  await s.ask('Where do you win?', 'c5', { wrong: { c2: 'That lands on top of yellow. Look at the bottom row.' } });
  s.remove(['c2', 'c5']);
  await drop('win', RED, 5, 5);
  s.mark(['d25', 'd35', 'd45', 'win']);
  s.sound('win');
  await s.stamp('Four!', 50, at(0, 1)[1]);
  s.write('Four red discs side by side.');
}

async function block(s) {
  const { columns, drop } = board(s, ['...y...', '...y...', '.rry...']);
  await s.say('Always look what the other one is up to.');
  columns([0, 3, 5]);
  await s.ask('Yellow is about to win. Stop them!', 'c3', { wrong: { c0: 'Then yellow drops a fourth disc in the middle and wins.', c5: 'Then yellow drops a fourth disc in the middle and wins.' } });
  s.remove(['c0', 'c3', 'c5']);
  await drop('stop', RED, 3, 2);
  s.write('Phew. Discs in the <b>middle</b> are worth the most: they fit into more rows.');
}

async function slanting(s) {
  const { columns, drop } = board(s, ['...ry..', '..ryr..', 'yryyr..']);
  await s.say('Slanting rows are easy to miss.');
  columns([0, 4, 6]);
  await s.ask('Red has a slanting row of three. Which column makes it four?', 'c4', { wrong: { c0: 'The row climbs to the right. Follow it upwards.', c6: 'Too far. Follow the red discs upwards, one step at a time.' } });
  s.remove(['c0', 'c4', 'c6']);
  await drop('win', RED, 4, 2);
  s.mark(['d15', 'd24', 'd33', 'win']);
  s.sound('win');
  s.write('Got it! If the board fills up without a four, it is a draw.');
}

export const scenes = [dropping, four, block, slanting];
