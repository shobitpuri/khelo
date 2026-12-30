/*
 * Every engine plays many random games: nothing breaks, every game ends, a replay is identical,
 * no player is sent a secret, and a move shown before the server answers is the move the server makes.
 */
import { isDeepStrictEqual } from 'node:util';
import { glance, glanceText, placesOf, winnerOf } from '../../web/engine/glance.js';
import { diff, patch } from '../../web/engine/patch.js';
import { Unsure, createSureTools, createTools } from '../../web/engine/tools.js';
import { legalMoves } from '../../web/games/chess/rules.js';
import { legalMoves as partyLegal } from '../../web/games/partychess/rules.js';
import { pairsIn } from '../../web/games/mahjong/rules.js';
import { jumpsFrom } from '../../web/games/marbles/engine.js';
import { placesStartingWith } from '../../web/games/shared/places.js';

const NOW = 1e12;
const FEWER = { business: 4, chess: 6, partychess: 6, checkers: 4, wordtiles: 6 };
const letters = [...'abcdefghijklmnopqrstuvwxyz'];

/* What a player could try in a contest: their own board decides. */
const contest = (tries, extra = {}) => ({
  players: [1, 2, 3],
  patient: true,
  online: seed => seed % 2 === 0,
  actions: G => (G.phase === 'ready' ? [{ a: 'go' }] : G.players.flatMap((_, as) => (G.boards[as] && G.gains[as] === null ? [...tries(G.boards[as]), ...(G.boards[as].past && G.boards[as].past.length < 28 ? [] : [{ a: 'stop' }])].map(action => ({ ...action, as })) : []))),
  wrong: G => G.podium.length !== G.players.length || G.totals.some(points => points < 0),
  ...extra
});
const SPOTS = ['waste', 'home0', 'home1', ...Array.from({ length: 7 }, (_, k) => `pile${k}`)];
const solitaireTries = () => [{ a: 'draw' }, { a: 'draw' }, { a: 'undo' }, { a: 'finish' }, ...SPOTS.flatMap(from => ['home', ...SPOTS.slice(3)].flatMap(to => [1, 2, 3, 5].map(count => ({ a: 'move', from, to, count }))))];
const sudokuTries = board => board.cells.flatMap((n, i) => (n && !board.wrong[i] ? [] : [{ a: 'put', i, n: board.answer[i] }, { a: 'put', i, n: 1 + i % 9 }, { a: 'note', i, n: 5 }, { a: 'clear', i }])).concat({ a: 'help', i: 40 });

