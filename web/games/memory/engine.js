import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';

/* Memory without a screen: turn over two cards, keep them when they match. */

const LOOK_MS = 1300;
const FACES = 24;
/* How many of the last cards a CPU player still remembers. */
const REMEMBERS = [0, 3, 8, 99];

const sizeOf = rules => (rules && rules.cards) || 24;
const isAlone = G => G.players.length === 1;
const nameOf = (G, seat) => G.players[seat].name;
export const pairsText = count => (count === 1 ? '1 pair' : `${count} pairs`);
export const triesText = count => (count === 1 ? '1 try' : `${count} tries`);
const isHidden = (G, i) => G.owner[i] < 0 && !G.open.includes(i);

function flip(G, seat, i, tools) {
  if (G.phase !== 'pick' || !Number.isInteger(i) || i < 0 || i >= G.faces.length || !isHidden(G, i)) return false;
  const face = tools.known(G.faces[i] + 1) - 1;
  G.open.push(i);
  G.seen = [...G.seen.filter(k => k !== i), i];
  tools.step({ sound: 'card' });
  if (G.open.length === 1) {
    G.msg = isAlone(G) ? 'And its partner?' : `${nameOf(G, seat)} turns another.`;
    return true;
  }
  G.tries += 1;
  if (tools.known(G.faces[G.open[0]] + 1) - 1 === face) matched(G, seat, tools);
  else G.phase = 'look';
  return true;
}

function matched(G, seat, tools) {
  G.open.forEach(i => { G.owner[i] = seat; });
  G.open = [];
  G.scores[seat] += 1;
  G.msg = isAlone(G) ? 'A pair!' : `${nameOf(G, seat)} found a pair and goes again.`;
  moment(G, seat, 'Pair!');
  tools.step({ sound: 'good' });
  if (G.owner.every(owner => owner >= 0)) end(G, tools);
}

function end(G) {
  const order = G.players.map((_, seat) => seat).sort((a, b) => G.scores[b] - G.scores[a]);
  if (isAlone(G)) {
    G.msg = `All ${pairsText(G.scores[0])} in ${triesText(G.tries)}.`;
    finish(G, order, 'Well done!', () => triesText(G.tries));
    return;
  }
  const [first, second] = order;
  const drawn = G.scores[first] === G.scores[second];
  G.msg = drawn ? `${nameOf(G, first)} and ${nameOf(G, second)} both have ${pairsText(G.scores[first])}.` : `${nameOf(G, first)} wins with ${pairsText(G.scores[first])}.`;
  finish(G, order, drawn ? "It's a draw!" : winsText(nameOf(G, first)), seat => pairsText(G.scores[seat]));
}

/* ---------- CPU players ---------- */

function think(G) {
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const hidden = G.faces.map((_, i) => i).filter(i => isHidden(G, i));
  const known = G.seen.filter(i => isHidden(G, i)).slice(-REMEMBERS[G.level]);
  const partner = i => known.find(k => k !== i && G.faces[k] === G.faces[i]);
  if (G.open.length === 1) {
    const match = partner(G.open[0]);
    return { a: 'flip', i: match ?? pick(hidden) };
  }
  const sure = known.find(i => partner(i) !== undefined);
  const fresh = hidden.filter(i => !known.includes(i));
  return { a: 'flip', i: sure ?? pick(fresh.length ? fresh : hidden) };
}

export const engine = {
  passAround: true,
  wholeBoard: true,
  options: [{ key: 'cards', label: 'Cards', sub: 'On the table', choices: [['16', 16], ['24', 24], ['36', 36]], value: 24 }],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const kinds = tools.shuffle(Array.from({ length: FACES }, (_, k) => k)).slice(0, sizeOf(rules) / 2);
    const faces = tools.shuffle([...kinds, ...kinds]);
    tools.step({ sound: 'card' });
    return { players, level, rules, turn: 0, over: false, phase: 'pick', faces, owner: faces.map(() => -1), open: [], seen: [], scores: players.map(() => 0), tries: 0, msg: players.length === 1 ? 'Turn over two cards.' : `${players[0].name} goes first.` };
  },

  act(G, seat, { a, i }, tools) {
    if (G.over || seat !== G.turn) return false;
    return a === 'flip' && flip(G, seat, i, tools);
  },

  next(G) {
    if (G.over) return null;
    if (G.phase === 'look') return { kind: 'hide', wait: LOOK_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 700, vary: 300 } : null;
  },

  advance(G, due, tools) {
    G.open = [];
    G.phase = 'pick';
    G.turn = (G.turn + 1) % G.players.length;
    G.msg = isAlone(G) ? 'Not a pair. Try again.' : `Not a pair. ${nameOf(G, G.turn)}'s turn.`;
    tools.step({ sound: 'card' });
  },

  think,
  view: G => ({ ...G, seen: [], faces: G.faces.map((face, i) => (isHidden(G, i) ? -1 : face)) }),

  remote(G, seat) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const turn = !G.over && G.turn === seat && G.phase === 'pick';
    const sub = isAlone(G) ? triesText(G.tries) : pairsText(G.scores[seat]);
    return { me: { name: nameOf(G, seat), color: colourOf(G, seat), sub }, status: G.msg, turn, prompt: turn ? 'Tap a card' : '', board: null, buttons: [] };
  },

  best: G => ({ key: `${sizeOf(G.rules)}`, value: G.tries, low: true, text: triesText(G.tries) })
};
