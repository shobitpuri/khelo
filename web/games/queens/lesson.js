import { pieceArt } from '../shared/chesspieces.js';
import { spot, squares } from '../shared/lessonparts.js';

const SIZE = 11.5;
const COUNT = 5;
const AREAS = ['abbbc', 'dbbbc', 'dbbec', 'dddee', 'dddee'];
const COLOURS = { a: 'var(--area-1)', b: 'var(--area-5)', c: 'var(--area-3)', d: 'var(--area-2)', e: 'var(--area-6)' };
const CROWN = `<svg viewBox="0 0 45 45" class="l-crown">${pieceArt('q')}</svg>`;
const CROSS = '<svg viewBox="0 0 24 24" class="l-cross"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

/* A small board with exactly one answer. */
function board(s, queens = []) {
  const at = squares(s, 'board', { cols: COUNT, rows: COUNT, size: SIZE, cell: (c, r) => `<span class="l-area" style="background:${COLOURS[AREAS[r][c]]}"></span>` });
  const put = (html, [col, row]) => s.add(`m${col}${row}`, html, ...at(col, row), { w: SIZE * 0.8 });
  queens.forEach(place => put(CROWN, place));
  return {
    queen: place => { put(CROWN, place); s.sound('piece'); },
    cross: place => put(CROSS, place),
    offer: list => list.forEach(([col, row]) => spot(s, `s${col}${row}`, at(col, row), SIZE - 1.2, `Row ${row + 1}, column ${col + 1}`)),
    clear: list => s.remove(list.map(([col, row]) => `s${col}${row}`))
  };
}

async function oneEach(s) {
  const { queen, offer, clear } = board(s);
  const choices = [[0, 0], [2, 1], [1, 4]];
  await s.say('Put one queen in every <b>row</b>, every <b>column</b> and every <b>colour</b>. Five of each here, so five queens.');
  offer(choices);
  await s.ask('One queen is certain already. Which colour has only one square?', 's00', { wrong: { s21: 'This colour has eight squares. You can\u2019t know yet.', s14: 'This colour has eight squares. You can\u2019t know yet.' } });
  clear(choices);
  queen([0, 0]);
  await s.wait(300);
  s.write('That colour needs a queen, and there is only one place for her. So she must stand there.');
}

async function noTouching(s) {
  const { cross, offer, clear } = board(s, [[0, 0]]);
  await s.say('Now nobody else fits in her row or her column. Cross them out.');
  for (let k = 1; k < COUNT; k++) {
    cross([k, 0]);
    cross([0, k]);
    s.sound('tick');
    await s.wait(170);
  }
  const choices = [[1, 1], [3, 2]];
  await s.say('And two queens may <b>never touch</b>, not even at a corner.');
  offer(choices);
  await s.ask('Which square is forbidden too?', 's11', { wrong: { s32: 'She is far away from there. Look right beside the queen.' } });
  clear(choices);
  cross([1, 1]);
  s.write('In the game you tap once for a <b>cross</b>, and again for a queen. Slide your finger to cross out many.');
}

async function finishing(s) {
  const { queen, offer, clear } = board(s, [[0, 0], [2, 1], [4, 2], [1, 3]]);
  const choices = [[3, 4], [4, 4], [2, 4]];
  await s.say('Four queens stand. The last row is still empty.');
  offer(choices);
  await s.ask('Where does the last one go?', 's34', { wrong: { s44: 'There is a queen in that column already.', s24: 'There is a queen in that column already.' } });
  clear(choices);
  queen([3, 4]);
  await s.wait(300);
  s.sound('win');
  s.write('Solved! Every board has <b>exactly one</b> answer, and you never have to guess.');
}

export const scenes = [oneEach, noTouching, finishing];
