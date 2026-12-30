import { MAX_MISSES } from './rules.js';

/* The first of them were there before. */
export function drawing(misses, before = 0) {
  const parts = [
    '<circle cx="70" cy="44" r="12"/>',
    '<path d="M70 56v34"/>',
    '<path d="M70 64l-16 14"/>',
    '<path d="M70 64l16 14"/>',
    '<path d="M70 90l-14 22"/>',
    '<path d="M70 90l14 22"/>',
    '<path class="face" d="M65 41h.1M75 41h.1M65 50q5-4 10 0"/>'
  ];
  const drawn = parts.slice(0, misses).map((part, k) => (k >= before ? `<g class="new">${part}</g>` : part));
  return `<svg class="hang" viewBox="0 0 120 130" aria-label="${misses} of ${MAX_MISSES} wrong guesses"><path class="gallows" d="M14 124h60M30 124V8h40v24"/><g class="man">${drawn.join('')}</g></svg>`;
}
