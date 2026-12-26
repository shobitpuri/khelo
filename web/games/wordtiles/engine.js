import { chooseCpuMove, findMoves } from './finder.js';
import { COUNTS, SIZE, VALUES, analyse } from './board.js';
import { loadWords } from './words.js';

/* Word Tiles without a screen. */

export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const META = {
  red:    { label: 'Red',    c: 'var(--p-red)', d: '#a51f25', on: '#ffffff' },
  green:  { label: 'Green',  c: 'var(--p-green)', d: '#0f6b39', on: '#ffffff' },
  yellow: { label: 'Yellow', c: 'var(--p-yellow)', d: '#b07f00', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: 'var(--p-blue)', d: '#163f9c', on: '#ffffff' }
};
export const LAY_MS = 220;
const READ_MS = 350;
const THINK_MS = 700;
export const RACK = 7;
const SCORELESS = 6;
const GOOD_SCORE = 30;
const PURPLE = 'var(--p-purple)';

const turnOf = G => (G.over ? -1 : G.turn);
const blank = tiles => tiles.map(() => '');

/* ---------- tiles ---------- */

function newBag(tools) {
  return tools.shuffle(Object.keys(COUNTS).flatMap(letter => Array(COUNTS[letter]).fill(letter)));
}

function refill(G, player, tools) {
  while (player.rack.length < RACK && G.bag.length) player.rack.push(tools.known(G.bag.pop()));
}

/* The tiles a player wants to lay, or null when something is off. */
function tilesFrom(G, player, wanted) {
  if (!Array.isArray(wanted) || !wanted.length || wanted.length > player.rack.length) return null;
  const tiles = wanted.map(tile => {
    const { sq, i, l } = tile || {};
    const held = player.rack[i];
    const b = held === '?';
    return { sq, i, l: b ? String(l || '').toLowerCase() : held, b };
  });
  const fine = tiles.every(({ sq, l }) => Number.isInteger(sq) && sq >= 0 && sq < SIZE * SIZE && !G.board[sq] && /^[a-z]$/.test(l || ''));
  const different = key => new Set(tiles.map(tile => tile[key])).size === tiles.length;
  return fine && different('sq') && different('i') ? tiles : null;
}

const without = (rack, indices) => rack.filter((_, i) => !indices.includes(i));

/* ---------- turns ---------- */

function play(G, seat, wanted, tools) {
  const player = G.players[seat];
  const tiles = tilesFrom(G, player, wanted);
  if (!tiles) return false;
  const placed = tiles.map(({ sq, l, b }) => ({ sq, l, b }));
  const result = analyse(G.board, placed, G.firstMove);
  if (!result.ok) return result.reason || false;
  if (player.cpu) tools.step({ t: 'lay', placed, ms: placed.length * LAY_MS + READ_MS });
  placed.forEach(({ sq, l, b }) => { G.board[sq] = { l, b }; });
  player.rack = without(player.rack, tiles.map(({ i }) => i));
  player.score += result.score;
  G.firstMove = false;
  G.scoreless = 0;
  G.last = placed.map(({ sq }) => sq);
  const words = result.words.map(({ word }) => word.toUpperCase()).join(', ');
  G.log.unshift({ who: seat, text: words, score: result.score });
  refill(G, player, tools);
  tellPlay(G, player, words, result, tools);
  if (!player.rack.length && !G.bag.length) finish(G, player, tools);
  else nextTurn(G, tools);
  return true;
}

function tellPlay(G, { id, name, color }, words, { score, bingo }, tools) {
  const { board, last, log, firstMove } = G;
  tools.step({ t: 'score', score, sound: 'stamp', set: { board, last, log, firstMove } });
  const more = { mood: 'good', color: META[color].c, ids: [id] };
  if (bingo) tools.step({ big: 'BINGO!', text: `${name} used all seven tiles: ${words} for ${score}`, ...more });
  else if (score >= GOOD_SCORE) tools.step({ big: `${score} POINTS!`, text: `${name} played ${words}`, ...more });
}

