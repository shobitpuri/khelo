import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { numbersSeen } from './paper.js';
import { ANSWERS, DARES, FORTUNES } from './texts.js';

/* Tippy Tippy Top without a screen. What is written inside stays on the server until a flap is lifted. */

const PINCH_MS = 430;
const UNFOLD_MS = 950;
const LIFT_MS = 800;
const FOLD_MS = 1050;
const FLAPS = 8;
const BEST = 5;

export const COLOURS = [
  { name: 'Red', c: 'var(--p-red)' },
  { name: 'Green', c: 'var(--p-green)' },
  { name: 'Blue', c: 'var(--p-blue)' },
  { name: 'Yellow', c: 'var(--p-yellow)' },
  { name: 'Pink', c: 'var(--p-pink)' },
  { name: 'Orange', c: 'var(--p-orange)' },
  { name: 'Purple', c: 'var(--p-purple)' }
];
export const ASK = 'Tippy tippy top, what colour do you want?';

const INSIDE = { 1: FORTUNES, 2: ANSWERS, 3: DARES };
const textsFor = rules => INSIDE[rules.inside] || FORTUNES;
const isAlone = G => G.players.length === 1;
const isOdd = colour => COLOURS[colour].name.length % 2 === 1;
const nameOf = (G, seat) => G.players[seat].name;
export const starsText = count => (count === 1 ? '1 star' : `${count} stars`);
export const isDares = G => G.rules.inside === 3;

/* Four colours, some with an odd and some with an even number of letters. */
function pickColours(tools) {
  const order = tools.shuffle(COLOURS.map((_, k) => k));
  const odd = order.find(isOdd);
  return tools.shuffle([odd, ...order.filter(colour => colour !== odd).slice(0, 3)]);
}

function askColour(G) {
  G.phase = 'colour';
  G.way = 0;
  G.colour = -1;
  G.numbers = [];
  G.told = null;
  G.msg = isAlone(G) ? ASK : `${nameOf(G, G.turn)}, what colour do you want?`;
}

/* From the tap until the paper is still. */
function busyWith(msg, tools) {
  tools.step({ set: { phase: 'count', msg } });
}

/* It opens and shuts once for each letter or count, first across, then upright. */
function pinch(G, says, tools) {
  busyWith('Count along!', tools);
  says.forEach((_, k) => {
    G.way = G.way === 1 ? 2 : 1;
    tools.step({ t: 'pinch', way: G.way, says, k, ms: PINCH_MS, sound: 'card' });
  });
}

function pickColour(G, k, tools) {
  if (!Number.isInteger(k) || !(k in G.colours)) return false;
  G.colour = k;
  pinch(G, [...COLOURS[G.colours[k]].name.toUpperCase()], tools);
  G.phase = 'number';
  G.msg = 'Pick a number.';
  return true;
}

function pickNumber(G, n, tools) {
  if (!numbersSeen(G.way).includes(n)) return false;
  G.numbers.push(n);
  if (G.phase === 'number') {
    pinch(G, Array.from({ length: n }, (_, k) => String(k + 1)), tools);
    G.phase = 'flap';
    G.msg = 'Pick the number to look under.';
    return true;
  }
  const { stars, text } = tools.known(G.inside[n - 1]);
  busyWith('Let\u2019s see\u2026', tools);
  tools.step({ t: 'unfold', ms: UNFOLD_MS, sound: 'open' });
  tools.step({ t: 'lift', n, ms: LIFT_MS, sound: 'card' });
  tools.step({ sound: stars === BEST ? 'big' : 'good' });
  G.told = { n, stars, text };
  G.phase = 'told';
  G.msg = text;
  if (stars === BEST) {
    moment(G, G.turn, 'Lucky!');
    tools.step({ big: 'FIVE STARS!', mood: 'good', quiet: true, text: `${nameOf(G, G.turn)} got the best kind`, color: colourOf(G, G.turn), ids: [G.players[G.turn].id] });
  }
  return true;
}

function refill(G, n, tools) {
  tools.race();
  if (!G.deck.length) G.deck = tools.shuffle([...textsFor(G.rules)]);
  G.inside[n - 1] = G.deck.pop();
}

function score(G, done) {
  const { stars } = G.told;
  if (done) G.stars[G.turn] += stars;
  G.turns[G.turn] += 1;
}

