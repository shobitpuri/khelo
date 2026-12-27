/* Tippy Tippy Top: paper that never stretches, and the rules of the game. */
import { ACROSS, FLAT, HALVES, SHUT, UPRIGHT, flapOf, foldPaper, minus, numbersSeen, size, swung } from '../../web/games/tippy/paper.js';
import { COLOURS, engine } from '../../web/games/tippy/engine.js';
import { ANSWERS, DARES, FORTUNES } from '../../web/games/tippy/texts.js';
import { createTools } from '../../web/engine/tools.js';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 400)}`}`);
}

const same = (a, b) => Math.abs(a - b) < 1e-6;
const far = (a, b) => size(minus(a, b));

{
  const mix = (a, b, part) => a.map((n, i) => n + (b[i] - n) * part);
  const ways = [[SHUT, ACROSS], [SHUT, UPRIGHT], [ACROSS, FLAT], [UPRIGHT, FLAT], [ACROSS, UPRIGHT]];
  const poses = ways.flatMap(([from, to]) => Array.from({ length: 41 }, (_, k) => mix(from, to, k / 40)));
  const stretched = poses.flatMap(pose => foldPaper(pose).filter(({ tip, side, end, point }) => ![[size(tip), Math.SQRT2], [size(side), 1], [size(end), 1], [far(tip, side), 1], [far(tip, end), 1], [far(point, side), 1], [far(point, end), 1], [far(point, tip), Math.SQRT2]].every(([is, should]) => same(is, should))).map(() => pose));
  check(`the paper never stretches, in ${poses.length} poses`, !stretched.length, stretched.slice(0, 3));
  check('shut: the four tips meet', foldPaper(SHUT).every(({ tip }) => same(tip[0], 0) && same(tip[1], 0)));
  check('flat: a square on the table', foldPaper(FLAT).every(({ x, y, tip }) => same(tip[0], x) && same(tip[1], y) && Math.abs(tip[2]) < 1e-6));
  const edges = [0, 1, 2, 3].flatMap(k => [0, 0.8, 2, Math.PI].map(angle => far(swung([[1, 0], [0, 1], [-1, 0], [0, -1]][k], angle), [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]][k])));
  check('a flap keeps its length while it swings', edges.every(edge => same(edge, 1)), edges);
}

{
  check('each way shows four numbers, together all eight', numbersSeen(1).length === 4 && numbersSeen(2).length === 4 && new Set([...numbersSeen(1), ...numbersSeen(2)]).size === 8, [numbersSeen(1), numbersSeen(2)]);
  check('two numbers share a flap', [1, 8].every(n => flapOf(n) === 0) && [2, 3].every(n => flapOf(n) === 1) && [4, 5].every(n => flapOf(n) === 2) && [6, 7].every(n => flapOf(n) === 3) && HALVES.length === 8);
}

const YOU = [{ id: 'me', name: 'You', cpu: false }];
const TWO = [...YOU, { id: 'p2', name: 'Asha', cpu: false }];

function played(players, rules, moves) {
  const G = engine.setup({ players, rules }, createTools());
  const steps = moves.map(move => {
    const tools = createTools();
    const ok = engine.act(G, G.turn, typeof move === 'function' ? move(G) : move, tools);
    return { ok, steps: tools.steps };
  });
  return { G, steps };
}

{
  for (let seed = 0; seed < 200; seed++) {
    const { G } = played(YOU, {}, []);
    const lengths = G.colours.map(colour => COLOURS[colour].name.length % 2);
    if (new Set(G.colours).size !== 4 || new Set(lengths).size !== 2) check('four different colours, odd and even', false, G.colours);
  }
  check('four different colours, always some odd and some even', true);
}

{
  const colour = G => ({ a: 'colour', k: G.colours.findIndex(k => k <= 1) });
  const { G, steps } = played(YOU, {}, [colour]);
  const { name } = COLOURS[G.colours[G.colour]];
  const pinches = steps[0].steps.filter(({ t }) => t === 'pinch');
  check(`${name}: it opens once for each letter`, pinches.length === name.length && pinches[0].says.join('') === name.toUpperCase());
  check('first across, then upright, in turn', pinches.every(({ way }, k) => way === (k % 2 ? 2 : 1)) && G.way === (name.length % 2 ? 1 : 2));
  const hidden = [1, 2, 3, 4, 5, 6, 7, 8].filter(n => !numbersSeen(G.way).includes(n));
  check('a number you can’t see can’t be picked', hidden.every(n => engine.act(G, 0, { a: 'number', n }, createTools()) === false));
  const n = numbersSeen(G.way)[1];
  const tools = createTools();
  engine.act(G, 0, { a: 'number', n }, tools);
  check('then once for each count', tools.steps.filter(({ t }) => t === 'pinch').length === n && G.phase === 'flap', [n, tools.steps]);
  const last = numbersSeen(G.way)[0];
  const inside = G.inside[last - 1];
  engine.act(G, 0, { a: 'number', n: last }, createTools());
  check('the last number shows what is under its own flap', G.told.text === inside.text && G.told.n === last && !JSON.stringify(engine.view(G, 0).inside).includes('text'));
  const before = G.told;
  engine.act(G, 0, { a: 'next', done: true }, createTools());
  check('its stars count, and something new is written there', G.stars[0] === before.stars && G.inside[last - 1].text !== before.text && G.phase === 'colour' && G.way === 0);
}

{
  const see = G => ({ a: 'number', n: numbersSeen(G.way)[0] });
  const turn = done => [{ a: 'colour', k: 0 }, see, see, { a: 'next', done }];
  const { G, steps } = played(TWO, { inside: 3, turns: 1 }, [...turn(true), ...turn(false)]);
  check('a dare counts only when it is done, and the game ends after everybody’s turns', steps.every(({ ok }) => ok === true) && G.over && G.stars[0] > 0 && G.stars[1] === 0 && G.podium[0].pi === 0, [G.stars, G.over]);
  const alone = played(YOU, {}, [...turn(true), ...turn(true), ...turn(true).slice(0, 3), { a: 'stop' }]).G;
  check('alone it goes on until you finish', alone.over && alone.turns[0] === 3, alone.turns);
  const strange = [null, 9, 0, -1, '1', NaN, {}, 1.5];
  const fresh = played(TWO, {}, []).G;
  check('nonsense is refused', strange.every(k => engine.act(fresh, 0, { a: 'colour', k }, createTools()) === false || (Number.isInteger(k) && k < 4 && k >= 0)) && !engine.act(fresh, 1, { a: 'colour', k: 0 }, createTools()));
}

{
  const all = [...FORTUNES, ...ANSWERS, ...DARES];
  const odd = all.filter(({ stars, text }) => !(stars >= 1 && stars <= 5) || text.length < 8 || text.length > 78 || !/[.!?]$/.test(text));
  check(`${all.length} texts, short and with their stars`, !odd.length && new Set(all.map(({ text }) => text)).size === all.length, odd);
}

process.exit(failed ? 1 : 0);
