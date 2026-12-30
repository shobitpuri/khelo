/*
 * The board games of 3.3.1 against the new engines: the same random game on both, move by move.
 * node tests/engine/classics_as_before.mjs [game ...]
 */
import { createTools } from '../../web/engine/tools.js';
import { legalMoves } from '../../web/games/chess/rules.js';
import { legalMoves as partyMoves } from '../../web/games/partychess/rules.js';
import { difference, fireTimer, nothing, oldWeb, online, plain, pretendToBeABrowser, seeded, takeOverTime, world } from './old_game.mjs';

const ROUNDS = Number(process.env.ROUNDS) || 12;
let choose = seeded(1);
const dice = n => Math.floor(choose() * n);
const pick = list => list[dice(list.length)];
const flag = () => dice(2) === 1;
const bigs = events => events.filter(event => event.big).map(({ big, mood, text, color, ids, win }) => plain({ big, mood, text, color, ids, win }));
const some = (one, keys) => Object.fromEntries(keys.map(key => [key, one[key]]));

/* Lay the same letters from either rack, whatever its order. */
function lay(rack, placed) {
  const left = [...rack];
  return placed.map(({ sq, l, b }) => {
    const i = left.indexOf(b ? '?' : l);
    left[i] = null;
    return { sq, i, l };
  });
}

const BUSINESS = ['players', 'owner', 'houses', 'mort', 'turn', 'phase', 'dice', 'doubles', 'again', 'pendingMove', 'debt', 'card', 'msg', 'log', 'outOrder', 'over', 'ranking', 'decks'];

function randomTrade(G, seat) {
  const partner = pick(G.players.map((_, pi) => pi).filter(pi => pi !== seat));
  const some = pi => G.owner.flatMap((owner, i) => (owner === pi && dice(4) === 0 ? [i] : []));
  return { a: 'trade', with: partner, give: some(seat), get: some(partner), giveCash: dice(40) * 100, getCash: dice(3) * 100 };
}

