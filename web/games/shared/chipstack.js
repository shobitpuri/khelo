import { chips } from './pots.js';

const TIERS = [[500, 'var(--ink)'], [200, 'var(--rani)'], [100, 'var(--leaf)'], [40, 'var(--red)'], [20, 'var(--navy)'], [0, 'var(--teal)']];
const PER_STACK = 4;

const colourOf = amount => TIERS.find(([least]) => amount >= least)[1];

/* Each bet lands on the pile, flying in from whoever made it. */
export function potHtml(total, pile) {
  const discs = pile.map((bet, i) => {
    const place = `--x:${i % PER_STACK};--y:${Math.floor(i / PER_STACK)}`;
    return `<i data-id="${bet.id}" style="${place};--c:${colourOf(bet.amount)}"></i>`;
  }).join('');
  return `<div class="pot"><span class="potchips" aria-hidden="true">${discs}</span><b>${chips(total)}</b></div>`;
}
