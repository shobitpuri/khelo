import { COLORS, HOME, META, SAFE, START, turnsOf } from './board.js';

/* Ludo without a screen: the rules, the dice and the CPU players. */

export const DIE_MS = 780;
export const HOP_MS = 280;
const CUT_MS = 480;
const NOTICE_MS = 380;
const NO_MOVES_MS = 1300;
const THREE_SIXES_MS = 1400;
const ROLL_THINK_MS = 800;
const PICK_THINK_MS = 550;
const LAST_ON_TRACK = 50;
const SEATS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: COLORS };
const ORDINALS = ['1ST', '2ND', '3RD', '4TH'];
const FRESH_RULES = { luckyDice: false, threeSixes: true, homeBonus: true, oneEnters: false };

const current = G => G.players[G.turn];
const playerOf = (G, color) => G.players.find(player => player.color === color);
const nameOf = (G, color) => playerOf(G, color).name;
const idOf = (G, color) => playerOf(G, color).id;
const turnOf = G => (G.over ? -1 : G.turn);

/* ---------- where tokens can go ---------- */

export function canMove(G, progress, roll) {
  if (progress < 0) return roll === 6 || (G.rules.oneEnters && roll === 1);
  if (progress >= HOME) return false;
  return progress + roll <= HOME;
}

export function legalTokens(G, color, roll) {
  return G.tokens[color].flatMap((progress, i) => (canMove(G, progress, roll) ? [i] : []));
}

const squareOf = (color, progress) => (START[color] + progress) % 52;
const landing = (from, roll) => (from < 0 ? 0 : from + roll);

function pathOf(from, roll) {
  if (from < 0) return [0];
  return Array.from({ length: roll }, (_, step) => from + step + 1);
}

function victimsAt(G, color, progress) {
  if (progress > LAST_ON_TRACK) return [];
  const square = squareOf(color, progress);
  if (SAFE.has(square)) return [];
  const others = G.players.filter(player => player.color !== color);
  return others.flatMap(player => G.tokens[player.color].flatMap((other, i) => {
    const here = other >= 0 && other <= LAST_ON_TRACK && squareOf(player.color, other) === square;
    return here ? [{ color: player.color, i, progress: other }] : [];
  }));
}

const victimsFor = (G, color, from, roll) => victimsAt(G, color, landing(from, roll));

/* ---------- the dice ---------- */

const isStuck = (G, color) => G.tokens[color].every(progress => progress < 0 || progress === HOME);

function rollWeight(G, color, value) {
  const tokens = G.tokens[color];
  const moves = legalTokens(G, color, value);
  const furthest = Math.max(-1, ...moves.flatMap(i => victimsFor(G, color, tokens[i], value).map(victim => victim.progress)));
  let weight = moves.length ? 1 : 0.55;
  weight += 0.5 * moves.filter(i => tokens[i] + value === HOME).length;
  if (furthest >= 0) weight += 1.8 + furthest / LAST_ON_TRACK * 1.4;
  if (value === 6 && isStuck(G, color)) weight += 0.5 * (G.dry[color] || 0);
  if (value === 6 && G.rules.threeSixes && G.sixes === 2) weight *= 0.5;
  if (value === G.lastRoll) weight *= 0.45;
  return weight;
}

function chooseRoll(G, color, tools) {
  if (!G.rules.luckyDice) return 1 + tools.below(6);
  const weights = [1, 2, 3, 4, 5, 6].map(value => rollWeight(G, color, value));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let left = tools.random() * total;
  return 1 + Math.max(0, weights.findIndex(weight => (left -= weight) < 0));
}

/* ---------- turns ---------- */

function nextTurn(G) {
  G.sixes = 0;
  G.dice = null;
  G.awaiting = false;
  do {
    G.turn = (G.turn + 1) % G.players.length;
  } while (G.ranks.includes(current(G).color));
  G.msg = `${current(G).name}'s turn. Roll the dice.`;
}

function roll(G, tools) {
  const { name, color, id } = current(G);
  const value = chooseRoll(G, color, tools);
  const dry = isStuck(G, color) && value !== 6;
  G.dry[color] = dry ? (G.dry[color] || 0) + 1 : 0;
  G.dice = value;
  G.rolled[color] = (G.rolled[color] || 0) + 1;
  G.lastRoll = value;
  G.sixes = value === 6 ? G.sixes + 1 : 0;
  tools.step({ t: 'roll', color, value, ms: DIE_MS, set: { dice: value, rolled: G.rolled, lastRoll: value } });

  if (G.rules.threeSixes && G.sixes >= 3) {
    tools.step({ big: 'THREE SIXES!', mood: 'bad', text: `${name} loses the turn`, color: META[color].c, ids: [id] });
    pause(tools, `${name} rolled three 6s in a row. Turn passes.`, THREE_SIXES_MS);
    nextTurn(G);
    return;
  }

  const moves = legalTokens(G, color, value);
  if (!moves.length) {
    pause(tools, `${name} rolled a ${value}. No moves, turn passes.`, NO_MOVES_MS);
    nextTurn(G);
    return;
  }

  const [first] = moves;
  if (moves.every(i => G.tokens[color][i] === G.tokens[color][first])) {
    pause(tools, `${name} rolled a ${value}.`, NOTICE_MS);
    move(G, color, first, tools);
    return;
  }

  G.awaiting = true;
  G.msg = `${name} rolled a ${value}. Pick a token to move.`;
}

