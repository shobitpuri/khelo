import { CATEGORIES, LETTER_ORDER } from './words.js';

export const MAX_MISSES = 7;

export const lettersIn = word => [...new Set(word.replace(/[^A-Z]/g, ''))];

export function pattern(word, guessed) {
  return [...word].map(ch => (ch === ' ' || guessed[ch.toLowerCase()] === 'hit' ? ch : '_')).join('');
}

export const isSolved = (word, guessed) => lettersIn(word).every(ch => guessed[ch.toLowerCase()] === 'hit');

export const sameAnswer = (a, b) => a.toUpperCase().replace(/[^A-Z]/g, '') === b.replace(/[^A-Z]/g, '');

export function candidates(category, shown, guessed) {
  const misses = Object.keys(guessed).filter(l => guessed[l] === 'miss').map(l => l.toUpperCase());
  return CATEGORIES[category].filter(word => {
    if (word.length !== shown.length) return false;
    return [...word].every((ch, i) => {
      if (shown[i] === '_') return ch !== ' ' && guessed[ch.toLowerCase()] !== 'hit' && !misses.includes(ch);
      return shown[i] === ch;
    });
  });
}

export function bestLetter(words, guessed) {
  const counts = {};
  for (const word of words) {
    for (const ch of lettersIn(word)) {
      if (!guessed[ch.toLowerCase()]) counts[ch] = (counts[ch] || 0) + 1;
    }
  }
  const ranked = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || LETTER_ORDER.indexOf(a) - LETTER_ORDER.indexOf(b));
  return ranked[0] ? ranked[0].toLowerCase() : null;
}

export function frequentLetter(guessed, skip) {
  const open = [...LETTER_ORDER].filter(ch => !guessed[ch.toLowerCase()]);
  return open[Math.min(skip, open.length - 1)].toLowerCase();
}