const GAMES = {
  mahjong: contest(board => [...pairsIn(board.tiles).map(([i, j]) => ({ a: 'pair', i, j })), { a: 'hint' }, { a: 'mix' }], { rules: seed => ({ layout: seed % 17 || 99, rounds: [1, 3][seed % 2] }) }),
  solitaire: contest(solitaireTries, { rules: seed => ({ draw: seed % 2 ? 1 : 3, rounds: 1 }) }),
  marbles: contest(board => board.holes.flatMap((_, from) => jumpsFrom(board, from).map(to => ({ a: 'jump', from, to }))).concat({ a: 'undo' }), { rules: seed => ({ start: 1 + seed % 3, rounds: 3 }) }),
  queens: contest(board => board.marks.flatMap((mark, i) => [{ a: 'set', i, mark: (mark + 1) % 3 }]).concat(board.answer.map(i => ({ a: 'set', i, mark: 2 })), { a: 'cross', squares: [0, 1, 2, 9] }, { a: 'clear' }, { a: 'help' }), { rules: seed => ({ size: 6 + seed % 4, rounds: 1 }) }),
  crossword: contest(board => board.letters.flatMap((letter, i) => (board.used[i] ? [{ a: 'put', i, letter: board.answer[i] }, { a: 'put', i, letter: board.answer[i] }, { a: 'put', i, letter: 'E' }, { a: 'help', i }] : [])).concat({ a: 'check' }), { rules: seed => ({ grid: 1 + seed % 3, rounds: 1 }) }),
  tippy: { players: [1, 2, 5, 8], patient: true, actions: G => [...offers(engines.tippy, G).filter(({ a }) => a !== 'stop'), ...(G.turns[0] > 3 ? [{ a: 'stop' }] : [])], rules: seed => ({ inside: 1 + seed % 3, turns: [1, 3, 5][seed % 3] }), wrong: G => G.podium.length !== G.players.length || G.inside.length !== 8 || G.stars.some(stars => stars < 0) },
  imposter: {
    players: [3, 5, 8, 12],
    patient: true,
    online: seed => seed % 2 === 0,
    rules: seed => ({ imposters: 1 + seed % 3, hint: seed % 2, guess: seed % 4 ? 1 : 0, time: 0, surprise: seed % 3 ? 0 : 1, clues: seed % 4 < 2 ? 1 : 0, rounds: 3, kinds: seed % 5 ? 8191 : 4 }),
    actions: G => [...offers(engines.imposter, G), ...G.players.flatMap((_, as) => [{ a: 'clue', text: `clue ${G.clues.length}`, as }, { a: 'vote', target: (as + 1) % G.players.length, as }, { a: 'seen', as }])],
    wrong: G => G.podium.length !== G.players.length || G.round !== 3 || new Set(G.used).size !== 3 || G.totals.some(points => points < 0 || points > 6)
  },
  zindagi: {
    players: [2, 3, 6],
    actions: (G, seat) => [...offers(engines.zindagi, G).filter(({ as }) => as === seat), ...(G.phase === 'bet' ? [{ a: 'bet', picks: [3, 8] }] : [])],
    wrong: G => G.podium.length !== G.players.length || G.retired.length !== G.players.length || G.cash.some(cash => cash < 0) || new Set(G.houses.flat()).size !== G.houses.flat().length
  },
  sudoku: contest(sudokuTries, { rules: seed => ({ puzzle: 1 + seed % 3, rounds: 1 }) }),
  connect4: { players: [2], actions: () => Array.from({ length: 7 }, (_, c) => ({ a: 'drop', c })), over: G => !!G.result },
  clash: {
    players: [2, 3, 5, 8],
    actions(G, seat) {
      const plays = G.hands[seat].flatMap(id => (id[0] === 'K' ? ['R', 'Y', 'G', 'B'].map(color => ({ a: 'play', id, color })) : [{ a: 'play', id }]));
      const others = G.players.map((_, k) => k).filter(k => k !== seat);
      return [...plays, ...plays, { a: 'draw' }, { a: 'keep' }, { a: 'call' }, ...others.map(as => ({ a: 'catch', as }))];
    },
    wrong: G => new Set([...G.deck, ...G.discard, ...G.hands.flat()]).size !== 108 || !G.hands[G.podium[0].pi].length === false
  },
  ludo: {
    players: [2, 3, 4],
    actions: () => [{ a: 'roll' }, { a: 'pick', i: 0 }, { a: 'pick', i: 1 }, { a: 'pick', i: 2 }, { a: 'pick', i: 3 }],
    rules: seed => ({ luckyDice: seed % 2 === 0, threeSixes: seed % 3 > 0, homeBonus: seed % 5 > 0, oneEnters: seed % 7 === 0 }),
    wrong: G => new Set(G.ranks).size !== G.players.length || Object.values(G.tokens).flat().some(p => p < -1 || p > 56)
  },
  snakes: { players: [2, 3, 4], rules: seed => ({ drama: seed % 2 === 0, sixToStart: seed % 3 === 0, bounce: seed % 5 === 0, threeSixes: seed % 4 > 0 }), wrong: G => Object.values(G.pos).filter(square => square === 100).length !== G.ranks.length },
  checkers: { players: [2, 3, 4, 6], actions: (G, seat) => [thought('checkers', G, seat)], wrong: G => G.board.filter(owner => owner >= 0).length !== 10 * G.players.length },
  chess: { players: [2], rules: seed => ({ chess960: seed % 2 === 0, crazyhouse: seed % 3 === 0, clock: 5 }), actions: G => [...chessMoves(G.pos), ...(G.moves.length > 200 ? [{ a: 'resign' }] : []), { a: 'draw' }, { a: 'answer', yes: false, as: 0 }], over: G => !!G.result, patient: true },
  partychess: { players: [3, 4], actions: G => [...partyMoves(G.pos), ...(G.moves.length > 200 ? [{ a: 'resign' }] : [])], wrong: G => !G.pos.result },
  wordtiles: { players: [2, 3, 4], actions: (G, seat) => [thought('wordtiles', G, seat)], wrong: G => G.board.filter(Boolean).length + G.bag.length + G.players.reduce((sum, { rack }) => sum + rack.length, 0) !== 100 },
  business: {
    players: [2, 3, 4],
    rules: seed => ({ auctions: seed % 2 === 0, passStart: seed % 3 === 0, restSkips: seed % 4 > 0 }),
    actions: G => offers(engines.business, G),
    over: G => G.over || G.turns > 400,
    wrong: G => G.players.some(({ cash }) => cash < 0) || G.owner.some(pi => pi >= 0 && G.players[pi].out)
  },
  bluff: { players: [2, 4, 6], actions: (G, seat) => [...bluffs(G, seat), { a: 'pass' }, ...everyone(G, { a: 'bluff' })], wrong: G => G.podium.length !== G.players.length },
  donkey: { players: [3, 4, 6], wrong: G => G.podium.length !== G.players.length },
  teendopaanch: { players: [3], wrong: G => G.podium.length !== 3 },
  seep: { players: [2, 4], wrong: G => G.taken.flat().length !== 52 },
  teenpatti: { players: [2, 4, 6], rules: seed => ({ hands: [5, 10, 0][seed % 3], boot: 100 }), wrong: G => total(G.chips) !== 1000 * G.players.length },
  poker: { players: [2, 4, 6], rules: seed => ({ hands: [5, 10, 0][seed % 3], blind: 50 }), wrong: G => total(G.chips) !== 1000 * G.players.length },
  tictactoe: { players: [2], rules: seed => ({ endless: seed % 2, target: 1 + seed % 3 }) },
  dots: { players: [2, 3, 4], actions: G => ['h', 'v'].flatMap(d => G.board[d].map((_, i) => ({ a: 'line', d, i }))), wrong: G => total(G.scores) !== G.board.boxes.length },
  hangman: { players: [2, 3, 8], actions: G => [...letters.map(letter => ({ a: 'guess', letter })), { a: 'solve', text: 'wrong' }, { a: 'solve', text: G.word }] },
  atlas: { players: [2, 3, 8], actions: G => [...placesStartingWith(G.letter).map(text => ({ a: 'say', text })), { a: 'pass' }, { a: 'pass' }] },
  rmcs: { players: [4], wrong: G => G.round !== 8 },
  npat: { players: [2, 3, 8], actions: G => G.players.flatMap((_, as) => [...['name', 'place', 'animal', 'thing'].flatMap(cat => ['ab', '', G.letter + 'xy', G.letter + 'ab'].map(value => ({ a: 'answer', cat, value, as }))), { a: 'stop', as }, { a: 'ready', as }, { a: 'ready', as }, { a: 'challenge', target: 0, cat: 'name', as }]), wrong: G => G.round !== 5 },
  tambola: { players: [2, 5, 12], actions: G => G.players.flatMap((_, as) => [...G.tickets[as].filter(Boolean).map(n => ({ a: 'mark', n, as })), ...['full', 'second', 'top', 'star', 'ladoo', 'dinner'].map(prize => ({ a: 'claim', prize, as }))]) }
};
const SECRET_LISTS = ['deck', 'stock', 'fan', 'pile', 'bag', 'hunt', 'cpuStops', 'claims', 'used'];
const PUBLIC_PILES = ['teenpatti', 'poker'];
const STRANGE = [null, 7, 'x', [], {}, { a: 'play' }, { a: 'play', id: {}, cards: [null], i: -1 }, { a: 'move', card: 'S1', index: 'length' }, { a: 'line', d: '__proto__', i: 'x' }, { a: 'raise', total: NaN }, { a: 'answer', cat: '__proto__', value: {} }, { a: 'challenge', target: 'x', cat: 'constructor' }, { a: 'take', k: 0.5 }, { a: 'claim', prize: '__proto__' }, { a: 'say', text: {} }, { a: 'guess', letter: ['a'] }, { a: 'accuse', target: '1' }];
const ROUNDS = Number(process.env.ROUNDS) || 60;
const only = process.argv.slice(2);
let failed = 0;

