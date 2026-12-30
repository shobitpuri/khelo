/*
 * The rules, words and remotes of 3.3.1 against the new engines: the same random game on both, step by step.
 * node tests/engine/same_as_before.mjs [game ...]
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createTools } from '../../web/engine/tools.js';
import { placesStartingWith } from '../../web/games/shared/places.js';
import { inNumbers } from './old_colours.mjs';

const OLD = '84e4512';
const ROUNDS = Number(process.env.ROUNDS) || 40;
const MOST_STEPS = 1500;
const PLAYERS = { bluff: [2, 4, 6], donkey: [3, 4, 6], teendopaanch: [3], seep: [2, 4], teenpatti: [2, 4, 6], poker: [2, 4, 6], tictactoe: [2], dots: [2, 3, 4], hangman: [2, 3, 8], atlas: [2, 3, 8], rmcs: [4], npat: [2, 3, 8] };
/* Tambola is not here: it has more prizes since 5.5.0. Donkey is called Bhabhi. */
/* What changed its shape on purpose. */
const RENAMED = ['timer', 'window', 'deadline', 'nextCall', 'cpuStops', 'moment', 'note', 'started', 'lastBet', 'suspects'];
const SLOW = ['tictactoe', 'dots'];
const JUNK = [{ a: 'nonsense' }, { a: 'play' }, { a: 'play', i: 99 }, { a: 'play', id: 'S1' }, { a: 'play', cards: 'x', rank: 3 }, { a: 'play', cards: ['S1'], rank: 'x' }, { a: 'raise', total: 1e9 }, { a: 'raise', total: '5' }, { a: 'move', card: 'S1', index: 99 }, { a: 'claim', prize: 'full' }, { a: 'mark', n: 5 }, { a: 'line', d: '__proto__', i: 0 }, { a: 'accuse', target: 0 }, { a: 'solve', text: 'wrong' }, { a: 'say', text: 'nowhere' }, { a: 'trump', suit: 'X' }, { a: 'take', k: -1 }, { a: 'challenge', target: 0, cat: 'name' }];
const TYPED = { hangman: () => ({ a: 'guess', letter: 'abcdefghijklmnopqrstuvwxyz'[dice(26)] }), npat: G => ({ a: 'answer', cat: ['name', 'place', 'animal', 'thing', 'food'][dice(5)], value: G.letter + ['pple', 'nt', '', 'ba'][dice(4)] }) };

const root = path.resolve(fileURLToPath(import.meta.url), '../../..');
const old = mkdtempSync(path.join(os.tmpdir(), 'khelo-old-'));
process.on('exit', () => rmSync(old, { recursive: true, force: true }));
execFileSync('tar', ['-xf', '-', '-C', '.'], { cwd: old, input: execFileSync('git', ['archive', OLD, 'web'], { cwd: root, maxBuffer: 1e9 }) });
copyFileSync(path.join(root, 'tests/engine/old_kit.mjs'), path.join(old, 'web/games/kit/kit.js'));
copyFileSync(path.join(root, 'package.json'), path.join(old, 'package.json'));

