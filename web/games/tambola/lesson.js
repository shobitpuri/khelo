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
  await s.ask('Two fat ladies: 88! Do you have it?', 'n88', { wrong: { n48: 'That is 48. Look in the last column.', n90: 'That is 90. Look a little higher.' } });
  mark(88);
  await call(s, 11);
  await s.ask('Legs eleven!', 'n11', { wrong: { n7: 'That is 7. Look for 11.', n41: 'That is 41. Look for 11.' } });
  mark(11);
  s.write('Tap a number to mark it. The numbers have funny names, as they do in every tambola hall.');
}

async function lines(s) {
  const mark = ticket(s, [4, 23, 41, 88, 11, 60]);
  await s.say('You win prizes for full rows. In the top row only <b>65</b> is missing.');
  await call(s, 65);
  await s.ask('There it is!', 'n65', { wrong: { n60: 'That one is 60, and marked already.' } });
  mark(65);
  s.remove(['ball', 'phrase']);
  button(s, 'top', 'Claim Top Line', 29, 14);
  button(s, 'house', 'Claim Full House', 73, 14);
  await s.ask('Now be quick, before somebody else is!', 'top', { wrong: { house: 'BOGEY! For Full House you need all 15. Then everyone laughs at you.' }, sound: 'stamp' });
  s.sound('good');
  await s.stamp('Top Line!', 50, 14);
  s.write('You must <b>claim</b> it yourself, and each prize goes to the first one who does.');
}

async function prizes(s) {
  const names = ['Early Five', 'Top Line', 'Middle Line', 'Bottom Line', 'Full House'];
  const mark = ticket(s);
  names.forEach((name, k) => s.note(`p${k}`, name, k < 3 ? 18 + k * 32 : 34 + (k - 3) * 32, k < 3 ? 8 : 20, 'small'));
  await s.say('Five prizes: the first five numbers anywhere, each of the three lines, and all 15.');
  for (const n of [4, 23, 41, 65, 88]) {
    mark(n);
    await s.wait(170);
  }
  s.mark('p1');
  await s.say('That was the top line. And with every number marked\u2026');
  for (const n of [11, 36, 48, 72, 90, 7, 29, 52, 60, 77]) {
    mark(n);
    await s.wait(110);
  }
  s.mark('p4');
  s.sound('win');
  s.write('<b>Full House!</b> It is the biggest prize, and it ends the game.');
}

export const scenes = [marking, lines, prizes];
