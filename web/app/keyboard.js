/*
 * How much of the page can be seen, with the browser's own bars showing.
 * While a phone's keyboard is open, the game keeps its shape above it.
 */

const KEYBOARD = 120;
const page = document.documentElement;
const view = window.visualViewport;
const touch = matchMedia('(pointer: coarse)');

let full = innerHeight;
let width = innerWidth;
let typing = false;

function field() {
  let el = document.activeElement;
  while (el && el.shadowRoot) el = el.shadowRoot.activeElement;
  return el && el.matches('input:not([type=checkbox], [type=radio]), textarea') ? el : null;
}

function place(name, pixels) {
  page.style.setProperty(name, `${Math.round(pixels)}px`);
}

function show(open) {
  typing = open;
  page.classList.toggle('typing', open);
  document.querySelectorAll('.gamehost').forEach(host => host.classList.toggle('typing', open));
}

function follow() {
  const active = field();
  const turned = innerWidth !== width;
  const calm = !typing && !active || turned || !touch.matches;
  if (calm) full = innerHeight;
  width = innerWidth;
  const open = !!(active || typing) && touch.matches && view.scale < 1.05 && full - view.height > KEYBOARD;
  if (calm && view.scale < 1.05) place('--seen', Math.min(innerHeight, view.height));
  place('--full', full);
  place('--keyboard', open ? full - view.height : 0);
  place('--covered', open ? innerHeight - view.height : 0);
  place('--shift', open ? view.offsetTop : 0);
  if (open === typing) return;
  show(open);
  if (open) requestAnimationFrame(() => field()?.scrollIntoView({ block: 'nearest' }));
}

export function watchKeyboard() {
  if (!view) return;
  view.addEventListener('resize', follow);
  view.addEventListener('scroll', follow);
  addEventListener('resize', follow);
  document.addEventListener('focusin', () => {
    follow();
    if (typing) field()?.scrollIntoView({ block: 'nearest' });
  });
  document.addEventListener('focusout', () => requestAnimationFrame(follow));
  follow();
}
