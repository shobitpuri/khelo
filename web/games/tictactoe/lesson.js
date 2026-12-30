import { BLUE, RED, spot, squares } from '../shared/lessonparts.js';
import { STROKES } from './marks.js';

const SIZE = 18;

function board(s, cells = '.........') {
  const at = squares(s, 'board', { cols: 3, rows: 3, size: SIZE, cell: () => '<span class="l-cell"></span>' });
  const middle = i => at(i % 3, Math.floor(i / 3));
  const write = (i, who) => {
    const strokes = STROKES['xo'.indexOf(who)];
    const colour = who === 'x' ? RED : BLUE;
    s.add(`m${i}`, `<svg class="mark fresh" viewBox="0 0 100 100" style="--c:${colour};--since:0ms;width:100%;height:auto"><g class="edge">${strokes}</g><g>${strokes}</g></svg>`, ...middle(i), { w: SIZE - 3 });
    s.sound('pencil');
  };
  [...cells].forEach((who, i) => { if (who !== '.') write(i, who); });
  return {
    write,
    offer: list => list.forEach(i => spot(s, `s${i}`, middle(i), SIZE - 1.4, `Square ${i + 1}`)),
    clear: list => s.remove(list.map(i => `s${i}`))
  };
}

async function winning(s) {
  const { write, offer, clear } = board(s, 'xo..x.o..');
  await s.say('Take turns writing <b>X</b> and <b>O</b>. Three of yours in a row wins: across, down or slanting.');
  offer([2, 5, 8]);
  await s.ask('You are X. Where do you win?', 's8', { wrong: { s2: 'That makes no row of three. Look along the slant.', s5: 'Only two in that row. Look along the slant.' } });
  clear([2, 5, 8]);
  write(8, 'x');
  await s.wait(500);
  s.mark(['m0', 'm4', 'm8']);
  s.sound('win');
  s.write('Corner, middle, corner. That wins the round.');
}

async function blocking(s) {
  const { write, offer, clear } = board(s, 'oo..x...x');
  await s.say('If you can\u2019t win yet, stop the other one.');
  offer([2, 3, 7]);
  await s.ask('Where must you go?', 's2', { wrong: { s3: 'Then O fills the top row and wins.', s7: 'Then O fills the top row and wins.' } });
  clear([2, 3, 7]);
  write(2, 'x');
  await s.wait(500);
  s.write('Well saved. And look: now you have two rows of your own waiting. A full board without a row is a <b>draw</b>.');
}

async function infinite(s) {
  const { write, offer, clear } = board(s, 'x.o.xo.x.');
  await s.say('Under Game options there is <b>Infinite</b>: you only ever have three marks.');
  s.dim('m0');
  offer([1, 3, 6]);
  const picked = Number((await s.ask('Your oldest X is fading. Write your next one anywhere.', ['s1', 's3', 's6']))[1]);
  clear([1, 3, 6]);
  write(picked, 'x');
  await s.wait(350);
  s.remove('m0');
  s.sound('pencil');
  s.write('The fourth rubs out the <b>oldest</b>. The board never fills up, so somebody always wins.');
}

export const scenes = [winning, blocking, infinite];
