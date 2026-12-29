import { createContest } from '../shared/contest.js';
import { fullDeck, rankOf, suitOf } from '../shared/deck.js';

/*
 * Klondike without a screen. A card is known by its place in the shuffled pack, so a card that lies
 * face down can be moved and shown without telling anyone what it is.
 */

const SUIT = 13;
const HOME = 10;
const TURNED = 5;
const MOST_UNDOS = 30;
const PILES = 7;

const last = list => list[list.length - 1];
const isRed = id => suitOf(id) === 'H' || suitOf(id) === 'D';
const cardsHome = board => board.homes.reduce((sum, home) => sum + home.length, 0);
const drawCount = rules => rules.draw || 1;

function deal(rules, tools) {
  const slots = Array.from({ length: 52 }, (_, k) => k);
  const piles = Array.from({ length: PILES }, (_, k) => {
    const cards = slots.splice(0, k + 1);
    return { down: cards.slice(0, k), up: cards.slice(k) };
  });
  return { faces: tools.shuffle(fullDeck()), draw: drawCount(rules), stock: slots, waste: [], homes: [[], [], [], []], piles, turned: 0, past: [] };
}

const layOf = ({ stock, waste, homes, piles, turned }) => JSON.stringify([stock, waste, homes, piles.map(({ down, up }) => [down, up]), turned]);

function remember(board) {
  board.past = [...board.past, layOf(board)].slice(-MOST_UNDOS);
}

function undo(board, tools) {
  if (!board.past.length) return false;
  const [stock, waste, homes, piles, turned] = JSON.parse(board.past.pop());
  Object.assign(board, { stock, waste, homes, turned, piles: piles.map(([down, up]) => ({ down, up })) });
  tools.step({ sound: 'card' });
  return true;
}

/* ---------- moving cards ---------- */

function draw(board, tools) {
  if (!board.stock.length && !board.waste.length) return false;
  remember(board);
  if (!board.stock.length) {
    board.stock = board.waste.reverse();
    board.waste = [];
  } else {
    const cards = board.stock.splice(-board.draw).reverse();
    cards.forEach(slot => tools.known(board.faces[slot]));
    board.waste.push(...cards);
  }
  tools.step({ sound: 'card' });
  return true;
}

export function fitsPile(board, slot, pile) {
  const id = board.faces[slot];
  if (!pile.up.length) return !pile.down.length && rankOf(id) === 13;
  const top = board.faces[last(pile.up)];
  return isRed(top) !== isRed(id) && rankOf(top) === rankOf(id) + 1;
}

export function homeFor(board, slot) {
  const id = board.faces[slot];
  return board.homes.findIndex(home => (home.length ? suitOf(board.faces[home[0]]) === suitOf(id) && home.length === rankOf(id) - 1 : rankOf(id) === 1));
}

function sourceOf(board, from) {
  if (from === 'waste') return board.waste.length ? { cards: board.waste, most: 1 } : null;
  const [, kind, number] = /^(pile|home)([0-6])$/.exec(from) || [];
  if (kind === 'home') return board.homes[number] && board.homes[number].length ? { cards: board.homes[number], most: 1 } : null;
  const pile = kind && board.piles[number];
  return pile && pile.up.length ? { cards: pile.up, most: pile.up.length, pile } : null;
}

function targetFor(board, slot, count, to) {
  if (to === 'home') return count === 1 && homeFor(board, slot) >= 0 ? board.homes[homeFor(board, slot)] : null;
  const [, number] = /^pile([0-6])$/.exec(to) || [];
  return number && fitsPile(board, slot, board.piles[number]) ? board.piles[number].up : null;
}

function turnOver(board, pile, tools) {
  if (!pile || pile.up.length || !pile.down.length) return;
  const slot = pile.down.pop();
  tools.known(board.faces[slot]);
  pile.up.push(slot);
  board.turned += 1;
}

function move(board, { from, to, count = 1 }, tools) {
  const source = sourceOf(board, String(from));
  if (!source || !Number.isInteger(count) || count < 1 || count > source.most || from === to) return false;
  const slot = source.cards[source.cards.length - count];
  const target = targetFor(board, slot, count, String(to));
  if (!target || target === source.cards) return false;
  remember(board);
  target.push(...source.cards.splice(-count));
  turnOver(board, source.pile, tools);
  tools.step({ sound: to === 'home' ? 'good' : 'card' });
  if (target.length === SUIT && String(to).startsWith('home')) tools.step({ big: 'SUIT HOME!', mood: 'good', text: 'From ace to king', color: 'var(--p-green)', ids: [] });
  return true;
}

/* ---------- the last cards go home by themselves ---------- */

export const canFinish = board => cardsHome(board) < 52 && board.piles.every(pile => !pile.down.length);

function finishUp(board, tools) {
  if (!canFinish(board)) return false;
  board.stock.forEach(slot => tools.known(board.faces[slot]));
  const left = [...board.stock, ...board.waste, ...board.piles.flatMap(pile => pile.up)].sort((a, b) => rankOf(board.faces[a]) - rankOf(board.faces[b]));
  board.stock = [];
  board.waste = [];
  board.piles.forEach(pile => { pile.up = []; });
  left.forEach(slot => board.homes[homeFor(board, slot)].push(slot));
  board.past = [];
  tools.step({ sound: 'good' });
  return true;
}

function hide(board) {
  const hidden = new Set([...board.stock, ...board.piles.flatMap(pile => pile.down)]);
  return { ...board, faces: board.faces.map((id, slot) => (hidden.has(slot) ? '' : id)) };
}

export const engine = createContest({
  start: 'Build down in turns of red and black.',
  options: [{ key: 'draw', label: 'Draw', sub: 'Cards from the pack at a time', choices: [['1 card', 1], ['3 cards', 3]], value: 1 }],
  seconds: () => 8 * 60,
  deal,

  act(board, action, tools) {
    if (action.a === 'draw') return draw(board, tools);
    if (action.a === 'move') return move(board, action, tools);
    if (action.a === 'undo') return undo(board, tools);
    return action.a === 'finish' && finishUp(board, tools);
  },

  done: board => cardsHome(board) === 52,
  points: board => cardsHome(board) * HOME + board.turned * TURNED,
  progress: board => ({ text: `${cardsHome(board)} of 52 home`, part: cardsHome(board) / 52 }),
  hide,
  prompt: board => (canFinish(board) ? 'Every card is open. Send them home!' : 'Tap a card to move it, or drag it'),
  buttons: board => [...(canFinish(board) ? [{ label: 'Send home', act: { a: 'finish' } }] : []), { label: 'Undo', alt: true, off: !board.past.length, act: { a: 'undo' } }],
  ending: (board, cleared, time) => (cleared ? `Every card is home in ${time}.` : `${cardsHome(board)} cards made it home.`),
  best: G => ({ key: `${drawCount(G.rules)}`, value: G.totals[0], text: `${G.totals[0]} points` })
});