/* The words are read first, then the pause runs. */
function pause(tools, msg, ms) {
  tools.step({ set: { msg } });
  tools.step({ ms });
}

function move(G, color, i, tools) {
  const value = G.dice;
  const path = pathOf(G.tokens[color][i], value);
  const to = path[path.length - 1];
  const victims = victimsAt(G, color, to).map(victim => ({ color: victim.color, i: victim.i }));
  G.awaiting = false;
  G.tokens[color][i] = to;
  victims.forEach(victim => { G.tokens[victim.color][victim.i] = -1; });
  tools.step({ t: 'walk', color, i, path, victims, ms: path.length * HOP_MS + (victims.length ? CUT_MS : 0), set: { tokens: G.tokens, awaiting: false } });

  const name = nameOf(G, color);
  let again = value === 6 ? `${name} rolled a 6. Roll again.` : '';
  if (victims.length) {
    const who = [...new Set(victims.map(victim => nameOf(G, victim.color)))].join(' and ');
    again = `${name} cut ${who}! Roll again.`;
    tools.step({ big: 'CUT!', mood: 'bad', text: `${name} cut ${who}`, color: META[color].c, ids: [idOf(G, color), ...victims.map(victim => idOf(G, victim.color))] });
  }
  const allHome = G.tokens[color].every(progress => progress === HOME);
  if (to === HOME && !allHome) tools.step({ big: 'HOME!', mood: 'good', text: `${name} got a token home`, color: META[color].c, ids: [idOf(G, color)] });
  if (to === HOME && G.rules.homeBonus) again = `${name} got a token home. Roll again.`;

  G.dice = null;
  if (allHome) arrive(G, color, tools);
  else if (again) G.msg = again;
  else nextTurn(G);
}

function arrive(G, color, tools) {
  G.ranks.push(color);
  const left = G.players.filter(player => !G.ranks.includes(player.color));
  const place = (who, big, text, more) => tools.step({ big, text, color: META[who].c, ids: [idOf(G, who)], ...more });
  if (left.length > 1) {
    place(color, `${ORDINALS[G.ranks.length - 1]} PLACE!`, `${nameOf(G, color)} got all four tokens home`, { mood: 'good' });
    nextTurn(G);
    return;
  }
  G.ranks.push(...left.map(player => player.color));
  G.over = true;
  const [winner] = G.ranks;
  G.msg = `${nameOf(G, winner)} wins!`;
  place(winner, 'WINNER!', `${nameOf(G, winner)} wins Ludo`, { win: true });
}

/* ---------- CPU players ---------- */

function threatsAt(G, color, progress) {
  if (progress < 0 || progress > LAST_ON_TRACK) return 0;
  const square = squareOf(color, progress);
  if (SAFE.has(square)) return 0;
  const hunters = G.players.filter(player => player.color !== color && !G.ranks.includes(player.color));
  return hunters.flatMap(player => G.tokens[player.color].filter(other => {
    if (other < 0 || other > LAST_ON_TRACK) return false;
    const gap = (square - squareOf(player.color, other) + 52) % 52;
    return gap >= 1 && gap <= 6 && other + gap <= LAST_ON_TRACK;
  })).length;
}

function scoreOf(G, color, i, value) {
  const from = G.tokens[color][i];
  const to = landing(from, value);
  let score = to / 10;
  if (from < 0) score += 45;
  if (to === HOME) score += 70;
  else if (to > LAST_ON_TRACK && from <= LAST_ON_TRACK) score += 35;
  if (to <= LAST_ON_TRACK) {
    const victims = victimsAt(G, color, to);
    if (victims.length) score += 90 + Math.max(...victims.map(victim => victim.progress)) / 2;
    if (SAFE.has(squareOf(color, to))) score += 18;
    score -= threatsAt(G, color, to) * 28;
  }
  return score + threatsAt(G, color, from) * 22 + Math.random() * 4;
}

