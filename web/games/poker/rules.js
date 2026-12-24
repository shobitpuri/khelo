import { compareScores } from '../shared/pots.js';

const NAMES = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };

const suitOf = id => id[0];
const valueOf = id => (Number(id.slice(1)) === 1 ? 14 : Number(id.slice(1)));

function straightTop(values) {
  const unique = [...new Set(values)];
  if (unique.length !== 5) return 0;
  if (unique[0] - unique[4] === 4) return unique[0];
  return unique.join() === '14,5,4,3,2' ? 5 : 0;
}

export function scoreFive(cards) {
  const values = cards.map(valueOf).sort((a, b) => b - a);
  const counts = {};
  for (const value of values) counts[value] = (counts[value] || 0) + 1;
  const groups = Object.keys(counts).map(Number).sort((a, b) => counts[b] - counts[a] || b - a);
  const shape = groups.map(value => counts[value]).join('');
  const flush = cards.every(id => suitOf(id) === suitOf(cards[0]));
  const straight = straightTop(values);
  if (flush && straight) return [9, straight];
  if (shape === '41') return [8, ...groups];
  if (shape === '32') return [7, ...groups];
  if (flush) return [6, ...values];
  if (straight) return [5, straight];
  if (shape === '311') return [4, ...groups];
  if (shape === '221') return [3, ...groups];
  if (shape === '2111') return [2, ...groups];
  return [1, ...values];
}

function choicesOfFive(cards) {
  const without = (...skipped) => cards.filter((id, i) => !skipped.includes(i));
  if (cards.length === 5) return [cards];
  if (cards.length === 6) return cards.map((id, i) => without(i));
  return cards.flatMap((id, a) => cards.slice(a + 1).map((other, k) => without(a, a + 1 + k)));
}

export function bestFive(cards) {
  let best = null;
  for (const five of choicesOfFive(cards)) {
    const score = scoreFive(five);
    if (!best || compareScores(score, best.score) > 0) best = { cards: five, score };
  }
  return best;
}

const nameOf = value => NAMES[value] || String(value);
const many = value => `${nameOf(value)}${value === 6 ? 'es' : 's'}`;
const capital = text => text[0].toUpperCase() + text.slice(1);

export function handName([type, first, second]) {
  if (type === 9) return first === 14 ? 'Royal flush' : 'Straight flush';
  if (type === 8) return `Four ${many(first)}`;
  if (type === 7) return `Full house, ${many(first)}`;
  if (type === 6) return `Flush, ${nameOf(first)} high`;
  if (type === 5) return `Straight to the ${nameOf(first)}`;
  if (type === 4) return `Three ${many(first)}`;
  if (type === 3) return `${capital(many(first))} and ${many(second)}`;
  if (type === 2) return `Pair of ${many(first)}`;
  return `${capital(nameOf(first))} high`;
}

export function fullPack() {
  return 'SHDC'.split('').flatMap(suit => Array.from({ length: 13 }, (_, i) => suit + (i + 1)));
}

/* How often these two cards win against that many rivals. */
export function equity(hole, board, rivals, tries = 120, random = Math.random) {
  const rest = fullPack().filter(id => !hole.includes(id) && !board.includes(id));
  let won = 0;
  for (let k = 0; k < tries; k++) {
    const drawn = rest.slice();
    const draw = () => drawn.splice(Math.floor(random() * drawn.length), 1)[0];
    const others = Array.from({ length: rivals }, () => [draw(), draw()]);
    const full = [...board];
    while (full.length < 5) full.push(draw());
    const mine = bestFive([...hole, ...full]).score;
    const results = others.map(cards => compareScores(mine, bestFive([...cards, ...full]).score));
    if (results.every(result => result > 0)) won += 1;
    else if (results.every(result => result >= 0)) won += 0.5;
  }
  return won / tries;
}
