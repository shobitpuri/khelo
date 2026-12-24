import { esc } from './util.js';

const HATS = {
  K: '<path d="M5 25 2 8l9 6 9-12 9 12 9-6-3 17Z"/><path d="M5 25h30v5H5z"/>',
  Q: '<path d="M6 25 4 11l8 6 8-9 8 9 8-6-2 14Z"/><path d="M6 25h28v5H6z"/><circle cx="4" cy="9" r="3"/><circle cx="20" cy="5" r="3"/><circle cx="36" cy="9" r="3"/>',
  J: '<path d="M27 15C27 7 33 2 39 1c0 8-4 14-10 16Z"/><path d="M6 25c0-10 6-15 14-15s14 5 14 15Z"/><path d="M4 25h32v5H4z"/>'
};

function kindOf(desc) {
  const kinds = [];
  if (desc.colr) kinds.push('colr');
  if (desc.wild) kinds.push('wild');
  if (!desc.colr && HATS[desc.t]) kinds.push('court');
  if (String(desc.s).length > 1) kinds.push('wide');
  return kinds.join(' ');
}

function centreHtml(desc) {
  if (desc.colr) return `<span class="pip"><span>${esc(desc.s)}</span></span>`;
  if (HATS[desc.t]) return `<span class="pip"><svg viewBox="0 0 40 32" aria-hidden="true">${HATS[desc.t]}</svg><i>${esc(desc.s)}</i></span>`;
  return `<span class="pip">${esc(desc.s)}</span>`;
}

const tiltOf = id => [...String(id)].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7) % 25 - 12;

/* The newest card lands on top, askew like a real pile. */
export function pileHtml(cards, extra = '') {
  return `<span class="crdpile">${cards.slice(-5).map(card => `<span style="--tilt:${tiltOf(card.id)}deg;--nudge:${tiltOf(card.id + 'x') / 2}%">${cardHtml(card, extra)}</span>`).join('')}</span>`;
}

export function deckHtml(count, extra = '') {
  const layers = Math.min(4, Math.ceil(count / 12));
  return `<span class="crdpile deck">${Array.from({ length: Math.max(1, layers) }, (_, k) => `<span style="--up:${k}">${cardHtml(null, extra)}</span>`).join('')}</span>`;
}

export function cardHtml(desc, extra = '') {
  if (!desc || desc.back) return `<span class="crd back ${extra}"><i></i></span>`;
  const index = desc.colr ? `<b>${esc(desc.t)}</b>` : `<b>${esc(desc.t)}</b><i>${esc(desc.s)}</i>`;
  const id = desc.id ? ` data-id="${esc(desc.id)}"` : '';
  return `<span class="crd ${kindOf(desc)} ${extra}"${id} style="--bg:${desc.bg};--ink2:${desc.c}"><span class="ix">${index}</span>${centreHtml(desc)}<span class="ix ix2">${index}</span></span>`;
}
