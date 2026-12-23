import { loadDictionary } from './dictionary.js';
/* ---------- word list ---------- */

export let WORDS = null;
export let SORTED = null;

export async function loadWords() {
  ({ words: WORDS, sorted: SORTED } = await loadDictionary());
}

export function isPrefix(prefix) {
  let lo = 0;
  let hi = SORTED.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (SORTED[mid] < prefix) lo = mid + 1;
    else hi = mid;
  }
  return lo < SORTED.length && SORTED[lo].startsWith(prefix);
}