const GAMES = {
  snakes: {
    players: [2, 3, 4],
    /* Since then a 6 only opens, and gives no second roll when it can't be used: games without those two. */
    rules: () => ({ drama: flag(), sixToStart: false, bounce: true, threeSixes: flag(), playOn: false }),
    action: () => ({ a: 'roll' }),
    was: ({ game, lastRoll }) => ({ ...some(game, ['pos', 'turn', 'dice', 'over', 'msg', 'dry']), rolled: game.rolled || {}, events: game.events || {}, lastRoll }),
    is: G => some(G, ['pos', 'turn', 'dice', 'over', 'msg', 'dry', 'rolled', 'events', 'lastRoll']),
    remote: true
  },
  checkers: {
    players: [2, 3, 4, 6],
    rules: () => ({ playOn: false }),
    most: 160,
    action: (G, seat, engine) => engine.think(G, seat),
    was: ({ game }) => some(game, ['board', 'turn', 'moves', 'over', 'winner', 'last', 'lastMove', 'msg']),
    is: G => some(G, ['board', 'turn', 'moves', 'over', 'winner', 'last', 'lastMove', 'msg'])
  },
  chess: {
    players: [2],
    most: 220,
    rules: () => ({ chess960: flag(), crazyhouse: flag(), clock: 0 }),
    action: G => (dice(60) ? pick(legalMoves(G.pos).map(({ from, to, promo }) => ({ a: 'move', from, to, promo: promo && promo.toLowerCase() }))) : pick([{ a: 'draw' }, { a: 'answer', yes: flag(), seat: 1 }, { a: 'resign' }])),
    before: action => (action.a === 'answer' ? { ...action, a: 'drawAnswer' } : action),
    was: ({ game }, old) => ({ ...some(game, ['row', 'moves', 'result']), board: old.view('p0').board.squares }),
    is: G => ({ ...some(G, ['row', 'moves', 'result']), board: G.pos.board }),
    over: G => !!G.result
  },
  partychess: {
    players: [3, 4],
    most: 260,
    action: G => (dice(80) ? pick(partyMoves(G.pos).map(({ from, to }) => ({ a: 'move', from, to }))) : { a: 'resign' }),
    was: ({ game }) => some(game, ['pos', 'moves', 'last', 'over']),
    is: G => some(G, ['pos', 'moves', 'last', 'over'])
  },
  business: {
    players: [2, 3, 4],
    most: 500,
    rules: () => ({ auctions: flag(), passStart: flag(), restSkips: flag() }),
    /* Bid limits come from chance at another moment than before, so CPU players skip auctions here. */
    cpus: ({ auctions }, count) => (auctions ? 0 : dice(count + 1)),
    action(G, seat, engine) {
      const view = engine.remote(G, seat, false);
      const buttons = [...view.buttons, ...(view.ask ? view.ask.buttons : [])].filter(({ off }) => !off).map(({ act }) => act);
      const [dieButton] = G.trade ? [] : (view.board.parts[1] ? [view.board.parts[1].act] : []);
      const managing = view.lists[0].items.flatMap(item => item.buttons.map(({ act }) => act));
      if (managing.length && dice(3) === 0) return pick(managing);
      if (view.trade && !G.trade && dice(12) === 0) return randomTrade(G, seat);
      return pick([...buttons, ...(dieButton ? [dieButton] : [])]);
    },
    was: ({ game }) => ({ ...some(game, BUSINESS), auction: game.auction && { ...game.auction, limits: 0 }, offers: game.offers || {}, turns: game.turns || 0, rolled: game.rolled || {} }),
    is: G => ({ ...some(G, BUSINESS), auction: G.auction && { ...G.auction, limits: 0 }, offers: G.offers, turns: G.turns, rolled: G.rolled }),
    remote: G => !G.trade && !G.over
  },
  wordtiles: {
    players: [2, 3, 4],
    most: 80,
    action(G, seat, engine) {
      const action = dice(8) ? engine.think({ ...G, level: 1 + dice(3) }, seat) : pick([{ a: 'pass' }, { a: 'swap', tiles: [0, 1] }, { a: 'play', tiles: [{ sq: 112, i: 0, l: 'q' }, { sq: 113, i: 1, l: 'x' }] }]);
      const { rack } = G.players[seat];
      if (action.a === 'swap') return { ...action, letters: action.tiles.map(i => rack[i]) };
      return action.a === 'play' ? { ...action, placed: action.tiles.map(({ sq, i, l }) => ({ sq, l: rack[i] === '?' ? l : rack[i], b: rack[i] === '?' })) } : action;
    },
    before(action, old, seat) {
      const { rack } = old.snapshot('p' + seat).game.players[seat];
      if (action.a === 'play') return { a: 'play', tiles: lay(rack, action.placed) };
      return action.a === 'swap' ? { a: 'swap', tiles: lay(rack, action.letters.map(l => ({ l, b: l === '?' }))).map(({ i }) => i) } : action;
    },
    was: (state, old) => {
      const { game } = old.snapshot('p0');
      const racks = game.players.map((_, i) => [...old.snapshot('p' + i).game.players[i].rack].sort());
      return { ...some(game, ['board', 'turn', 'scoreless', 'firstMove', 'last', 'log', 'over']), racks, scores: game.players.map(({ score }) => score), bag: game.bag.length };
    },
    is: G => ({ ...some(G, ['board', 'turn', 'scoreless', 'firstMove', 'last', 'log', 'over']), racks: G.players.map(({ rack }) => [...rack].sort()), scores: G.players.map(({ score }) => score), bag: G.bag.length })
  }
};

/* setCpu made the old game plan its CPU move: do it now. */
function cpuMoves() {
  const [planned] = world.waiting.filter(({ run }) => run.name === 'cpuAct');
  world.waiting = [];
  planned.run();
}

const breathe = () => new Promise(done => { setImmediate(done); });

/* Lets the old game show everything it wants to. */
async function settle() {
  const busy = () => world.waiting.some(({ run }) => run.name !== 'cpuAct');
  for (let quiet = 0; quiet < 2; quiet++) {
    await breathe();
    while (busy()) {
      world.waiting = world.waiting.filter(({ run }) => run.name !== 'cpuAct');
      fireTimer();
      await breathe();
      quiet = 0;
    }
  }
}

