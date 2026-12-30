import { button, letter, spot, squares } from '../shared/lessonparts.js';
import { VALUES } from './board.js';

const SIZE = 10.4;
const TILE = SIZE - 0.6;
const RACK_Y = 53;

const KINDS = { '1,0': 'tl', '7,0': 'tl', '3,1': 'dl', '5,1': 'dl', '4,2': 'star dw', '0,3': 'dw', '8,3': 'dw', '2,3': 'dl', '6,3': 'dl' };
const WORDS_ON = { tl: '3L', dl: '2L', dw: '2W', tw: '3W' };

function board(s, kinds = KINDS) {
  return squares(s, 'board', {
    cols: 9, rows: 4, size: SIZE, y: 22,
    cell: (c, r) => {
      const kind = kinds[`${c},${r}`];
      return kind ? `<span class="sq ${kind}">${kind.startsWith('star') ? '\u2605' : WORDS_ON[kind]}</span>` : '<span class="sq"></span>';
    }
  });
}

const tile = (s, name, text, spotAt, cls = '') => letter(s, name, text, ...spotAt, { w: TILE, points: VALUES[text.toLowerCase()], cls });
const rack = (s, letters) => letters.forEach((text, k) => tile(s, `r${k}`, text, [50 + (k - (letters.length - 1) / 2) * 11.6, RACK_Y], 'over'));

async function firstWord(s) {
  const at = board(s);
  rack(s, ['T', 'O', 'E', 'M', 'A', 'R', 'S']);
  await s.say('You get seven letters. Make a word and score its points.');
  await s.move('r0', ...at(2, 2), { ms: 420, sound: 'piece' });
  await s.move('r2', ...at(3, 2), { ms: 420, sound: 'piece' });
  await s.move('r4', ...at(4, 2), { ms: 420, sound: 'piece' });
  await s.ask('T, E, A\u2026 Which letter makes <b>TEAM</b>?', 'r3', { wrong: { r1: 'TEAO is no word.', r5: 'TEAR is a word too! But this time we want TEAM.', r6: 'TEAS works as well. But we want TEAM.' }, sound: 'piece' });
  await s.move('r3', ...at(5, 2), { ms: 420, sound: 'piece' });
  s.sound('good');
  s.write('The first word must lie on the <b>star</b>. The game checks every word as you place it.');
}

async function joining(s) {
  const at = board(s);
  [...'TEAM'].forEach((text, k) => tile(s, `w${k}`, text, at(2 + k, 2)));
  rack(s, ['S', 'O', 'I', 'U', 'N']);
  spot(s, 'end', at(6, 2), TILE, 'Right behind the M');
  spot(s, 'alone', at(1, 0), TILE, 'A square away from the other tiles');
  await s.say('Every new word must <b>join</b> the tiles that are already there.');
  await s.ask('You want to use your S. Where can it go?', 'end', { wrong: { alone: 'All on its own? Every word has to join onto the others.' } });
  s.remove(['end', 'alone']);
  await s.move('r0', ...at(6, 2), { ms: 420, sound: 'piece' });
  await s.say('TEAMS! And now the S can start a word going down.');
  await s.move('r1', ...at(6, 3), { ms: 420, sound: 'piece' });
  s.sound('good');
  s.write('SO, straight down. You score <b>both</b> words: TEAMS and SO.');
}

async function scoring(s) {
  const at = board(s, { '4,2': 'dw', '2,2': 'dl' });
  await s.say('The small number on a tile is its points. Coloured squares give more: <b>2L</b> doubles a letter, <b>2W</b> the whole word.');
  for (const [k, text] of [...'TEAM'].entries()) {
    tile(s, `w${k}`, text, at(2 + k, 2));
    s.sound('piece');
    await s.wait(240);
  }
  s.note('sum', '2 + 1 + 1 + 3 = 7', 50, 47);
  button(s, 'seven', '7 points', 30, 56.5);
  button(s, 'fourteen', '14 points', 70, 56.5);
  await s.ask('T lies on 2L, so it counts 2. The A lies on <b>2W</b>. What is TEAM worth?', 'fourteen', { wrong: { seven: 'Almost! 2W doubles the whole word.' } });
  s.remove('seven');
  s.sound('good');
  s.write('7 times 2 is 14. A coloured square only counts for the tile that <b>first</b> covers it. <b>3L</b> and <b>3W</b> are worth even more.');
}

async function otherMoves(s) {
  board(s);
  rack(s, ['I', 'I', 'U', 'O', 'V', 'W', 'U']);
  button(s, 'swap', 'Swap tiles', 50, 22);
  await s.say('Only bad letters? You can swap them with the bag instead of playing.');
  await s.ask('Swap them.', 'swap', { sound: 'piece' });
  s.remove('swap');
  const names = Array.from({ length: 7 }, (_, k) => `r${k}`);
  await s.move(names, 50, 70, { ms: 420 });
  rack(s, ['P', 'L', 'A', 'Y', 'E', 'R', 'S']);
  s.sound('good');
  await s.stamp('+50', 50, 24);
  s.write('That turn scores nothing, but look: PLAYERS! Use <b>all seven</b> tiles at once and you earn 50 extra points.');
}

export const scenes = [firstWord, joining, scoring, otherMoves];
