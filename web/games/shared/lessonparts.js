import { PIECE_VIEW, pieceArt } from './chesspieces.js';
import { pawnHtml } from './players.js';
import { cardHtml } from './cards.js';
import { stdFace } from './deck.js';
import { esc } from './util.js';

/* Pieces that several lessons put on their stage. */

export const RED = 'var(--p-red)';
export const GREEN = 'var(--p-green)';
export const YELLOW = 'var(--p-yellow)';
export const BLUE = 'var(--p-blue)';

export function token(s, name, colour, x, y, w = 7, label = '') {
  s.add(name, pawnHtml, x, y, { w, cls: 'token over', label }).style.setProperty('--c', colour);
}

export function person(s, name, text, colour, x, y) {
  s.add(name, `<span><i></i><b>${esc(text)}</b></span>`, x, y, { cls: 'who' }).style.setProperty('--c', colour);
}

/* Cards in a row, each named after itself. */
export function hand(s, ids, { x = 50, y = 48, w = 15, gap = w * 1.18 } = {}) {
  ids.forEach((id, k) => s.card(id, id, x + (k - (ids.length - 1) / 2) * gap, y, { w }));
}

/* Several cards as one thing to tap. */
export function fan(s, name, ids, x, y, { w = 11, label = '' } = {}) {
  s.add(name, `<span class="l-fan">${ids.map(id => cardHtml(id ? stdFace(id) : null)).join('')}</span>`, x, y, { label }).style.setProperty('--cw', `${w}cqw`);
}

export function disc(s, name, colour, [x, y], w, label = '', cls = '') {
  s.add(name, '<span></span>', x, y, { w, h: w, cls: `disc ${cls}`, label }).style.setProperty('--c', colour);
}

export function button(s, name, text, x, y, w = 0) {
  s.add(name, `<span>${esc(text)}</span>`, x, y, { w, cls: 'btnlp' });
}

export function letter(s, name, text, x, y, { w = 9, points = '', cls = '' } = {}) {
  s.add(name, `<span>${esc(text)}${points === '' ? '' : `<sub>${points}</sub>`}</span>`, x, y, { w, cls: `letter ${cls}`, label: text });
}

/* A board of squares. Gives back where the middle of a square is. */
export function squares(s, name, { cols, rows, x = 50, y = 31, size, cell = () => '' }) {
  const cells = Array.from({ length: cols * rows }, (_, i) => cell(i % cols, Math.floor(i / cols), i)).map(html => html || '<span></span>').join('');
  const grid = `grid-template:repeat(${rows},minmax(0,1fr))/repeat(${cols},minmax(0,1fr));height:100%`;
  s.add(name, `<div class="lgrid" style="${grid}">${cells}</div>`, x, y, { w: cols * size + 1.6, h: rows * size + 1.6, cls: 'under' });
  return (col, row) => [x + (col - (cols - 1) / 2) * size, y + (row - (rows - 1) / 2) * size];
}

export function spot(s, name, [x, y], size, label = '', cls = '') {
  s.add(name, '<span></span>', x, y, { w: size, h: size, cls: `spot ${cls}`, label });
}

/* ---------- chess ---------- */

export function chessBoard(s, options) {
  return squares(s, 'board', { ...options, cell: (c, r) => `<span class="cell ${(c + r) % 2 ? 'd' : 'l'}"></span>` });
}

export function chessPiece(s, name, side, kind, [x, y], w, label = '', style = '') {
  s.add(name, `<svg viewBox="${PIECE_VIEW}" class="pc ${side}" style="width:100%;height:auto;${style}" aria-hidden="true">${pieceArt(kind)}</svg>`, x, y, { w, cls: 'over', label });
}
