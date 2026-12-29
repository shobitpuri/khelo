/* A car seen from above, with a peg for everyone in it. It drives to the right. */

const SEATS = [[14, -8], [14, 8], [-4, -8], [-4, 8], [-4, 0], [-18, -8], [-18, 8], [-18, 0]];
const GROWN = 6;
const SMALL = 4.4;

function peg([x, y], size, fill) {
  return `<circle cx="${x}" cy="${y}" r="${size}" fill="${fill}" stroke="var(--piece-ink)" stroke-width="2"/>`;
}

export function carSvg({ color, married = false, kids = 0, pets = 0 }) {
  const family = [
    peg(SEATS[0], GROWN, 'var(--piece-paper)'),
    married ? peg(SEATS[1], GROWN, 'var(--gold)') : '',
    ...Array.from({ length: Math.min(kids, SEATS.length - 2) }, (_, k) => peg(SEATS[k + 2], SMALL, 'var(--piece-glow)'))
  ].join('');
  const tail = pets ? `<path d="M-36 0q-9-3-8-10" fill="none" stroke="var(--piece-ink)" stroke-width="4" stroke-linecap="round"/>` : '';
  const wheels = [[-20, -19], [18, -19], [-20, 19], [18, 19]].map(([x, y]) => `<rect x="${x - 7}" y="${y - 3}" width="14" height="6" rx="2" fill="var(--piece-ink)"/>`).join('');
  return `<svg viewBox="-46 -26 92 52" aria-hidden="true">${tail}${wheels}
    <rect x="-36" y="-18" width="72" height="36" rx="11" fill="${color}" stroke="var(--piece-ink)" stroke-width="3.5"/>
    <path d="M24-13q7 13 0 26" fill="none" stroke="var(--piece-paper)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="34" cy="-11" r="3" fill="var(--piece-glow)"/><circle cx="34" cy="11" r="3" fill="var(--piece-glow)"/>${family}</svg>`;
}
