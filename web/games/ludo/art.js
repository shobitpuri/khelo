import { INK, PAPER } from '../shared/players.js';
import { COLORS, HOME_COLUMN, META, STARS, START, TRACK, YARD, YARD_ORIGIN } from './board.js';

function star(cx, cy, radius, fill) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const r = i % 2 ? radius * 0.45 : radius;
    points.push((cx + r * Math.cos(angle)).toFixed(3) + ',' + (cy + r * Math.sin(angle)).toFixed(3));
  }
  return `<polygon points="${points.join(' ')}" fill="${fill}" stroke="${INK}" stroke-width=".05" stroke-linejoin="round"/>`;
}

function square(r, c, fill) {
  return `<rect x="${c}" y="${r}" width="1" height="1" fill="${fill}" stroke="${INK}" stroke-width=".045"/>`;
}

/* What lies on the board, 15 by 15. */
export function boardArt() {
  const parts = ['<rect width="15" height="15" fill="var(--paper)"/>'];
  for (const color of COLORS) {
    const [y, x] = YARD_ORIGIN[color];
    const m = META[color];
    const wells = YARD[color].map(([r, c]) => `<circle cx="${c + 0.5}" cy="${r + 0.5}" r=".54" fill="${m.soft}" stroke="${INK}" stroke-width=".07"/>`).join('');
    parts.push(`<g class="yard" id="yard-${color}" stroke="${INK}" stroke-width=".08"><rect x="${x}" y="${y}" width="6" height="6" fill="${m.c}"/><rect x="${x + 0.8}" y="${y + 0.8}" width="4.4" height="4.4" rx=".3" fill="${PAPER}"/>${wells}</g>`);
  }
  TRACK.forEach(([r, c], index) => {
    const owner = COLORS.find(color => START[color] === index);
    parts.push(square(r, c, owner ? META[owner].c : PAPER));
    if (owner) parts.push(star(c + 0.5, r + 0.5, 0.32, PAPER));
    if (STARS.includes(index)) parts.push(star(c + 0.5, r + 0.5, 0.36, 'var(--gold)'));
  });
  for (const color of COLORS) {
    HOME_COLUMN[color].forEach(([r, c]) => parts.push(square(r, c, META[color].c)));
  }
  parts.push(`<polygon points="6,6 7.5,7.5 6,9" fill="${META.red.c}"/>`);
  parts.push(`<polygon points="6,6 9,6 7.5,7.5" fill="${META.green.c}"/>`);
  parts.push(`<polygon points="9,6 9,9 7.5,7.5" fill="${META.yellow.c}"/>`);
  parts.push(`<polygon points="6,9 9,9 7.5,7.5" fill="${META.blue.c}"/>`);
  parts.push('<path d="M6 6L9 9M9 6L6 9M6 6h3v3h-3Z" fill="none" stroke="var(--ink)" stroke-width=".07"/>');
  return parts.join('');
}