function pass(G, text, tools) {
  G.scoreless += 1;
  G.log.unshift({ who: G.turn, text, score: 0 });
  nextTurn(G, tools);
  return true;
}

function swap(G, seat, wanted, tools) {
  const player = G.players[seat];
  if (!Array.isArray(wanted) || G.bag.length < RACK) return false;
  const indices = [...new Set(wanted)].filter(i => Number.isInteger(i) && i >= 0 && i < player.rack.length);
  if (!indices.length) return false;
  const out = indices.map(i => player.rack[i]);
  player.rack = without(player.rack, indices);
  refill(G, player, tools);
  G.bag = tools.shuffle([...G.bag, ...out]);
  return pass(G, `Swapped ${out.length} ${out.length === 1 ? 'tile' : 'tiles'}`, tools);
}

function nextTurn(G, tools) {
  if (G.scoreless >= SCORELESS) {
    G.log.unshift({ who: -1, text: 'Six scoreless turns in a row. Game over.' });
    finish(G, null, tools);
    return;
  }
  G.turn = (G.turn + 1) % G.players.length;
}

/* Tiles left over count against you, and for whoever went out. */
function finish(G, outPlayer, tools) {
  let pool = 0;
  G.players.forEach(player => {
    const left = player.rack.reduce((sum, letter) => sum + VALUES[tools.known(letter)], 0);
    player.score -= left;
    pool += left;
  });
  if (outPlayer) outPlayer.score += pool;
  G.over = true;
  const [first, second] = [...G.players].sort((a, b) => b.score - a.score);
  if (first.score === second.score) tools.step({ big: 'TIE!', text: `Tied on ${first.score} points`, color: PURPLE, ids: [] });
  else tools.step({ big: 'WINNER!', text: `${first.name} wins with ${first.score} points`, color: META[first.color].c, ids: [first.id], win: true });
}

/* ---------- CPU players ---------- */

function toRack(rack, placed) {
  const left = [...rack];
  return placed.map(({ sq, l, b }) => {
    const i = left.indexOf(b ? '?' : l);
    left[i] = null;
    return { sq, i, l };
  });
}

/* Swap everything except one blank, one S and one E. */
function worstTiles(rack) {
  const indices = rack.map((_, i) => i).filter(i => !'?se'.includes(rack[i]) || rack.indexOf(rack[i]) !== i);
  return indices.length ? indices : [0];
}

function think(G, seat) {
  const { rack } = G.players[seat];
  const best = chooseCpuMove(findMoves(G.board, rack, G.firstMove), G.level);
  if (best) return { a: 'play', tiles: toRack(rack, best.placed) };
  return G.bag.length >= RACK ? { a: 'swap', tiles: worstTiles(rack) } : { a: 'pass' };
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  wholeBoard: true,
  turnOf,
  load: loadWords,

  setup({ players, level = 2 }, tools) {
    const G = {
      players: players.map((player, i) => ({ ...player, color: player.color || COLORS[i], score: 0, rack: [] })),
      level,
      board: Array(SIZE * SIZE).fill(null),
      bag: newBag(tools),
      turn: 0,
      scoreless: 0,
      firstMove: true,
      last: [],
      log: [],
      over: false
    };
    G.players.forEach(player => refill(G, player, tools));
    return G;
  },

  act(G, seat, { a, tiles }, tools) {
    if (turnOf(G) !== seat) return false;
    if (a === 'play') return play(G, seat, tiles, tools);
    if (a === 'swap') return swap(G, seat, tiles, tools);
    return a === 'pass' && pass(G, 'Passed', tools);
  },

  next: G => (!G.over && G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null),
  think,

  view(G, seat) {
    const players = G.players.map((player, i) => (i === seat || G.over ? player : { ...player, rack: blank(player.rack) }));
    return { ...G, bag: blank(G.bag), players };
  },

  remote: G => ({ status: G.over ? 'Game over.' : `${G.players[G.turn].name} is looking for a word.`, buttons: [] })
};
