/* A pawn, and the mask that gives the imposter away. The label, the table and the lesson share them. */

const PAWN = 'M0-34a13 13 0 0 1 8 23c2 12 6 20 13 28v9h-42v-9c7-8 11-16 13-28a13 13 0 0 1 8-23Z';
const MASK = 'M-15-27c6-3 10-1 15 1 5-2 9-4 15-1 1 9-3 14-8 14-4 0-6-2-7-5-1 3-3 5-7 5-5 0-9-5-8-14Z';

export const maskArt = `<path d="${MASK}" fill="var(--art-ink)"/><ellipse cx="-6.2" cy="-20.5" rx="2.9" ry="2.3" fill="var(--art-paper)"/><ellipse cx="6.2" cy="-20.5" rx="2.9" ry="2.3" fill="var(--art-paper)"/>`;

export const pawnArt = (colour, masked = false) => `<svg class="art impawn" viewBox="-25 -38 50 68" aria-hidden="true"><path d="${PAWN}" fill="${colour}" stroke="var(--art-ink)" stroke-width="3" stroke-linejoin="round"/>${masked ? `<g class="immask">${maskArt}</g>` : ''}</svg>`;
