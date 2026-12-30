import { button } from '../shared/lessonparts.js';
import { tileName } from './tiles.js';

const WIDTH = 17;
const COLUMNS = 7;

function tile(s, name, face, x, y, { free = true } = {}) {
  const place = `--x:${face % COLUMNS};--y:${Math.floor(face / COLUMNS)}`;
  const look = `<span class="mj${free ? ' free' : ''} l-mj" style="--tile:${WIDTH}cqw"><span style="${place}"></span></span>`;
  s.add(name, look, x, y, { w: WIDTH, label: tileName(face) });
}

async function away(s, names) {
  s.sound('piece');
  await s.both(...names.map((name, k) => s.move(name, 50 + (k ? 7 : -7), 31, { ms: 320 })));
  s.sound('good', 0.5);
  s.remove(names);
  await s.wait(260);
}

async function pairs(s) {
  const faces = [9, 20, 31, 3, 20];
  faces.forEach((face, k) => tile(s, `t${k}`, face, 14 + k * 18, 31));
  await s.say('Take away two tiles that are <b>the same</b>, until the table is empty.');
  await s.tap('These two look the same. Tap the first…', 't1', 'piece');
  s.mark('t1');
  await s.tap('…and then its partner.', 't4', 'piece');
  await away(s, ['t1', 't4']);
  s.write('Gone! That is the whole idea. But not every tile can be taken\u2026');
}

async function free(s) {
  const y = 32;
  [27, 5, 12, 28].forEach((face, k) => tile(s, `t${k}`, face, 27 + k * 15.2, y, { free: k === 0 || k === 3 }));
  await s.say('A tile must be <b>free</b>: its left or its right side has to be open. Dark tiles are stuck.');
  await s.tap('Here the two at the ends are free. The two in the middle are stuck.', 't0');
  s.mark(['t0', 't3']);
  s.mark(['t0', 't3'], false);
  tile(s, 'top', 33, 27 + 15.2 * 2.92, y - 3);
  s.sound('piece');
  await s.say('And one more thing: nothing may lie <b>on top</b> of it.');
  await s.tap('Now a tile lies on the right one. That one must go first.', 'top');
  s.remove('top');
  s.write('Open side, nothing on top. So work from the outside in, and from the top down.');
}

async function stuck(s) {
  [1, 14, 22, 8].forEach((face, k) => tile(s, `t${k}`, face, 22 + k * 19, 23));
  button(s, 'hint', 'Hint', 34, 51, 24);
  button(s, 'mix', 'Mix', 66, 51, 24);
  await s.say('Sometimes nothing matches any more.');
  await s.tap('Then you <b>mix</b> them.', 'mix');
  s.remove(['hint', 'mix']);
  await s.move(['t0', 't1', 't2', 't3'], 50, 23, { ms: 300 });
  [1, 14, 1, 14].forEach((face, k) => tile(s, `t${k}`, face, 50, 23));
  await s.wait(40);
  await s.both(...[0, 1, 2, 3].map(k => s.move(`t${k}`, 22 + k * 19, 23, { ms: 320, sound: k ? '' : 'piece' })));
  s.write('<b>Mix</b> shuffles the tiles that are left, and there are pairs again. It costs 20 points, a hint costs 5.');
}

export const scenes = [pairs, free, stuck];
