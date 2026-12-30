import { button, letter, squares } from '../shared/lessonparts.js';
import { CALLS } from './engine.js';

const TICKET = [[4, 0, 23, 0, 41, 0, 65, 0, 88], [0, 11, 0, 36, 48, 0, 0, 72, 90], [7, 0, 29, 0, 0, 52, 60, 77, 0]];
const SIZE = 10.4;

/* Your ticket. Numbers in `marked` are red already. */
function ticket(s, marked = []) {
  const at = squares(s, 'board', { cols: 9, rows: 3, size: SIZE, y: 44, cell: (c, r) => `<span class="tc${TICKET[r][c] ? '' : ' blank'}" style="width:100%;height:100%"></span>` });
  TICKET.forEach((row, r) => row.forEach((n, c) => {
    if (n) letter(s, `n${n}`, String(n), ...at(c, r), { w: SIZE - 0.7, cls: marked.includes(n) ? 'small red' : 'small' });
  }));
  return n => {
    s.el(`n${n}`).classList.add('l-red');
    s.sound('stamp');
  };
}

async function call(s, n) {
  s.remove('phrase');
  s.add('ball', `<div class="ball fresh" style="width:17cqw;font-size:8cqw">${n}</div>`, 22, 14);
  s.note('phrase', CALLS[n] || `Number ${n}`, 62, 14, 'plain big');
  s.sound('tick');
  await s.wait(700);
}

async function marking(s) {
  const mark = ticket(s);
  await s.say('Tambola, or Housie. Everyone has a ticket with 15 numbers, and numbers are called out one by one.');
  await call(s, 88);
  await s.tap('Two fat ladies: 88! You have it, so you mark it.', 'n88');
  mark(88);
  await call(s, 11);
  await s.tap('Legs eleven! You have that one too.', 'n11');
  mark(11);
  s.write('Tap a number to mark it. The numbers have funny names, as they do in every tambola hall.');
}

async function lines(s) {
  const mark = ticket(s, [4, 23, 41, 88, 11, 60]);
  await s.say('You win prizes for full rows. In the top row only <b>65</b> is missing.');
  await call(s, 65);
  await s.tap('There it is!', 'n65');
  mark(65);
  s.remove(['ball', 'phrase']);
  button(s, 'top', 'Claim Top Line', 29, 14);
  button(s, 'house', 'Claim Full House', 73, 14);
  await s.tap('Now claim it quickly, before somebody else does.', 'top', 'stamp');
  s.sound('good');
  await s.stamp('Top Line!', 50, 14);
  s.write('Each prize goes to the first one who <b>claims</b> it. But claim too early, and everyone sees a big BOGEY!');
}

const CORNERS = [4, 88, 7, 77];
const CENTRE = 48;
const PYRAMID = [41, 36, 72, 7, 52, 77];

/* What the prizes look like on a ticket. */
async function shapes(s) {
  ticket(s);
  const all = TICKET.flat().filter(Boolean);
  const show = async (name, numbers, text) => {
    await s.read();
    s.mark(all.map(n => `n${n}`), false);
    s.note('shape', name, 50, 14, 'plain big');
    s.mark(numbers.map(n => `n${n}`));
    s.sound('tick');
    await s.say(text);
  };
  await s.say('As at every kitty party, there are more prizes to win than lines.');
  await show('Star', [...CORNERS, CENTRE], 'A <b>Star</b> is the four corners and the number in the middle.');
  await show('Pyramid', PYRAMID, 'A <b>Pyramid</b> is 1, 2 and 3 numbers, from top to bottom.');
  await show('Temperature', [4, 90], 'The <b>Temperature</b> is your smallest and your biggest number.');
  await show('Breakfast', all.filter(n => n < 30), '<b>Breakfast</b> is everything up to 29. Lunch goes to 59, and Dinner to 90.');
  s.write('The small ticket on every button shows what a prize needs. It turns red as you mark your numbers.');
}

async function house(s) {
  const mark = ticket(s, [4, 23, 41, 65, 88, 11, 36, 48, 7, 29]);
  await s.say('The biggest prize is the <b>Full House</b>: all 15 numbers.');
  for (const n of [72, 90, 52, 60, 77]) {
    mark(n);
    await s.wait(260);
  }
  s.sound('win');
  await s.stamp('Full House!', 50, 14);
  s.write('With 3 players or more there is a <b>second</b> Full House, so it isn\u2019t over yet.');
}

export const scenes = [marking, lines, shapes, house];
