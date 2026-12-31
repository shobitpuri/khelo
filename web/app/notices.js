import { playNote } from '../games/shared/sounds.js';

/*
 * Khelo's own notifications, as on a console: a card slides in with a sound, and goes by itself.
 * Never the browser's. One at a time, and while somebody plays only what can't wait.
 */

const KEY = 'khelo-notices';
const SHOWN_MS = 6000;
const URGENT_MS = 12000;
const AWAY_MS = 260;
const LOOK_AGAIN_MS = 1500;
const FAR_ENOUGH = 48;

export const NOTES = { bell: 'Bell', kartal: 'Kartal', kalimba: 'Kalimba', knock: 'Knock', none: 'No sound' };
export const WHEN = { all: 'Everything', urgent: 'Invitations', none: 'Nothing' };
const FRESH = { on: true, note: 'kalimba', playing: 'urgent', friends: true };

function saved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

export const noticeSettings = () => ({ ...FRESH, ...saved() });

export function changeNotices(change) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...change }));
  } catch (e) {}
}

const box = document.getElementById('notice');
const line = [];
let shown = null;
let timer = 0;
let isPlaying = () => false;
let isQuiet = () => false;

/* ---------- when ---------- */

/* It waits while the page is hidden, and most things wait until a game is over. */
function mayShow({ urgent }) {
  if (document.visibilityState !== 'visible') return false;
  if (!isPlaying()) return true;
  const { playing } = noticeSettings();
  return playing === 'all' || (playing === 'urgent' && urgent);
}

function next() {
  clearTimeout(timer);
  if (shown || !line.length) return;
  const at = line.findIndex(mayShow);
  if (at < 0) {
    timer = setTimeout(next, LOOK_AGAIN_MS);
    return;
  }
  show(line.splice(at, 1)[0]);
}

/* ---------- the card ---------- */

function show(notice) {
  const { picture, title, text, buttons = [], urgent } = notice;
  shown = notice;
  box.innerHTML = `<div class="nocard${notice.open ? ' opens' : ''}">${picture}<span class="nowords"><b>${title}</b><small>${text}</small></span>${buttons.length ? `<span class="nobtns">${buttons.map(({ label, main }, k) => `<button type="button" class="${main ? 'main' : ''}" data-k="${k}">${label}</button>`).join('')}</span>` : ''}<button type="button" class="noclose" aria-label="Close">\u00d7</button><i class="notime"></i></div>`;
  box.style.setProperty('--shown', `${urgent ? URGENT_MS : SHOWN_MS}ms`);
  box.className = 'notice shown';
  box.querySelector('.notime').addEventListener('animationend', () => away(notice), { once: true });
  const { note } = noticeSettings();
  if (note !== 'none' && !isQuiet()) playNote(note, urgent);
}

function away(notice) {
  if (shown !== notice) return;
  box.classList.add('gone');
  setTimeout(() => {
    if (shown !== notice) return;
    shown = null;
    box.className = 'notice';
    box.innerHTML = '';
    next();
  }, AWAY_MS);
}

function tap(event) {
  if (!shown) return;
  const notice = shown;
  const button = event.target.closest('button');
  away(notice);
  if (!button) {
    if (notice.open) notice.open();
  } else if (button.dataset.k) {
    notice.buttons[button.dataset.k].run();
  }
}

/* Swiped away: up, or to the side. */
function swipe(start) {
  const card = box.firstElementChild;
  if (!card || start.target.closest('button')) return;
  let far = false;
  const follow = move => {
    const [x, y] = [move.clientX - start.clientX, Math.min(0, move.clientY - start.clientY)];
    card.style.translate = `${x}px ${y}px`;
    far = Math.abs(x) > FAR_ENOUGH || y < -FAR_ENOUGH;
  };
  const letGo = () => {
    removeEventListener('pointermove', follow);
    if (!far) {
      card.style.translate = '';
      return;
    }
    box.addEventListener('click', event => event.stopPropagation(), { capture: true, once: true });
    if (shown) away(shown);
  };
  addEventListener('pointermove', follow);
  addEventListener('pointerup', letGo, { once: true });
  addEventListener('pointercancel', letGo, { once: true });
}

/* { picture, title, text, buttons: [{ label, main, run }], open, urgent }. Title and text are safe html. */
export function showNotice(notice) {
  if (!noticeSettings().on) return;
  line.push(notice);
  next();
}

/* An invitation that was answered somewhere else doesn't need to come any more. */
export function forgetNotices(test) {
  for (let k = line.length - 1; k >= 0; k--) if (test(line[k])) line.splice(k, 1);
  if (shown && test(shown)) away(shown);
}

export function startNotices({ playing, quiet }) {
  isPlaying = playing;
  isQuiet = quiet;
  box.addEventListener('click', tap);
  box.addEventListener('pointerdown', swipe);
  document.addEventListener('visibilitychange', next);
}
