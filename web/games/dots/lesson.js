import { BLUE, RED, spot } from '../shared/lessonparts.js';
import { dotsSvg } from '../shared/widgets.js';

const [COLS, ROWS] = [3, 2];
const UNIT = 54 / 26;
const COLOURS = [RED, BLUE];

/* Lines are named by what they are and where: h4 lies, v2 stands. */
function paper(s, { h = {}, v = {}, boxes = {} } = {}) {
  const list = (size, owners) => Array.from({ length: size }, (_, i) => owners[i] ?? -1);
  const board = { cols: COLS, rows: ROWS, colors: COLOURS, initials: ['Y', 'C'], h: list(COLS * (ROWS + 1), h), v: list((COLS + 1) * ROWS, v), boxes: list(COLS * ROWS, boxes), last: null };
  s.add('board', '', 50, 31, { w: 36 * UNIT, cls: 'under' });
  const show = () => { s.el('board').innerHTML = `<div class="l-dots">${dotsSvg(board)}</div>`; };
  const at = (x, y) => [50 + (x - 15) * UNIT, 31 + (y - 10) * UNIT];
  show();
  return {
    line(name, who, box = -1) {
      const [d, i] = [name[0], Number(name.slice(1))];
      board[d][i] = who;
      board.last = { d, i };
      if (box >= 0) board.boxes[box] = who;
      show();
      s.sound('pencil');
    },
    offer: names => names.forEach(name => {
      const i = Number(name.slice(1));
      const cols = name[0] === 'h' ? COLS : COLS + 1;
      const [x, y] = [(i % cols) * 10, Math.floor(i / cols) * 10];
      spot(s, name, name[0] === 'h' ? at(x + 5, y) : at(x, y + 5), 9, name[0] === 'h' ? 'A line across' : 'A line down', 'round');
    })
  };
}

async function closing(s) {
  const { line, offer } = paper(s, { h: { 0: 1, 3: 0 }, v: { 0: 0 } });
  await s.say('Take turns joining two dots with a line. Whoever draws the <b>fourth side</b> of a box gets it.');
  offer(['v1', 'h2', 'v6']);
  await s.ask('Three sides are there. Close the box!', 'v1', { wrong: { h2: 'That starts a new box. Look for one with three sides.', v6: 'That starts a new box. Look for one with three sides.' } });
  s.remove(['v1', 'h2', 'v6']);
  line('v1', 0, 0);
  await s.wait(900);
  s.sound('good');
  s.write('It is yours, and you <b>go again</b>. You must: after every box you draw one more line.');
}

async function careful(s) {
  const { line, offer } = paper(s, { h: { 0: 1, 3: 0, 2: 0 }, v: {} });
  await s.say('But careful with the <b>third side</b>: then the next player closes the box.');
  offer(['v0', 'h7', 'v3']);
  const picked = await s.ask('Which line gives nothing away?', ['h7', 'v3'], { wrong: { v0: 'That is the third side of the first box. Chachu would close it at once.' } });
  s.remove(['v0', 'h7', 'v3']);
  line(picked, 0);
  await s.wait(500);
  s.write('Good. Each box still needs two more lines, so Chachu gets nothing.');
}

async function chains(s) {
  const { line, offer } = paper(s, { h: { 0: 1, 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 }, v: { 0: 1 } });
  await s.say('Later on, boxes stand in a row like dominoes. Now it gets exciting.');
  for (const [name, box, text] of [['v1', 0, 'Take the first box.'], ['v2', 1, 'Go again!'], ['v3', 2, 'And again!']]) {
    offer([name]);
    await s.ask(text, name);
    s.remove(name);
    line(name, 0, box);
    await s.wait(620);
  }
  s.sound('win');
  s.write('Three boxes in one turn! When all boxes are taken, the player with the <b>most</b> wins.');
}

export const scenes = [closing, careful, chains];