const engines = {};
const thought = (id, G, seat) => engines[id].think(G, seat);
const chessMoves = pos => legalMoves(pos).map(({ from, to, promo }) => ({ a: 'move', from, to, promo }));
const partyMoves = pos => partyLegal(pos).map(({ from, to }) => ({ a: 'move', from, to }));
const total = numbers => numbers.reduce((sum, n) => sum + n, 0);
const plain = value => JSON.parse(JSON.stringify(value));
const everyone = (G, action) => G.players.map((_, as) => ({ ...action, as }));
const bluffs = (G, seat) => G.hands[seat].flatMap((id, k) => [1, 5, 13].map(rank => ({ a: 'play', cards: G.hands[seat].slice(k, k + 1 + k % 4), rank })));

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 700)}`}`);
}

function seeded(seed) {
  let value = seed * 7919 + 17;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
}

const people = count => Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, cpu: false }));

/* Every button any player has now. */
function offers(engine, G) {
  return G.players.flatMap((_, as) => {
    const text = JSON.stringify(engine.remote(engine.view(G, as), as, false));
    return (text.match(/"act":\{[^{}]*\}/g) || []).map(found => ({ ...JSON.parse(found.slice(6)), as }));
  });
}

/* ---------- what must hold after every step ---------- */

function leak(id, G, view, seat) {
  for (const key of SECRET_LISTS) {
    if (key === 'pile' && PUBLIC_PILES.includes(id)) continue;
    if (view[key] && (view[key].seat !== undefined || view[key].some(Boolean))) return key;
  }
  const shown = owner => owner === seat || (G.shown || []).includes(owner) || (id === 'clash' && G.over);
  if (view.hands && view.hands.some((hand, owner) => !shown(owner) && hand.some(Boolean))) return 'hands';
  if (id === 'teenpatti' && seat >= 0 && !G.seen[seat] && !G.shown.includes(seat) && view.hands[seat].some(Boolean)) return 'own cards';
  if (id === 'wordtiles' && !G.over && view.players.some(({ rack }, owner) => owner !== seat && rack.some(Boolean))) return 'racks';
  if (id === 'hangman' && G.phase === 'play' && !G.over && [...view.word].some(ch => ch !== ' ' && ch !== '_' && G.guessed[ch.toLowerCase()] !== 'hit')) return 'word';
  if (id === 'rmcs' && G.phase === 'deal' && view.roles.filter(role => role >= 0).length > 1) return 'roles';
  if (view.boards && G.players.length > 1 && view.boards.some((board, owner) => board && owner !== seat)) return 'boards';
  if (['sudoku', 'queens', 'crossword'].includes(id) && view.boards.some(board => board && board.answer.some(Boolean))) return 'the answer';
  if (id === 'imposter' && !['result', 'over'].includes(G.phase)) {
    const isImposter = G.imposters.includes(seat);
    const card = seat >= 0 && (G.online || G.phase === 'look');
    if (view.word && (!card || isImposter)) return 'the word';
    if (view.imposters.some(who => who !== seat && !(G.phase === 'guess' && who === G.accused)) || (!card && G.phase !== 'guess' && view.imposters.length)) return 'who the imposter is';
    if (view.everybody || (G.phase === 'vote' && view.votes.some((vote, voter) => voter !== seat && vote >= 0))) return 'the votes';
    const telling = JSON.stringify([view.msg, view.kind >= 0 && !view.word && !G.rules.hint && G.phase !== 'guess']);
    if (/true/.test(telling) || telling.includes(G.word)) return 'what it is about';
  }
  if (id === 'tippy' && view.inside.some(Boolean)) return 'what is under the flaps';
  if (id === 'solitaire' && view.boards.some(board => board && [...board.stock, ...board.piles.flatMap(pile => pile.down)].some(slot => board.faces[slot]))) return 'face-down cards';
  if (id === 'npat' && G.phase !== 'review' && !G.over && view.answers.some((row, owner) => owner !== seat && Object.values(row).some(text => text && !/^(.)\1\1$/.test(text)))) return 'answers';
  return '';
}

