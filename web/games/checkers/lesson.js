import { BLUE, RED, YELLOW, disc, spot } from '../shared/lessonparts.js';
import { CELLS, INDEX, NEIGHBORS, POINT_CELLS } from './board.js';

const holeAt = (x, z) => INDEX[`${x},${z}`];

/* The star, close up: `scale` says how close, `middle` what lies in the middle. */
function star(s, scale, middle = [0, 0]) {
  const at = i => [50 + (CELLS[i].px - middle[0]) * scale, 31 + (CELLS[i].py - middle[1]) * scale];
  const lines = CELLS.flatMap((c, i) => [0, 1, 2].map(d => NEIGHBORS[i][d]).filter(n => n >= 0).map(n => `M${at(i).join(' ')}L${at(n).join(' ')}`)).join('');
  const holes = CELLS.map((c, i) => `<circle cx="${at(i)[0]}" cy="${at(i)[1]}" r="${scale * 0.46}" fill="var(--paper)" stroke="var(--ink)" stroke-width="${scale * 0.09}"/>`).join('');
  s.add('star', `<svg viewBox="0 0 100 62"><path d="${lines}" stroke="var(--ink)" stroke-opacity=".3" stroke-width="${scale * 0.08}"/>${holes}</svg>`, 50, 31, { w: 100, cls: 'under' });
  return {
    at,
    marble: (name, colour, i, label) => disc(s, name, colour, at(i), scale * 1.4, label, 'over'),
    hole: (name, i, label) => spot(s, name, at(i), scale * 1.24, label, 'round')
  };
}

const MIDDLE = holeAt(0, 0);

async function step(s) {
  const board = star(s, 6);
  board.marble('mine', RED, MIDDLE, 'Your marble');
  const holes = NEIGHBORS[MIDDLE];
  await s.say('Bring your ten marbles across the star. On your turn you move <b>one</b> of them.');
  holes.forEach((i, k) => board.hole(`h${k}`, i, `Hole ${k + 1}`));
  const picked = await s.ask('One step, to any empty hole beside it. Tap one.', holes.map((_, k) => `h${k}`));
  s.remove(holes.map((_, k) => `h${k}`));
  await s.move('mine', ...board.at(holes[Number(picked[1])]), { ms: 360, sound: 'piece' });
  s.write('That is a step: slow but safe. Now the fast way.');
}

async function jump(s) {
  const board = star(s, 6);
  const [from, over, to] = [holeAt(-2, 0), holeAt(-1, 0), holeAt(0, 0)];
  board.marble('mine', RED, from, 'Your marble');
  board.marble('other', BLUE, over, 'Blue marble');
  await s.say('A marble next to yours is a <b>springboard</b>. Hop over it, into the empty hole straight behind.');
  board.hole('land', to, 'The hole behind the blue marble');
  board.hole('far', holeAt(1, 0), 'One hole further');
  await s.ask('Where does your marble land?', 'land', { wrong: { far: 'Too far. Right behind the marble you jump over.' } });
  s.remove(['land', 'far']);
  await s.move('mine', ...board.at(to), { ms: 420, sound: 'piece' });
  s.write('It doesn\u2019t matter whose marble it is, and it <b>stays</b> on the board. Nothing is ever taken.');
}

async function chain(s) {
  const board = star(s, 6);
  const [a, b, c] = [holeAt(-3, 2), holeAt(-1, 0), holeAt(1, 0)];
  board.marble('mine', RED, a, 'Your marble');
  board.marble('o1', BLUE, holeAt(-2, 1));
  board.marble('o2', YELLOW, holeAt(0, 0));
  await s.say('The best part: after a jump you may <b>jump again</b>, in any direction, as long as you find someone to hop over.');
  board.hole('end', c, 'Behind the yellow marble');
  board.hole('half', b, 'Between blue and yellow');
  await s.ask('How far can your marble get in one turn?', 'end', { wrong: { half: 'It can get there, but from there it can jump once more.' } });
  s.remove(['end', 'half']);
  await s.move('mine', ...board.at(b), { ms: 420, sound: 'piece' });
  await s.move('mine', ...board.at(c), { ms: 420, sound: 'piece' });
  s.write('Two jumps in one turn. Build bridges with your marbles, and long chains take you right across. You can\u2019t mix a step and a jump.');
}

async function goal(s) {
  const board = star(s, 4.4, [0, -5.6]);
  const target = POINT_CELLS[0].slice().sort((x, y) => CELLS[y].z - CELLS[x].z);
  const [last, ...rest] = target;
  rest.forEach((i, k) => board.marble(`m${k}`, RED, i));
  const start = NEIGHBORS[last].find(i => i >= 0 && CELLS[i].z > CELLS[last].z);
  board.marble('mine', RED, start, 'Your last marble');
  await s.say('Your home is the point <b>opposite</b> your start. Nine of your marbles are there already.');
  board.hole('home', last, 'The last empty hole');
  await s.ask('Bring in the last one.', 'home', { sound: 'piece' });
  s.remove('home');
  await s.move('mine', ...board.at(last), { ms: 420, sound: 'piece' });
  s.sound('win');
  s.write('All ten are home: you win! Don\u2019t leave a marble behind. A straggler has no springboards.');
}

export const scenes = [step, jump, chain, goal];
