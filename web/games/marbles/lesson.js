import { spot } from '../shared/lessonparts.js';

const STEP = 11;
const COLOURS = ['var(--p-red)', 'var(--p-blue)', 'var(--p-green)', 'var(--p-orange)', 'var(--p-purple)'];

/* A piece of the wooden board, five holes each way. */
function wood(s, marbles) {
  const at = (col, row) => [50 + (col - 2) * STEP, 31 + (row - 2) * STEP];
  const holes = Array.from({ length: 25 }, (_, i) => `<circle cx="${8 + (i % 5) * 11}" cy="${8 + Math.floor(i / 5) * 11}" r="3.4" fill="rgb(28 19 54/.34)"/>`).join('');
  s.add('wood', `<svg viewBox="0 0 60 60"><rect x="1" y="1" width="58" height="58" rx="10" fill="var(--sq-dark)" stroke="var(--line)" stroke-width="1"/>${holes}</svg>`, 50, 31, { w: 60, cls: 'under' });
  Object.entries(marbles).forEach(([name, [col, row]], k) => {
    s.add(name, `<span class="mb l-mb"><span style="--c:${COLOURS[k % COLOURS.length]}"></span></span>`, ...at(col, row), { w: 9.4, label: 'A marble' });
  });
  return { at, hole: (name, col, row, label) => spot(s, name, at(col, row), 8, label, 'round') };
}

async function jump(s, board, name, over, spotTo) {
  await s.move(name, ...board.at(...spotTo), { ms: 380, sound: 'piece' });
  s.remove(over);
}

async function jumping(s) {
  const board = wood(s, { a: [1, 2], b: [2, 2] });
  board.hole('near', 3, 2, 'The hole behind the blue marble');
  board.hole('far', 4, 2, 'One hole further');
  await s.say('One marble <b>jumps over</b> its neighbour, into the empty hole behind. The one it jumped over comes off.');
  await s.ask('The red marble jumps over the blue one. Where does it land?', 'near', { wrong: { far: 'Too far. It lands right behind the blue one.' } });
  s.remove(['near', 'far']);
  await jump(s, board, 'a', 'b', [3, 2]);
  s.write('One marble less. Every jump takes away exactly one.');
}

async function straight(s) {
  const board = wood(s, { a: [2, 3], up: [2, 2], slant: [1, 2] });
  board.hole('top', 2, 1, 'Straight up');
  board.hole('corner', 0, 1, 'At a slant');
  await s.say('Jump sideways, up or down. <b>Never slanting</b>.');
  await s.ask('Where can the red marble go?', 'top', { wrong: { corner: 'That would be slanting, and that is not allowed.' } });
  s.remove(['top', 'corner']);
  await jump(s, board, 'a', 'up', [2, 1]);
  s.write('In the game, tap a marble and the holes it can reach light up.');
}

async function last(s) {
  const board = wood(s, { a: [0, 2], b: [1, 2], c: [2, 1] });
  await s.say('Three marbles are left. Can you end with a <b>single</b> one?');
  await s.ask('Which marble jumps first?', 'a', { wrong: { b: 'It could jump over the red one, but there is no hole behind it.', c: 'It has no neighbour to jump over.' }, sound: 'piece' });
  await jump(s, board, 'a', 'b', [2, 2]);
  await s.say('Now the green one stands right above it.');
  await s.ask('And again!', 'c', { wrong: { a: 'That works too, but then the last one ends at the side. Try the green one.' }, sound: 'piece' });
  await jump(s, board, 'c', 'a', [2, 3]);
  s.sound('win');
  s.write('One left: perfect! The very best end is in the <b>centre</b> of the board. And you can undo as often as you like.');
}

export const scenes = [jumping, straight, last];