/* Hands are sorted red and black in turns since 4.8.2, and stay sorted while a card is taken. The old games get that too, so the rest can be compared. */
const DECK = pathToFileURL(path.join(root, 'web/games/shared/deck.js')).href;
const SORTED = { donkey: 'sortBySuit(hand, power)', teendopaanch: 'sortBySuit(hand, power)', bluff: 'sortByRank(hand)', seep: 'sortByRank(hand)' };
for (const [id, sort] of Object.entries(SORTED)) {
  const file = path.join(old, `web/games/${id}/${id}.js`);
  const source = readFileSync(file, 'utf8')
    .replace(/(function sortHand\(hand\) \{\n).*\n/, `$1    ${sort};\n`)
    .replace(/G\.hands\[pi\] = G\.hands\[pi\]\.filter\(card => card !== id\);/g, '$& sortHand(G.hands[pi]);')
    .replace('shuffle(G.hands[debt.from])', 'shuffle([...G.hands[debt.from]])')
    .replace('G.hands[from] = G.hands[from].filter(id => id !== G.taken);', '$& sortHand(G.hands[from]);')
    .replace(/ (\\uD83E\\uDECF|\u{1FACF})/gu, '')
    .replaceAll('Donkey', 'Bhabhi')
    .replaceAll('DONKEY', 'BHABHI');
  writeFileSync(file, `import { sortByRank, sortBySuit } from '${DECK}';\n${source}`);
}

globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.HTMLElement = class {};
globalThis.customElements = { define() {}, get() {} };
globalThis.document = { createElement: () => ({ style: {}, classList: { add() {} } }), addEventListener() {} };
globalThis.addEventListener = () => {};
globalThis.window = globalThis;

const { world } = await import(pathToFileURL(path.join(old, 'web/games/kit/kit.js')).href);
const realTimeout = globalThis.setTimeout;
let lastTimer = 0;

function seeded(seed) {
  let value = (seed * 7919 + 17) % 2147483647;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
}

let choose = seeded(1);
const dice = n => Math.floor(choose() * n);
const pick = list => list[dice(list.length)];

/* ---------- comparing ---------- */

const plain = value => JSON.parse(inNumbers(JSON.stringify(value)));

function difference(before, after, where = '') {
  if (isDeepStrictEqual(before, after) || (!before && !after)) return '';
  const box = value => value && typeof value === 'object';
  if (!box(before) || !box(after)) return `${where}: ${JSON.stringify(before)} was, ${JSON.stringify(after)} is`;
  const key = [...new Set([...Object.keys(before), ...Object.keys(after)])].find(name => difference(before[name], after[name]));
  if (key === undefined) return '';
  return difference(before[key], after[key], `${where}.${key}`);
}

const shared = (one, other, restaged) => Object.fromEntries(Object.keys(one).filter(key => key in other && !RENAMED.includes(key) && !(restaged && key === 'moment')).map(key => [key, one[key]]));

function tidy(view) {
  const { me, turn, status, prompt, ask, board, buttons, list, lists, columns } = view;
  const { public: open, timer, note, multi, multiCols, ...rest } = board || {};
  return plain({ me, turn, status, prompt: prompt || '', ask, board: board && { ...rest, multi: multi || [], multiCols }, buttons, list, lists, columns });
}

const momentOf = G => (G.moment ? { ...G.moment } : null);

/* These got more banners and stamps later. Their rules are still compared. */
const RESTAGED = ['teendopaanch', 'teenpatti', 'poker'];

function compare(engine, before, G, bigs, id) {
  const restaged = RESTAGED.includes(id);
  const state = difference(plain(shared(before, G, restaged)), plain(shared(G, before, restaged)), 'state') || (restaged ? '' : difference(plain(momentOf(before)), plain(momentOf(G)), 'moment'));
  if (state) return state;
  const seen = world.events.filter(event => event.big).map(({ big, mood, text, color, ids, win }) => plain({ big, mood, text, color, ids, win }));
  const events = difference(seen, bigs.map(({ big, mood, text, color, ids, win }) => plain({ big, mood, text, color, ids, win })), 'banner');
  if (events && !restaged) return events;
  for (let seat = 0; seat < G.players.length; seat++) {
    if (G.players[seat].cpu) continue;
    const wrong = difference(tidy(world.spec.phoneView(seat)), tidy(engine.remote(engine.view(G, seat), seat, false)), `remote ${seat}`);
    if (wrong) return wrong;
  }
  return '';
}

/* ---------- the same step on both ---------- */

function fireTimer() {
  const next = world.waiting.sort((a, b) => a.at - b.at || a.id - b.id).shift();
  world.now = Math.max(world.now, next.at);
  next.run();
}

function oldAuto(due) {
  if (world.waiting.length) fireTimer();
  else world.spec.cpuPlay(world.game, world.spec.cpuTurn(world.game));
}

const buttonsIn = view => JSON.stringify(view).match(/"act":\{[^{}]*\}/g) || [];

function randomAction(id, G) {
  const people = G.players.map((_, pi) => pi).filter(pi => !G.players[pi].cpu);
  if (!people.length) return null;
  const seat = people[dice(people.length)];
  const view = world.spec.phoneView(seat);
  const offers = buttonsIn(view).map(text => JSON.parse(text.slice(6)));
  if (dice(20) === 0) return { seat, action: JUNK[dice(JUNK.length)] };
  if (TYPED[id] && dice(3)) return { seat, action: TYPED[id](G) };
  if (view.board && view.board.kind === 'text' && view.turn && dice(4)) return { seat, action: { a: 'say', text: pick([...placesStartingWith(G.letter), 'nowhere', 'Agra']) } };
  if (!offers.length) return null;
  const action = offers[dice(offers.length)];
  if (view.board && view.board.multi && action.a === 'play') action.cards = G.hands[seat].filter(() => dice(3) === 0).slice(0, 4);
  return { seat, action };
}

function playBoth(id, engine, seed) {
  choose = seeded(seed + 9000);
  const counts = PLAYERS[id];
  const count = counts[seed % counts.length];
  const level = 1 + seed % 3;
  /* Playing on for the next places is new in 5.6.0. */
  const rules = Object.fromEntries((engine.options || []).map(({ key, choices }) => [key, key === 'playOn' ? 0 : choices[dice(choices.length)][1]]));
  const cpus = dice(count + 1);
  const players = Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, cpu: i >= count - cpus, color: undefined }));
  let G = null;
  Object.assign(world, { now: 1e12, waiting: [], events: [] });

  const both = (was, is) => {
    const chance = `${seed}`.length + dice(1e6);
    world.random = seeded(chance);
    Math.random = () => world.random();
    world.events = [];
    const started = world.now;
    was();
    world.random = seeded(chance);
    const tools = createTools(() => world.random(), { now: started });
    is(tools);
    const planned = engine.next(G);
    if (planned && planned.kind === 'plan') engine.advance(G, planned, tools);
    return compare(engine, world.game, G, tools.steps.filter(step => step.big), id);
  };

  const start = () => ({ players: structuredClone(players), level, rules });
  const wrong = both(() => {
    world.game = { started: 7, ...start(), turn: 0, over: false, msg: '' };
    world.spec.setupGame(world.game);
  }, tools => { G = { ...engine.setup(start(), tools), started: 7 }; });
  if (wrong) return { at: 'start', wrong };

  for (let step = 1; step < MOST_STEPS; step++) {
    if (G.over !== world.game.over) return { at: step, wrong: 'only one of them is over' };
    if (G.over) return { step };
    const due = engine.next(G);
    const person = !due || dice(2) ? randomAction(id, G) : null;
    if (!person && !due) continue;
    const before = plain(G);
    if (!person && due.at) world.now = Math.max(world.now, due.at);
    const bad = person
      ? both(() => world.spec.phoneAct(person.seat, structuredClone(person.action)), tools => {
        const draft = structuredClone(G);
        if (engine.act(draft, person.seat, person.action, tools) === true) G = draft;
        else tools.steps.length = 0;
      })
      : both(() => (due.kind === 'cpu' ? world.spec.cpuPlay(world.game, world.spec.cpuTurn(world.game)) : oldAuto(due)), tools => {
        if (due.kind !== 'cpu') engine.advance(G, due, tools);
        else if (engine.act(G, due.seat, engine.think(G, due.seat), tools) !== true) throw new Error('a CPU move was refused');
      });
    if (bad) return { at: step, doing: person || due, wrong: bad, msg: before.msg };
  }
  return { step: MOST_STEPS };
}

