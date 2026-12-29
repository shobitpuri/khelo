import { glance, winnerOf } from '../engine/glance.js';

/*
 * Tells the server which game is played here and for how long, with a random number for this device.
 * Never a name, a message or a card. Settings can turn it off, and test browsers don't count.
 */

const KEY = 'khelo-count';
const LOOK_MS = 1000;
const BEAT_S = 30;
const AWAY_MS = 5 * 60 * 1000;
const NEW_VISIT_MS = 30 * 60 * 1000;
const TABLET_PX = 600;
const LONGEST_GAME_S = 12 * 60 * 60;

function saved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

let memory = saved();
let touched = Date.now();
let seconds = 0;
let watching = null;

function remember(change) {
  memory = { ...memory, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch (e) {}
}

export const isCounting = () => !memory.off;

export function setCounting(on) {
  remember({ off: !on });
}

function newNumber() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function deviceKind() {
  if (/TV|Tizen|Web0S|BRAVIA|AFT/.test(navigator.userAgent)) return 'tv';
  if (!matchMedia('(pointer: coarse)').matches) return 'laptop';
  return Math.min(screen.width, screen.height) < TABLET_PX ? 'phone' : 'tablet';
}

/* ---------- telling the server ---------- */

function report(play, more = {}) {
  const now = Date.now();
  const visit = now - (memory.last || 0) > NEW_VISIT_MS;
  remember({ id: memory.id || newNumber(), last: now });
  const body = JSON.stringify({
    id: memory.id,
    game: play.id,
    how: play.how,
    device: deviceKind(),
    seconds,
    since: Math.min(LONGEST_GAME_S, play.time),
    level: play.level,
    people: play.people,
    cpus: play.cpus,
    room: play.room,
    seen: glance(play.id, play.G),
    counts: play.counts,
    visit,
    ...more
  });
  seconds = 0;
  navigator.sendBeacon('/tally', body);
}

/* A game that is opened again goes on: it was counted when it started. */
function begin(play) {
  const known = (memory.games || {})[play.id];
  const same = known && known.key === play.key;
  watching = { ...play, time: same ? known.time : 0, ended: same ? known.ended : play.over };
  if (same || play.over) return;
  save();
  report(watching, { started: true });
}

const save = () => remember({ games: { ...memory.games, [watching.id]: { key: watching.key, time: watching.time, ended: watching.ended } } });

function finish() {
  watching.ended = true;
  save();
  const winner = winnerOf(watching.id, watching.G);
  report(watching, { ended: true, won: winner < 0 ? null : winner === watching.seat });
}

const isHere = () => document.visibilityState === 'visible' && Date.now() - touched < AWAY_MS;

function look(playingNow) {
  if (!isCounting()) return;
  const play = playingNow();
  if (!play) {
    pause();
    return;
  }
  if (!watching || watching.id !== play.id || watching.key !== play.key) {
    pause();
    begin(play);
  }
  Object.assign(watching, play);
  if (watching.ended) return;
  if (play.over) {
    finish();
    return;
  }
  if (!isHere()) return;
  watching.time += 1;
  seconds += 1;
  if (seconds < BEAT_S) return;
  save();
  report(watching);
}

/* Leaving a game, or the page: the last seconds count too. */
function pause() {
  if (watching && seconds) {
    save();
    report(watching);
  }
  watching = null;
}

const stay = () => { touched = Date.now(); };

/* playingNow() says what is played on this device, or null. */
export function startCounting(playingNow) {
  const isTest = navigator.webdriver && !new URLSearchParams(location.search).has('count');
  if (isTest || window.parent !== window) return;
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, stay, { passive: true, capture: true });
  addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && pause());
  setInterval(() => look(playingNow), LOOK_MS);
}
