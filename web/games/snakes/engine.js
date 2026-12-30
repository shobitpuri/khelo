import { PLAY_ON, arrives, finalOrder, donePrompt, isDone, placeOf, placeStep } from '../shared/playon.js';
import { COLORS, LADDERS, META, SNAKES } from './board.js';

/* Snakes & Ladders without a screen: the rules and the dice. */

export const DIE_MS = 780;
export const HOP_MS = 280;
export const CLIMB_MS = 1200;
export const SLIDE_MS = 1250;
export const OPEN_MS = 700;
const THINK_MS = 800;
const NOTICE_MS = 1200;
const THREE_SIXES_MS = 1400;
const GOAL = 100;
const GREEN = '#2f9e44';
const SEATS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: COLORS };
export const FRESH_RULES = { drama: false, sixToStart: true, bounce: false, threeSixes: true, playOn: true };

const current = G => G.players[G.turn];
const turnOf = G => (G.over ? -1 : G.turn);
const isIn = (G, color) => !!(G.opened && G.opened[color]);
export const waitingToStart = (G, color) => G.rules.sixToStart && G.pos[color] === 0 && !isIn(G, color);

/* ---------- moving ---------- */

function range(from, to) {
  const step = from <= to ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) }, (_, k) => from + step * (k + 1));
}

/* The squares walked over, or null when the roll is too big. */
function pathFor(G, from, roll) {
  const target = from + roll;
  if (target <= GOAL) return range(from, target);
  if (!G.rules.bounce) return null;
  return [...range(from, GOAL), ...range(GOAL, 2 * GOAL - target)];
}

const endOf = square => LADDERS[square] || SNAKES[square] || square;

function walkMs(path) {
  const landed = path[path.length - 1];
  const extra = (LADDERS[landed] ? CLIMB_MS : 0) + (SNAKES[landed] ? SLIDE_MS : 0);
  return path.length * HOP_MS + extra;
}

/* ---------- the dice ---------- */

function moveWeight(G, color, value) {
  if (waitingToStart(G, color)) return value === 6 ? 1 + 0.5 * (G.dry[color] || 0) : 1;
  const path = pathFor(G, G.pos[color], value);
  if (!path) return 0.6;
  const end = path[path.length - 1];
  let weight = 1;
  if (LADDERS[end]) weight += 1.6 + (LADDERS[end] - end) / 40;
  else if (SNAKES[end]) weight += 0.6;
  if (end === GOAL) weight += 0.8;
  return weight;
}

function rollWeight(G, color, value) {
  let weight = moveWeight(G, color, value);
  if (value === 6 && G.rules.threeSixes && G.sixes === 2) weight *= 0.5;
  if (value === G.lastRoll) weight *= 0.45;
  return weight;
}

function chooseRoll(G, color, tools) {
  if (!G.rules.drama) return 1 + tools.below(6);
  const weights = [1, 2, 3, 4, 5, 6].map(value => rollWeight(G, color, value));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let left = tools.random() * total;
  const index = weights.findIndex(weight => (left -= weight) < 0);
  return index < 0 ? 6 : index + 1;
}

/* ---------- a turn ---------- */

/* The words are read first, then the pause runs. */
function pause(tools, msg, ms) {
  tools.step({ set: { msg } });
  tools.step({ ms });
}

function nextTurn(G) {
  G.sixes = 0;
  G.dice = null;
  do {
    G.turn = (G.turn + 1) % G.players.length;
  } while (isDone(G, G.turn));
  G.msg = `${current(G).name}'s turn. Roll the dice.`;
}

function roll(G, tools) {
  const { name, color } = current(G);
  const value = chooseRoll(G, color, tools);
  const waiting = waitingToStart(G, color);
  const stuck = waiting && value !== 6;
  const again = value === 6;
  G.dry[color] = stuck ? (G.dry[color] || 0) + 1 : 0;
  G.dice = value;
  G.rolled[color] = (G.rolled[color] || 0) + 1;
  G.events[color] = null;
  G.lastRoll = value;
  G.sixes = again ? G.sixes + 1 : 0;
  tools.step({ t: 'roll', value, ms: DIE_MS, set: { dice: value, rolled: G.rolled, events: G.events, lastRoll: value } });

  if (G.rules.threeSixes && G.sixes >= 3) {
    pause(tools, `${name} rolled a third 6 in a row. It doesn't count, turn passes.`, THREE_SIXES_MS);
    nextTurn(G);
    return;
  }
  if (stuck) {
    pause(tools, `${name} needs a 6 to start.`, NOTICE_MS);
    nextTurn(G);
    return;
  }
  if (waiting) {
    letIn(G, tools);
    return;
  }
  const path = pathFor(G, G.pos[color], value);
  if (path) {
    walk(G, path, again, tools);
    return;
  }
  /* Even a 6 gives no second roll when it can't be used. */
  pause(tools, `${name} needs exactly ${GOAL - G.pos[color]} to finish. Turn passes.`, NOTICE_MS);
  nextTurn(G);
}

/* The 6 only opens: the next roll moves. */
function letIn(G, tools) {
  const { name, color } = current(G);
  G.opened = { ...G.opened, [color]: true };
  G.dice = null;
  G.msg = `${name} rolled a 6 and is in! Roll again.`;
  tools.step({ t: 'open', color, ms: OPEN_MS, sound: 'good', set: { opened: G.opened, msg: G.msg } });
}