const tidy = ({ me, turn, status, prompt, board, ask, buttons, trade, lists, deed }) => plain({ me, turn, status, prompt: prompt || '', board, ask, buttons, trade, lists, deed });

function compare(game, engine, old, G, steps) {
  const wrong = difference(plain(game.was(old.snapshot('p0'), old)), plain(game.is(G)), 'state') || difference(bigs(world.events), bigs(steps), 'banner');
  if (wrong || !(typeof game.remote === 'function' ? game.remote(G) : game.remote)) return wrong;
  const people = G.players.map((_, seat) => seat).filter(seat => !G.players[seat].cpu);
  return people.map(seat => difference(tidy(old.view('p' + seat)), tidy(engine.remote(G, seat, false)), `remote ${seat}`)).find(Boolean) || '';
}

async function playBoth(game, engine, old, seed) {
  choose = seeded(seed + 9000);
  const count = game.players[seed % game.players.length];
  const rules = game.rules ? game.rules() : {};
  const cpus = game.cpus ? game.cpus(rules, count) : 0;
  const players = Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, cpu: i >= count - cpus }));
  const over = game.over || (state => state.over);
  let G = null;

  const both = async (was, is) => {
    const chance = dice(1e6);
    world.random = seeded(chance);
    world.events = [];
    was();
    await settle();
    world.random = seeded(chance);
    const tools = createTools(() => world.random(), { now: world.now });
    if (is(tools) === false) tools.steps.length = 0;
    return compare(game, engine, old, G, tools.steps);
  };

  const wrong = await both(() => old.start(structuredClone(players), { level: 2, rules }), tools => { G = engine.setup({ players: structuredClone(players), level: 2, rules, last: game.last }, tools); });
  if (wrong) return { at: 'start', wrong };
  for (let step = 1; step < (game.most || 2000); step++) {
    game.last = G;
    if (over(G)) return { step };
    const seat = engine.turnOf(G);
    if (G.players[seat].cpu) {
      const bad = await both(() => old.setCpu('p' + seat, true) || cpuMoves(), tools => engine.act(G, seat, engine.think(G, seat), tools));
      if (bad) return { at: step, wrong: bad };
      continue;
    }
    const action = game.action(G, seat, engine);
    const by = action.seat === undefined ? seat : 1 - seat;
    const bad = await both(() => old.act('p' + by, game.before ? game.before(action, old, by) : action), tools => {
      const draft = structuredClone(G);
      if (engine.act(draft, by, action, tools) !== true) return false;
      G = draft;
      return true;
    });
    if (bad) return { at: step, action, wrong: bad };
  }
  return { step: game.most };
}

let failed = 0;
const only = process.argv.slice(2);
pretendToBeABrowser();
Math.random = () => world.random();
const engines = {};
for (const id of only.length ? only : Object.keys(GAMES)) {
  ({ engine: engines[id] } = await import(`../../web/games/${id}/engine.js`));
  if (engines[id].load) await engines[id].load();
}
const olds = { true: oldWeb({ chess: true }), false: oldWeb() };
const modules = {};
for (const id of Object.keys(engines)) {
  modules[id] = await olds[id === 'chess'](`games/${id}/${id}.js`);
  if (id === 'wordtiles') await modules[id].preload();
}
takeOverTime();

for (const id of Object.keys(engines)) {
  const mine = { ...online };
  const ctx = { online: mine, active: () => true, home() {} };
  modules[id].mount({ getElementById: () => nothing, querySelector: () => nothing, querySelectorAll: () => [], elementFromPoint: () => null }, ctx);
  let steps = 0;
  let bad = null;
  for (let seed = 1; seed <= ROUNDS && !bad; seed++) {
    const end = await playBoth(GAMES[id], engines[id], mine.adapter, seed).catch(error => ({ wrong: error.stack.split('\n').slice(0, 6).join(' ') }));
    if (end.wrong) bad = { seed, ...end };
    steps += end.step || 0;
  }
  if (bad) failed += 1;
  console.log(`${bad ? 'FAIL' : 'PASS'} ${id}: ${ROUNDS} games, ${steps} moves, the same as before${bad ? '  ' + JSON.stringify(bad).slice(0, 900) : ''}`);
}
process.exit(failed ? 1 : 0);
