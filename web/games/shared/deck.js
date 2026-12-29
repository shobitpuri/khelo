/* A pack of 52. No screen here: the server uses it too. */

export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_SYMBOL = { S: '\u2660\uFE0E', H: '\u2665\uFE0E', D: '\u2666\uFE0E', C: '\u2663\uFE0E' };
export const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };

const LETTERS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export const suitOf = id => id[0];
export const rankOf = id => Number(id.slice(1));
export const rankText = rank => LETTERS[rank] || String(rank);
export const cardName = id => rankText(rankOf(id)) + SUIT_SYMBOL[suitOf(id)];
export const blank = cards => cards.map(() => '');

const BLACK = ['S', 'C'];
const RED = ['H', 'D'];

/* The suits of a hand, red and black in turns, also when one is missing. */
export function suitsInTurns(hand) {
  const inHand = suit => hand.some(id => suitOf(id) === suit);
  const [black, red] = [BLACK.filter(inHand), RED.filter(inHand)];
  const [first, second] = red.length > black.length ? [red, black] : [black, red];
  return first.flatMap((suit, i) => [suit, second[i]]).filter(Boolean);
}

/* By suit, then by strength. */
export function sortBySuit(hand, power) {
  const order = suitsInTurns(hand);
  hand.sort((a, b) => order.indexOf(suitOf(a)) - order.indexOf(suitOf(b)) || power(a) - power(b));
}

/* By number, then red and black in turns. */
export function sortByRank(hand) {
  const order = ['S', 'H', 'C', 'D'];
  hand.sort((a, b) => rankOf(a) - rankOf(b) || order.indexOf(suitOf(a)) - order.indexOf(suitOf(b)));
}

export function fullDeck() {
  return SUITS.flatMap(suit => Array.from({ length: 13 }, (_, k) => suit + (k + 1)));
}

export function stdFace(id) {
  const red = suitOf(id) === 'H' || suitOf(id) === 'D';
  return { id, t: rankText(rankOf(id)), s: SUIT_SYMBOL[suitOf(id)], c: red ? '#d32f2f' : '#1b1b1b', bg: '#fffdf7' };
}

/* What people who only watch see on a remote. */
export const watching = (G, table) => ({ status: G.msg, board: { kind: 'cards', table }, buttons: [] });