function walk(G, path, again, tools) {
  const { name, color } = current(G);
  const landed = path[path.length - 1];
  const end = endOf(landed);
  G.pos[color] = end;
  tools.step({ set: { msg: `${name} rolled a ${G.dice}.` } });
  tools.step({ t: 'walk', color, path, end, ms: walkMs(path), set: { pos: G.pos } });
  const event = tellLanding(G, landed, end, tools);
  G.dice = null;
  if (end === GOAL) {
    reachGoal(G, tools);
    return;
  }
  if (again) G.msg = `${event || `${name} moved to ${end}.`} Roll again.`;
  else nextTurn(G);
}

function reachGoal(G, tools) {
  const { name, color } = current(G);
  const seat = G.turn;
  if (arrives(G, seat)) {
    tools.step(placeStep(G, seat, `${name} reached 100`, META[color].c));
    nextTurn(G);
    return;
  }
  const winner = G.players[G.ranks[0]];
  G.over = true;
  G.msg = `${winner.name} wins!`;
  tools.step({ big: 'WINNER!', text: `${winner.name} reached 100${G.ranks.length > 1 ? ' first' : ''}`, color: META[winner.color].c, ids: [winner.id], win: true });
}

export const orderOf = G => finalOrder(G, (a, b) => G.pos[G.players[b].color] - G.pos[G.players[a].color]);

function tellLanding(G, landed, end, tools) {
  const { id, name, color } = current(G);
  const n = G.rolled[color];
  if (LADDERS[landed]) {
    G.events[color] = { n, kind: 'ladder', text: `Ladder! Up from ${landed} to ${end}` };
    tools.step({ big: 'LADDER!', mood: 'good', text: `${name} climbs from ${landed} to ${end}`, color: META[color].c, ids: [id] });
    return `${name} climbed a ladder from ${landed} to ${end}!`;
  }
  if (!SNAKES[landed]) return '';
  G.events[color] = { n, kind: 'snake', text: `Snake! Down from ${landed} to ${end}` };
  tools.step({ big: 'SNAKE!', mood: 'bad', text: `${name} slides from ${landed} to ${end}`, color: GREEN, ids: [id] });
  return `${name} got bitten on ${landed} and slid down to ${end}.`;
}

/* ---------- what a remote shows ---------- */

function placeText(G, color) {
  const square = G.pos[color];
  const place = placeOf(G, G.players.findIndex(player => player.color === color));
  if (place) return place;
  if (square) return `${GOAL - square} squares to 100`;
  return waitingToStart(G, color) ? 'Roll a 6 to start' : 'Ready to start';
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  turnOf,

  options: [
    { key: 'drama', label: 'Drama dice', sub: 'More ladders and snakes', value: FRESH_RULES.drama },
    { key: 'sixToStart', label: 'Roll a 6 to start', sub: '', value: FRESH_RULES.sixToStart },
    { key: 'bounce', label: 'Bounce back from 100', sub: '', value: FRESH_RULES.bounce },
    { key: 'threeSixes', label: 'Three 6s don\'t count', sub: '', value: FRESH_RULES.threeSixes },
    PLAY_ON
  ],

  setup({ players, rules = {}, last }) {
    const seated = players.map((player, i) => ({ ...player, color: player.color || SEATS[players.length][i] }));
    return {
      players: seated,
      rules: { ...FRESH_RULES, ...rules },
      pos: Object.fromEntries(seated.map(({ color }) => [color, 0])),
      opened: {},
      turn: 0,
      dice: null,
      sixes: 0,
      over: false,
      ranks: [],
      dry: {},
      rolled: {},
      events: {},
      lastRoll: last ? last.lastRoll : 6,
      msg: `${seated[0].name} goes first. Roll the dice.`
    };
  },

  act(G, seat, { a }, tools) {
    if (a !== 'roll' || turnOf(G) !== seat) return false;
    roll(G, tools);
    return true;
  },

  next: G => (!G.over && current(G).cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null),
  think: () => ({ a: 'roll' }),
  view: G => G,

  remote(G, seat, busy) {
    const player = G.players[seat];
    if (!player) return { status: G.msg, buttons: [] };
    const { color, name } = player;
    const mine = !G.over && current(G) === player;
    const turn = mine && !busy && !player.cpu;
    const key = 'snakes-' + color;
    const rolled = mine && G.dice !== null;
    const note = mine || G.over ? '' : `${current(G).name} is playing`;
    const dice = { kind: 'dice', key, roll: G.rolled[color] || 0, values: [rolled ? G.dice : G.lastRoll], live: turn, act: { a: 'roll' }, note };
    const journey = { kind: 'journey', key, color: META[color].c, title: 'Your square', square: G.pos[color], event: G.events[color] || null };
    let prompt = turn ? 'Your turn!' : donePrompt(G, seat);
    if (rolled) prompt = `You rolled a ${G.dice}!`;
    return {
      status: G.msg,
      buttons: [],
      me: { name, color: META[color].c, sub: placeText(G, color) },
      turn,
      prompt,
      board: { kind: 'stack', parts: [dice, journey] }
    };
  }
};
