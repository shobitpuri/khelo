/*
 * How much of the page can be seen. Some browsers cover its bottom with a bar of their own.
 * While a phone's keyboard is open, the game keeps its shape above it.
 */

const KEYBOARD = 120;
const page = document.documentElement;
const view = window.visualViewport;
const touch = matchMedia('(pointer: coarse)');
const installed = matchMedia('(display-mode: standalone)');
/* Brave on a phone draws its bottom bar over the page and doesn't say so. */
const BRAVE_BAR = 72;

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

function coveredBelow() {
  const inBrave = 'brave' in navigator && touch.matches && !installed.matches;
  const saysSo = innerHeight - view.height > BRAVE_BAR / 2;
  return inBrave && !saysSo && innerHeight > innerWidth ? BRAVE_BAR : 0;
}

function follow() {
  const active = field();
  const turned = innerWidth !== width;
  if (!typing && !active || turned) full = innerHeight;
  width = innerWidth;
  const open = !!(active || typing) && touch.matches && view.scale < 1.05 && full - view.height > KEYBOARD;
  if (!typing && !active && view.scale < 1.05) place('--seen', Math.min(innerHeight, view.height) - coveredBelow());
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
