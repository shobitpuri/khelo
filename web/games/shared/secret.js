import { esc } from './util.js';

/*
 * A card that only shows while a finger is on it. It stays open when the screen is drawn again.
 * With keys, or a remote control, one press opens it and the next one closes it.
 */

let held = false;
let watching = false;

const cardIn = event => event.composedPath().find(el => el.classList && el.classList.contains('wsecret'));

function show(card, open) {
  held = open;
  if (!card) return;
  card.classList.toggle('open', open);
  card.setAttribute('aria-expanded', String(open));
}

/* A redrawn card is another element: close the one that is there now. */
function close(event) {
  if (!held) return;
  held = false;
  const root = event.composedPath()[0].getRootNode ? event.composedPath()[0].getRootNode() : document;
  const roots = [root, document, ...[...document.querySelectorAll('.gamehost')].map(host => host.shadowRoot).filter(Boolean)];
  roots.forEach(one => one.querySelectorAll('.wsecret.open').forEach(card => show(card, false)));
}

function watch() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('pointerdown', event => {
    const card = cardIn(event);
    if (card) show(card, true);
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, close);
  document.addEventListener('contextmenu', event => cardIn(event) && event.preventDefault());
  document.addEventListener('keydown', event => {
    const card = cardIn(event);
    if (!card || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    if (!event.repeat) show(card, !card.classList.contains('open'));
  });
}

const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';

export function secretHtml({ title, name, sub = '', color }) {
  watch();
  const long = name.length > 11 ? ' long' : '';
  return `<button type="button" class="wsecret${held ? ' open' : ''}" style="--c:${color}" aria-expanded="${held}" aria-label="Your card. Hold to look">
    <span class="wsback" aria-hidden="true">${EYE}<b>Hold to look</b></span>
    <span class="wsface"><small>${esc(title)}</small><b class="${long}">${esc(name)}</b><small>${esc(sub)}</small></span></button>`;
}
