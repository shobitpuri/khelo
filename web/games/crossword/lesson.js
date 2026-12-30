import { button, squares } from '../shared/lessonparts.js';

const SIZE = 10.4;
const [COLS, ROWS] = [5, 4];
const ACROSS = [0, 1, 2, 3, 4].map(k => [k, 0]);
const DOWN = [0, 1, 2, 3].map(k => [2, k]);

/* TIGER across, GOAT down from its G. */
function grid(s, filled = {}) {
  const isUsed = (c, r) => r === 0 || c === 2;
  const at = squares(s, 'board', { cols: COLS, rows: ROWS, size: SIZE, x: 30, y: 25, cell: (c, r) => `<span class="${isUsed(c, r) ? 'l-white' : 'l-black'}"></span>` });
  s.note('n1', '1', at(0, 0)[0] - 3, at(0, 0)[1] - 2.6, 'plain tiny over');
  s.note('n2', '2', at(2, 0)[0] - 3, at(2, 0)[1] - 2.6, 'plain tiny over');
  const put = (word, places, cls) => places.forEach(([c, r], k) => {
    s.add(`l${c}${r}`, `<span class="l-inked ${cls}">${word[k]}</span>`, ...at(c, r), { w: SIZE - 0.5, h: SIZE - 0.5 });
  });
  if (filled.across) put('TIGER', ACROSS, 'l-right');
  return { at, put };
}

const clue = (s, text) => s.add('clue', `<span class="l-slip"><b>${text}</b></span>`, 79, 15, { w: 39 });

function choices(s, words) {
  words.forEach((word, k) => button(s, word.toLowerCase(), word, 18 + k * 32, 54, 29));
}

async function across(s) {
  const { put } = grid(s);
  clue(s, '1 across: A big cat with stripes');
  await s.say('Read the clue and fill in the word. The number shows where it starts.');
  choices(s, ['TIGER', 'ZEBRA', 'LION']);
  await s.tap('Five squares, a big cat with stripes. That is TIGER.', 'tiger', 'pencil');
  s.remove(['tiger', 'zebra', 'lion']);
  put('TIGER', ACROSS, 'l-right');
  s.sound('good');
  s.write('A right word turns <b>green</b> straight away, and stays.');
}

async function down(s) {
  const { put } = grid(s, { across: true });
  clue(s, '2 down: It has a beard and gives milk');
  await s.say('Words <b>cross</b> each other, and share a letter. That is a big help.');
  s.mark('l20');
  choices(s, ['GOAT', 'DEER', 'COW']);
  await s.tap('Four letters, and it starts with the G of TIGER. That is GOAT.', 'goat', 'pencil');
  s.remove(['goat', 'deer', 'cow']);
  s.mark('l20', false);
  put('GOAT', DOWN, 'l-right');
  s.sound('good');
  s.write('Tap a square to see its clue. Tap it <b>again</b> to switch between across and down.');
}

async function helping(s) {
  const { put, at } = grid(s, { across: true });
  clue(s, '2 down: It has a beard and gives milk');
  put('GIFT', DOWN, '');
  button(s, 'check', 'Check', 25, 54, 32);
  button(s, 'lamp', 'Lamp', 70, 54, 32);
  await s.say('Something is wrong here, but what?');
  await s.tap('<b>Check</b> shows you which letters are wrong.', 'check');
  for (const [k, ch] of [[1, 'I'], [2, 'F']]) s.add(`l2${k}`, `<span class="l-inked l-wrong">${ch}</span>`, ...at(2, k), { w: SIZE - 0.5, h: SIZE - 0.5 });
  s.sound('bad');
  await s.tap('I and F are wrong. The <b>lamp</b> fills in one letter for you.', 'lamp');
  s.remove(['check', 'lamp']);
  put('GO', DOWN.slice(0, 2), '');
  s.sound('good');
  s.write('An O! The lamp and Check cost <b>5 points</b> each time, so think first. Alone, only your own pride is at stake.');
}

export const scenes = [across, down, helping];