/* What the player's own screen would show at once, or null when it has to wait for the server. */
function predicted(engine, G, seat, action) {
  const draft = engine.view(structuredClone(G), seat);
  const tools = createSureTools({ now: NOW });
  try {
    return engine.act(draft, seat, action, tools) === true ? { view: plain(engine.view(draft, seat)), steps: tools.steps } : 'refused';
  } catch (error) {
    if (error instanceof Unsure) return null;
    throw error;
  }
}

function wrongGuess(engine, before, after, seat, action, steps) {
  const guess = predicted(engine, before, seat, action);
  if (!guess) return '';
  if (guess === 'refused') return { action, guess };
  const truth = plain(engine.view(after, seat));
  const key = Object.keys({ ...truth, ...guess.view }).find(name => !isDeepStrictEqual(guess.view[name], truth[name]));
  if (key) return { action, key, guess: guess.view[key], truth: truth[key] };
  return isDeepStrictEqual(plain(guess.steps), plain(steps)) ? '' : { action, guess: guess.steps, truth: steps };
}

/* Red suits and black suits take turns, as long as the hand has both. */
const BY_SUIT = ['donkey', 'teendopaanch'];

function wrongOrder(id, G) {
  if (!BY_SUIT.includes(id)) return '';
  return G.hands.find(hand => {
    const suits = hand.map(card => card[0]).filter((suit, k, all) => suit !== all[k - 1]);
    const reds = suits.filter(suit => 'HD'.includes(suit)).length;
    const mixed = reds && reds < suits.length;
    return new Set(suits).size !== suits.length || mixed && suits.some((suit, k) => k && 'HD'.includes(suit) === 'HD'.includes(suits[k - 1]));
  }) || '';
}