/* ---------- every game ---------- */

let failed = 0;
const only = process.argv.slice(2);
const online = { active: false, changed() {}, move() {}, hold() {}, event: event => world.events.push(event) };

for (const id of only.length ? only : Object.keys(PLAYERS)) {
  const { mount } = await import(pathToFileURL(path.join(old, `web/games/${id}/${id}.js`)).href);
  const { engine } = await import(`../../web/games/${id}/engine.js`);
  mount({ getElementById: () => ({}) }, { online, active: () => true });
  globalThis.setTimeout = (run, ms) => {
    lastTimer += 1;
    world.waiting.push({ id: lastTimer, at: world.now + ms, run });
    return lastTimer;
  };
  globalThis.clearTimeout = timer => { world.waiting = world.waiting.filter(entry => entry.id !== timer); };
  const realNow = Date.now;
  Date.now = () => world.now;
  let steps = 0;
  let bad = null;
  const rounds = SLOW.includes(id) ? Math.ceil(ROUNDS / 5) : ROUNDS;
  for (let seed = 1; seed <= rounds && !bad; seed++) {
    let end;
    try {
      end = playBoth(id, engine, seed);
    } catch (error) {
      end = { wrong: error.stack.split('\n').slice(0, 5).join(' ') };
    }
    if (end.wrong) bad = { seed, ...end };
    steps += end.step || 0;
  }
  Date.now = realNow;
  globalThis.setTimeout = realTimeout;
  if (bad) failed += 1;
  console.log(`${bad ? 'FAIL' : 'PASS'} ${id}: ${rounds} games, ${steps} steps, the same as before${bad ? '  ' + JSON.stringify(bad).slice(0, 900) : ''}`);
}
process.exit(failed ? 1 : 0);