function bestToken(G, color, value) {
  const scored = legalTokens(G, color, value).map(i => ({ i, score: scoreOf(G, color, i, value) }));
  return scored.sort((a, b) => b.score - a.score)[0].i;
}

/* ---------- what a remote shows ---------- */

function tokenHint(G, color, progress) {
  if (progress < 0) return 'Out!';
  const to = progress + G.dice;
  if (to === HOME) return 'Home!';
  if (victimsAt(G, color, to).length) return 'Cut!';
  return to <= LAST_ON_TRACK && SAFE.has(squareOf(color, to)) ? 'Safe ★' : '';
}

function remoteTokens(G, color, live) {
  const movable = live ? legalTokens(G, color, G.dice) : [];
  const tokens = G.tokens[color].map((progress, i) => {
    const can = movable.includes(i);
    const where = progress < 0 ? 'In the yard' : progress === HOME ? 'Home' : `${HOME - progress} to go`;
    return { n: i + 1, where, progress: Math.max(0, Math.round(progress / HOME * 100)), home: progress === HOME, can, hint: can ? tokenHint(G, color, progress) : '' };
  });
  return { kind: 'tokens', color: META[color].c, live, act: { a: 'pick' }, tokens };
}

function remoteDice(G, player, live) {
  const mine = current(G) === player;
  let note = '';
  if (!mine && !G.over) note = `${current(G).name} is playing`;
  if (mine && G.awaiting) note = 'Now move a token';
  return { kind: 'dice', key: 'ludo-' + player.color, roll: G.rolled[player.color] || 0, values: [mine && G.dice !== null ? G.dice : G.lastRoll], live, act: { a: 'roll' }, note };
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  turnOf,

  options: [
    { key: 'luckyDice', label: 'Lucky dice', sub: 'More cuts and comebacks', value: FRESH_RULES.luckyDice },
    { key: 'threeSixes', label: 'Three 6s lose the turn', sub: '', value: FRESH_RULES.threeSixes },
    { key: 'homeBonus', label: 'Extra roll for getting home', sub: '', value: FRESH_RULES.homeBonus },
    { key: 'oneEnters', label: 'A 1 also leaves the yard', sub: '', value: FRESH_RULES.oneEnters }
  ],

  setup({ players, rules = {}, last }) {
    const seated = players.map((player, i) => ({ ...player, color: player.color || SEATS[players.length][i] }));
    const place = player => (turnsOf(player.color) - turnsOf(seated[0].color) + 4) % 4;
    const order = [...seated].sort((a, b) => place(a) - place(b));
    return {
      players: order,
      rules: { ...FRESH_RULES, ...rules },
      turn: 0,
      tokens: Object.fromEntries(order.map(player => [player.color, [-1, -1, -1, -1]])),
      dice: null,
      awaiting: false,
      sixes: 0,
      ranks: [],
      over: false,
      dry: {},
      rolled: {},
      lastRoll: last ? last.lastRoll : 6,
      msg: `${order[0].name} goes first. Roll the dice.`
    };
  },

  act(G, seat, action, tools) {
    if (turnOf(G) !== seat) return false;
    if (action.a === 'roll') {
      if (G.awaiting || G.dice !== null) return false;
      roll(G, tools);
      return true;
    }
    if (action.a !== 'pick' || !G.awaiting) return false;
    const { color } = current(G);
    if (!legalTokens(G, color, G.dice).includes(action.i)) return false;
    move(G, color, action.i, tools);
    return true;
  },

  next(G) {
    if (G.over || !current(G).cpu) return null;
    return { kind: 'cpu', seat: G.turn, wait: G.awaiting ? PICK_THINK_MS : ROLL_THINK_MS };
  },

  think(G) {
    if (!G.awaiting) return { a: 'roll' };
    return { a: 'pick', i: bestToken(G, current(G).color, G.dice) };
  },

  view: G => G,

  remote(G, seat, busy) {
    const player = G.players[seat];
    if (!player) return { status: G.msg, buttons: [] };
    const { color } = player;
    const mine = !G.over && current(G) === player && !player.cpu;
    const turn = mine && !busy;
    let prompt = '';
    if (turn) prompt = G.awaiting ? `You rolled a ${G.dice}. Pick a token.` : 'Your turn!';
    else if (mine && G.dice !== null) prompt = `You rolled a ${G.dice}!`;
    return {
      status: G.msg,
      buttons: [],
      me: { name: player.name, color: META[color].c, sub: `${G.tokens[color].filter(progress => progress === HOME).length} of 4 home` },
      turn,
      prompt,
      board: { kind: 'stack', parts: [remoteDice(G, player, turn && !G.awaiting && G.dice === null), remoteTokens(G, color, turn && G.awaiting)] }
    };
  }
};