/* What the back room is told: numbers without names, from any seat, and a seat that won. */
function wrongGlance(id, engine, G) {
  const views = [0, G.players.length - 1].map(seat => plain(engine.view(G, seat)));
  const texts = views.map(view => glanceText(id, glance(id, view)));
  if (texts.some(text => !text || /undefined|NaN|Player/.test(text)) || new Set(texts).size > 1) return texts;
  if (engine.turnOf(G) >= 0) return '';
  const winners = views.map(view => winnerOf(id, view));
  return winners.every(seat => seat === winners[0] && Number.isInteger(seat) && seat >= -1 && seat < G.players.length) ? '' : winners;
}

/* Everybody gets a place, and whoever won is first. */
function wrongPlaces(id, G) {
  const places = placesOf(id, G);
  const winner = winnerOf(id, G);
  const fine = places.length === G.players.length && Array.from(places).every(place => Number.isInteger(place) && place >= 1 && place <= G.players.length) && places.includes(1);
  return fine && (winner < 0 ? places.filter(place => place === 1).length > 1 : places[winner] === 1) ? '' : `places ${places}, winner ${winner}`;
}

/* ---------- one random game ---------- */

const isOver = (game, G) => (game.over ? game.over(G) : G.over);

export function playOut(id, engine, game, count, seed) {
  const pick = seeded(seed + 5000);
  const random = seeded(seed);
  const time = { now: NOW };
  const newTools = () => createTools(random, time);
  const rules = game.rules ? game.rules(seed) : {};
  const online = !!game.online && game.online(seed);
  let G = engine.setup({ players: people(count), level: 1 + seed % 3, rules, online }, newTools());
  const seen = people(count).map(() => ({}));
  let sure = 0;
  for (let turn = 0; turn < 30000; turn++) {
    if (isOver(game, G)) return { G, turn, sure };
    if (engine.turnOf(G) < 0) return { G, turn, bad: 'nobody to move, but not over' };
    const due = engine.next(G);
    const seat = engine.turnOf(G);
    const options = game.actions ? game.actions(G, seat) : offers(engine, G);
    const start = Math.floor(pick() * options.length);
    let done = false;
    for (let k = 0; k < options.length && !(due && pick() < (game.patient ? 0.002 : 0.3)); k++) {
      const { as = seat, ...action } = options[(start + k) % options.length];
      const draft = structuredClone(G);
      const tools = newTools();
      if (engine.act(draft, as, action, tools) !== true) continue;
      const bad = wrongGuess(engine, G, draft, as, action, tools.steps);
      if (bad) return { G, turn, bad };
      if (predicted(engine, G, as, action)) sure += 1;
      G = draft;
      done = true;
      break;
    }
    if (!done && !due) return { G, turn, bad: 'stuck', options };
    if (!done) engine.advance(G, due, newTools());
    engine.remote(engine.view(G, -1), -1, false);
    for (let k = -1; k < count; k++) {
      const secret = leak(id, G, engine.view(G, k), k);
      if (secret) return { G, turn, bad: `seat ${k} was sent ${secret}` };
    }
    seen.forEach((view, k) => {
      engine.remote(engine.view(G, k), k, false);
      const next = plain(engine.view(G, k));
      seen[k] = patch(view, plain(diff(view, next) ?? null));
      if (!isDeepStrictEqual(seen[k], next)) throw new Error(`patch lost something for seat ${k}`);
    });
    const mixedUp = wrongOrder(id, G);
    if (mixedUp) return { G, turn, bad: `the suits of ${mixedUp}` };
    if (turn % 10 === 0) {
      const bad = wrongGlance(id, engine, G);
      if (bad) return { G, turn, bad };
      const before = JSON.stringify(G);
      const strange = STRANGE[Math.floor(pick() * STRANGE.length)] || {};
      const draft = structuredClone(G);
      if (engine.act(draft, seat, strange, newTools()) !== true && JSON.stringify(G) !== before) return { G, turn, bad: 'junk changed the game' };
    }
  }
  return { G, turn: 'never ends', bad: 'never ends' };
}