function goOn(G, done, tools) {
  score(G, done);
  refill(G, G.told.n, tools);
  const next = (G.turn + 1) % G.players.length;
  if (!isAlone(G) && G.turns[next] >= (G.rules.turns || 1)) {
    end(G);
    return true;
  }
  tools.step({ t: 'fold', n: G.told.n, ms: FOLD_MS, sound: 'card' });
  G.turn = next;
  askColour(G);
  return true;
}

function end(G) {
  const order = G.players.map((_, seat) => seat).sort((a, b) => G.stars[b] - G.stars[a]);
  const [first] = order;
  G.phase = 'over';
  if (isAlone(G)) {
    G.msg = `${starsText(G.stars[0])} from ${G.turns[0] === 1 ? '1 flap' : `${G.turns[0]} flaps`}.`;
    finish(G, order, G.stars[0] >= 3 * G.turns[0] ? 'A lucky day!' : 'Better luck tomorrow!', seat => starsText(G.stars[seat]));
    return;
  }
  G.msg = isDares(G) ? `Nobody was braver, with ${starsText(G.stars[first])}.` : `Nobody was luckier, with ${starsText(G.stars[first])}.`;
  finish(G, order, winsText(nameOf(G, first)), seat => starsText(G.stars[seat]));
}

const pickable = G => (G.phase === 'colour' ? G.colours.map((colour, k) => ({ label: COLOURS[colour].name, color: COLOURS[colour].c, act: { a: 'colour', k } })) : numbersSeen(G.way).map(n => ({ label: String(n), act: { a: 'number', n } })));
const PROMPTS = { colour: 'What colour do you want?', number: 'Pick a number', flap: 'Pick a number to look under' };

function toldButtons(G) {
  if (isDares(G)) return [{ label: 'Did it', act: { a: 'next', done: true } }, { label: 'Skip', alt: true, act: { a: 'next', done: false } }];
  if (!isAlone(G)) return [{ label: 'Next', act: { a: 'next', done: true } }];
  return [{ label: 'Again', act: { a: 'next', done: true } }];
}

export const engine = {
  passAround: true,
  options: [
    { key: 'inside', label: 'Inside', sub: 'What is under the flaps', choices: [['Fortunes', 1], ['Answers', 2], ['Dares', 3]], value: 1 },
    { key: 'turns', label: 'Turns', sub: 'Together: turns for each player', choices: [['1', 1], ['3', 3], ['5', 5]], value: 3 }
  ],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const deck = tools.shuffle([...textsFor(rules)]);
    const G = { players, level, rules, turn: 0, over: false, stars: players.map(() => 0), turns: players.map(() => 0), colours: pickColours(tools), inside: deck.splice(0, FLAPS), deck };
    askColour(G);
    tools.step({ sound: 'card' });
    return G;
  },

  act(G, seat, { a, k, n, done }, tools) {
    if (G.over || seat !== G.turn) return false;
    if (a === 'colour') return G.phase === 'colour' && pickColour(G, k, tools);
    if (a === 'number') return (G.phase === 'number' || G.phase === 'flap') && pickNumber(G, n, tools);
    if (G.phase !== 'told') return false;
    if (a === 'next') return goOn(G, done === true, tools);
    if (a !== 'stop' || !isAlone(G)) return false;
    score(G, true);
    end(G);
    return true;
  },

  next: G => (!G.over && G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 1200, vary: 600 } : null),

  /* Whoever left the room is helped along. */
  waitingFor: G => (G.over || G.players[G.turn].cpu ? [] : [G.turn]),
  think(G) {
    if (G.phase === 'told') return { a: 'next', done: false };
    const options = pickable(G);
    return options[Math.floor(Math.random() * options.length)].act;
  },

  view: G => ({ ...G, inside: G.inside.map(() => null), deck: [] }),

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const turn = !G.over && G.turn === seat;
    const live = turn && !busy;
    const base = { me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: starsText(G.stars[seat]) }, turn, status: G.msg, board: null, buttons: [] };
    if (G.over) return base;
    if (G.phase === 'count') return { ...base, prompt: G.msg };
    if (!turn) return { ...base, prompt: `${nameOf(G, G.turn)} is playing` };
    if (G.phase !== 'told') return { ...base, prompt: PROMPTS[G.phase], board: { kind: 'grid', cols: 2, cells: pickable(G), live, onTable: true } };
    const stop = isAlone(G) ? [{ label: 'Finish', alt: true, act: { a: 'stop' } }] : [];
    return { ...base, prompt: isDares(G) ? 'Do you dare?' : `${starsText(G.told.stars)} for you`, buttons: [...toldButtons(G), ...stop] };
  }
};
