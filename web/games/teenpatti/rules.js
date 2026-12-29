import { compareScores } from '../shared/pots.js';

const NAMES = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
export const TRIO = 6;
export const PURE_RUN = 5;
export const RUN = 4;
const COLOUR = 3;
const PAIR = 2;
const HIGH = 1;
const ACE_TWO_THREE = 15;

const suitOf = id => id[0];
const valueOf = id => (Number(id.slice(1)) === 1 ? 14 : Number(id.slice(1)));

function runTop([high, middle, low]) {
  if (high === 14 && middle === 3 && low === 2) return ACE_TWO_THREE;
  return high === middle + 1 && middle === low + 1 ? high : 0;
}

export function scoreHand(cards) {
  const values = cards.map(valueOf).sort((a, b) => b - a);
  const [high, middle, low] = values;
  const oneSuit = cards.every(id => suitOf(id) === suitOf(cards[0]));
  const run = runTop(values);
  if (high === low) return [TRIO, high];
  if (run) return [oneSuit ? PURE_RUN : RUN, run];
  if (oneSuit) return [COLOUR, ...values];
  if (high === middle) return [PAIR, high, low];
  if (middle === low) return [PAIR, middle, high];
  return [HIGH, ...values];
}

const nameOf = value => NAMES[value] || String(value);

export function handName([type, top]) {
  if (type === TRIO) return `Three ${nameOf(top)}${top === 6 ? 'es' : 's'}`;
  if (type === PURE_RUN) return 'Pure run';
  if (type === RUN) return 'Run';
  if (type === COLOUR) return 'Colour';
  if (type === PAIR) return `Pair of ${nameOf(top)}${top === 6 ? 'es' : 's'}`;
  return `${nameOf(top)[0].toUpperCase()}${nameOf(top).slice(1)} high`;
}

/* What a bet costs, and the stake it leaves behind. */
export function betsFor(stake, seen) {
  const least = seen ? stake * 2 : stake;
  return { least, most: least * 2 };
}

export const stakeAfter = (amount, seen) => (seen ? amount / 2 : amount);

export function strength(cards, rivals, random = Math.random) {
  const mine = scoreHand(cards);
  const rest = 'SHDC'.split('').flatMap(suit => Array.from({ length: 13 }, (_, i) => suit + (i + 1))).filter(id => !cards.includes(id));
  let beaten = 0;
  for (let k = 0; k < 240; k++) {
    const other = new Set();
    while (other.size < 3) other.add(rest[Math.floor(random() * rest.length)]);
    if (compareScores(mine, scoreHand([...other])) >= 0) beaten += 1;
  }
  return (beaten / 240) ** rivals;
}
