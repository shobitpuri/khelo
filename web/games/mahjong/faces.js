import { labelArt } from '../../app/labels.js';

/* The 36 pictures: circles, matches, numbers, and drawings from the other games. */

const PLACES = {
  1: [[50, 50]],
  2: [[50, 28], [50, 72]],
  3: [[26, 24], [50, 50], [74, 76]],
  4: [[30, 28], [70, 28], [30, 72], [70, 72]],
  5: [[28, 24], [72, 24], [50, 50], [28, 76], [72, 76]],
  6: [[30, 22], [70, 22], [30, 50], [70, 50], [30, 78], [70, 78]],
  7: [[22, 20], [50, 28], [78, 36], [32, 60], [68, 60], [32, 84], [68, 84]],
  8: [[30, 15], [70, 15], [30, 38], [70, 38], [30, 62], [70, 62], [30, 85], [70, 85]],
  9: [[22, 22], [50, 22], [78, 22], [22, 50], [50, 50], [78, 50], [22, 78], [50, 78], [78, 78]]
};
const COLOURS = ['var(--art-red)', 'var(--art-teal)', 'var(--art-navy)'];
const DRAWINGS = ['ludo', 'snakes', 'business', 'chess', 'donkey', 'bluff', 'rmcs', 'atlas', 'seep'];
const NAMES = ['pawn', 'snake', 'house', 'knight', 'donkey', 'mask', 'crown', 'globe', 'broom'];

const svg = inner => `<svg class="art" viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;

function circles(n) {
  const r = n === 1 ? 30 : n < 4 ? 17 : n < 7 ? 14 : 11;
  return svg(PLACES[n].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${COLOURS[k % 3]}" stroke="var(--ink)" stroke-width="4"/><circle cx="${x}" cy="${y}" r="${r * 0.32}" fill="var(--paper)"/>`).join(''));
}

function matches(n) {
  const long = n === 1 ? 62 : n < 4 ? 34 : n < 7 ? 28 : 20;
  return svg(PLACES[n].map(([x, y]) => `<path d="M${x} ${y - long / 2}v${long}" stroke="var(--ink)" stroke-width="14" stroke-linecap="round"/><path d="M${x} ${y - long / 2}v${long}" stroke="#e9b872" stroke-width="7" stroke-linecap="round"/><circle cx="${x}" cy="${y - long / 2}" r="7.5" fill="var(--art-red)" stroke="var(--ink)" stroke-width="3"/>`).join(''));
}

function numbers(n) {
  return svg(`<text x="50" y="66" text-anchor="middle" font-size="76" font-weight="800" font-family="var(--card-text)" fill="var(--art-rani)">${n}</text><path d="M24 86h52" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"/>`);
}

export function faceHtml(face) {
  const n = face % 9 + 1;
  if (face < 9) return circles(n);
  if (face < 18) return matches(n);
  if (face < 27) return numbers(n);
  return labelArt(DRAWINGS[n - 1]);
}

export function faceName(face) {
  const n = face % 9 + 1;
  if (face < 9) return `${n} circles`;
  if (face < 18) return `${n} matches`;
  return face < 27 ? `Number ${n}` : NAMES[n - 1];
}
