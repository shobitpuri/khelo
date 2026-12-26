import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { findPlace, lastLetter, placeKey, placesStartingWith } from '../shared/places.js';

/* Atlas without a screen. */

const START_LETTERS = 'abcdgjklmnprst';
const LONGEST = 40;
const SLIPS = [0, 0.3, 0.12, 0.03];

const nameOf = (G, pi) => G.players[pi].name;
const alive = (G, pi) => G.lives[pi] > 0;
const livesAtStart = G => (G.rules && G.rules.lives) || 2;
export const placesText = count => (count === 1 ? '1 place' : `${count} places`);
export const hearts = (G, pi) => '♥'.repeat(G.lives[pi]) + '♡'.repeat(livesAtStart(G) - G.lives[pi]);

/* ---------- rules ---------- */

const startTimer = (G, tools) => { G.timer = tools.timer((G.rules && G.rules.time) || 25); };
const freshLetter = tools => START_LETTERS[tools.below(START_LETTERS.length)];
const isUsed = (G, name) => G.chain.some(link => link.name === name);
const placesLeft = G => placesStartingWith(G.letter).filter(name => !isUsed(G, name));

function nextAlive(G, from) {
  for (let k = 1; k <= G.players.length; k++) {
    const pi = (from + k) % G.players.length;
    if (alive(G, pi)) return pi;
  }
  return from;
}

/* Why a place doesn't count, or nothing when it does. */
function problemWith(G, name, text) {
  if (!name) return `"${text}" isn't on our map. Try another place.`;
  const [first] = placeKey(name);
  if (first !== G.letter) return `${name} starts with ${first.toUpperCase()}. You need ${G.letter.toUpperCase()}.`;
  return isUsed(G, name) ? `${name} has already been used.` : '';
}

function sayPlace(G, pi, text, tools) {
  if (!text) return false;
  const name = findPlace(text);
  const problem = problemWith(G, name, text);
  if (problem) return problem;
  G.chain.push({ name, pi });
  G.points[pi] += 1;
  G.letter = lastLetter(name);
  if (!placesLeft(G).length) G.letter = freshLetter(tools);
  G.turn = nextAlive(G, pi);
  startTimer(G, tools);
  tools.step({ sound: 'good' });
  G.msg = `${nameOf(G, pi)}: ${name}! ${nameOf(G, G.turn)} needs ${G.letter.toUpperCase()}.`;
  return true;
}

function loseLife(G, pi, reason, tools) {
  const { id, name } = G.players[pi];
  G.lives[pi] -= 1;
  const out = !alive(G, pi);
  if (out) {
    moment(G, pi, 'Out!');
    tools.step({ big: 'OUT!', mood: 'bad', text: `${name} is out`, color: colourOf(G, pi), ids: [id] });
  } else {
    tools.step({ sound: 'bad' });
  }
  if (G.lives.filter(lives => lives > 0).length <= 1) {
    endGame(G, `${reason} ${name} is out.`);
    return true;
  }
  G.turn = nextAlive(G, pi);
  startTimer(G, tools);
  G.msg = `${reason} ${name} ${out ? 'is out!' : 'loses a life.'} ${nameOf(G, G.turn)} needs ${G.letter.toUpperCase()}.`;
  return true;
}

function endGame(G, text) {
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.lives[b] - G.lives[a] || G.points[b] - G.points[a]);
  const winner = nameOf(G, order[0]);
  G.msg = `${text} ${winner} wins!`;
  finish(G, order, winsText(winner), pi => placesText(G.points[pi]));
}

/* ---------- CPU players ---------- */

function think(G) {
  const options = placesLeft(G);
  if (!options.length || Math.random() < SLIPS[G.level]) return { a: 'stuck' };
  return { a: 'say', text: options[Math.floor(Math.random() * options.length)] };
}

/* ---------- what a player sees ---------- */

function promptFor(G, pi, live) {
  if (!alive(G, pi)) return 'You are out. Cheer the others on!';
  return live ? `A place starting with ${G.letter.toUpperCase()}` : '';
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  options: [
    { key: 'time', label: 'Time per turn', sub: 'Seconds to answer', choices: [['15 s', 15], ['25 s', 25], ['40 s', 40]], value: 25 },
    { key: 'lives', label: 'Lives', sub: 'Misses before you are out', choices: [['1', 1], ['2', 2], ['3', 3]], value: 2 }
  ],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, points: players.map(() => 0), chain: [], letter: freshLetter(tools) };
    G.lives = players.map(() => livesAtStart(G));
    G.msg = `${players[0].name} starts: a place beginning with ${G.letter.toUpperCase()}.`;
    startTimer(G, tools);
    tools.step({ sound: 'card' });
    return G;
  },

  act(G, seat, { a, text }, tools) {
    if (G.over || seat !== G.turn) return false;
    const { cpu, name } = G.players[seat];
    if (a === 'say') return sayPlace(G, seat, String(text || '').slice(0, LONGEST), tools);
    if (a === 'pass') return loseLife(G, seat, `${name} gives up.`, tools);
    return a === 'stuck' && cpu && loseLife(G, seat, `${name} can't think of one.`, tools);
  },

  next(G) {
    if (G.over) return null;
    if (G.players[G.turn].cpu) return { kind: 'cpu', seat: G.turn, wait: 1500, vary: 2500 };
    return { kind: 'time', at: G.timer.until };
  },

  advance: (G, due, tools) => loseLife(G, G.turn, 'Time up!', tools),
  think,
  view: G => G,

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const live = !G.over && !busy && G.turn === seat;
    const letter = G.letter.toUpperCase();
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: `${hearts(G, seat)} · ${placesText(G.points[seat])}` },
      turn: live,
      status: G.msg,
      prompt: promptFor(G, seat, live),
      board: { kind: 'text', key: `atlas-${G.started}-${G.chain.length}`, placeholder: `Starts with ${letter}`, label: 'Say it', act: { a: 'say' }, live, max: LONGEST, timer: live ? G.timer : null },
      buttons: live ? [{ label: 'Give up (lose a life)', warn: true, act: { a: 'pass' } }] : []
    };
  }
};
