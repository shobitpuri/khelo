const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = [8, 9, 10, 11, 12, 13, 1];
const QUOTAS = [5, 3, 2];

const suitOf = id => id[0];
const rankOf = id => Number(id.slice(1));

export const power = id => (rankOf(id) === 1 ? 14 : rankOf(id));

const byPower = (a, b) => power(a) - power(b);

export function fullPack() {
  return ['S7', 'H7', ...SUITS.flatMap(suit => RANKS.map(rank => suit + rank))];
}

export function playingOrder(dealer) {
  return [(dealer + 1) % 3, (dealer + 2) % 3, dealer];
}

export function quotaOf(seat, dealer) {
  return QUOTAS[playingOrder(dealer).indexOf(seat)];
}

export function legalCards(hand, led) {
  const follow = hand.filter(id => suitOf(id) === led);
  return follow.length ? follow : hand.slice();
}

function strength(id, led, trump) {
  if (suitOf(id) === trump) return 100 + power(id);
  return suitOf(id) === led ? power(id) : 0;
}

export function trickWinner(trick, trump) {
  const led = suitOf(trick[0].id);
  return trick.reduce((best, card) => (strength(card.id, led, trump) > strength(best.id, led, trump) ? card : best));
}

export function exchanges(order, extra) {
  const takers = order.flatMap(seat => Array(Math.max(0, extra[seat])).fill(seat));
  const givers = order.slice().reverse().flatMap(seat => Array(Math.max(0, -extra[seat])).fill(seat));
  return takers.map((to, i) => ({ to, from: givers[i] }));
}

const sameSuit = (hand, id) => hand.filter(card => suitOf(card) === suitOf(id)).length;

export function returnable(hand, taken) {
  return hand.filter(id => id !== taken && sameSuit(hand, id) > 2);
}

/* ---------- computer players ---------- */

export function chooseTrump(hand) {
  const worth = suit => hand.filter(id => suitOf(id) === suit).reduce((sum, id) => sum + 10 + power(id), 0);
  return SUITS.slice().sort((a, b) => worth(b) - worth(a))[0];
}

export function bestReturn(hand, taken, trump) {
  const cost = id => power(id) + (suitOf(id) === trump ? 20 : 0);
  return returnable(hand, taken).sort((a, b) => cost(a) - cost(b))[0];
}

function isTop(id, played, legal) {
  const gone = new Set([...played, ...legal]);
  return !fullPack().some(card => suitOf(card) === suitOf(id) && power(card) > power(id) && !gone.has(card));
}

function chooseLead(legal, trump, played, level) {
  const plain = legal.filter(id => suitOf(id) !== trump).sort(byPower);
  const sure = plain.filter(id => (level === 3 ? isTop(id, played, legal) : rankOf(id) === 1));
  if (sure.length) return sure.at(-1);
  const trumps = legal.filter(id => suitOf(id) === trump).sort(byPower);
  if (trumps.length && isTop(trumps.at(-1), played, legal)) return trumps.at(-1);
  return plain[0] || trumps[0];
}

export function chooseCard({ legal, trick, trump, played, level, random = Math.random }) {
  if (level === 1) return legal[Math.floor(random() * legal.length)];
  if (!trick.length) return chooseLead(legal, trump, played, level);
  const cost = id => power(id) + (suitOf(id) === trump ? 20 : 0);
  const cheapest = legal.slice().sort((a, b) => cost(a) - cost(b));
  const winning = cheapest.filter(id => trickWinner([...trick, { pi: -1, id }], trump).pi === -1);
  if (!winning.length) return cheapest[0];
  const last = trick.length === 2;
  const trumping = suitOf(winning[0]) === trump;
  if (last || trumping) return winning[0];
  const best = winning.at(-1);
  return level === 2 || isTop(best, played, legal) ? best : cheapest[0];
}