for (const id of only.length ? only : Object.keys(GAMES)) {
  const { engine } = await import(`../../web/games/${id}/engine.js`);
  if (engine.load) await engine.load();
  engines[id] = engine;
  const rounds = Math.ceil(ROUNDS / (FEWER[id] || 1));
  const game = GAMES[id];
  const bad = [];
  let turns = 0;
  let sure = 0;
  for (let seed = 1; seed <= rounds && !bad.length; seed++) {
    const end = playOut(id, engine, game, game.players[seed % game.players.length], seed);
    const told = end.bad ? '' : wrongGlance(id, engine, end.G);
    if (told) bad.push([seed, 'the back room is told', told]);
    const placed = end.bad || engine.turnOf(end.G) >= 0 ? '' : wrongPlaces(id, end.G);
    if (placed) bad.push([seed, placed]);
    if (end.bad || (game.wrong && game.wrong(end.G))) bad.push([seed, end.turn, end.bad || 'a wrong end', end.options]);
    turns += Number(end.turn) || 0;
    sure += end.sure || 0;
  }
  check(`${id}: ${rounds} random games end properly, keep every secret and guess right (about ${Math.round(turns / rounds)} turns each, ${Math.round(100 * sure / turns)}% shown at once)`, !bad.length, bad);
  Math.random = () => 0.5;
  const play = seed => JSON.stringify(playOut(id, engine, game, game.players[0], seed));
  check(`${id}: the same chances give the same game`, [1, 2, 3].every(seed => play(seed) === play(seed)));
}

process.exit(failed ? 1 : 0);
