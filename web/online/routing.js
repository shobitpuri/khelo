import { engineOf, isLoaded, loadAllGames, loadGame, mountGame } from '../app/loader.js';
import { showView } from '../app/view.js';
import { setTempo } from '../games/shared/tempo.js';
import { app, onlineParts, show } from './core.js';
import { keepAwake, startTv, stopTv, tv } from './tv.js';
import { holdAwake, phone, startPhone, startTable, stopPhoneLink } from './phone.js';

/* ---------- routing ---------- */

export function leave() {
  show('');
  try {
    history.replaceState(null, '', location.pathname);
  } catch (e) {}
  showView('');
}

export function startFrame() {
  app.mode = 'frame';
  document.getElementById('menu').hidden = true;
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  window.khelo = { mount: mountInFrame, load: loadGame, isLoaded, engineOf, setTempo };
  setTimeout(() => loadAllGames().catch(() => {}), 3000);
}

function mountInFrame(id, ctx) {
  const host = document.createElement('div');
  host.className = 'gamehost online';
  host.hidden = true;
  document.body.appendChild(host);
  mountGame(host, id, ctx);
  return host;
}

export function route() {
  const params = new URLSearchParams(location.search);
  if (params.has('frame')) {
    if (app.mode !== 'frame') startFrame();
    return true;
  }
  const room = params.get('room');
  const hash = location.hash.slice(1) === 'tv' ? 'big' : location.hash.slice(1);
  if (hash === 'big' || room || hash === 'join' || hash === 'table') {
    checked.then(ok => {
      if (ok) return;
      if (app.mode === 'tv') stopTv();
      if (app.mode === 'phone') stopPhoneLink();
      leave();
    });
  }
  if (hash === 'big') {
    if (app.mode !== 'tv') startTv();
    return true;
  }
  if (hash === 'table') {
    if (app.mode !== 'phone') startTable();
    return true;
  }
  if (room || hash === 'join') {
    if (app.mode !== 'phone') startPhone(room && /^[a-zA-Z]{4}$/.test(room) ? room : '');
    return true;
  }
  if (app.mode === 'tv') stopTv();
  if (app.mode === 'phone') stopPhoneLink();
  if (app.mode) {
    show('');
    showView(location.hash.slice(1));
  }
  return false;
}

/* Coming back, or changing networks: check the line at once. */
function wakeLines() {
  if (document.visibilityState !== 'visible') return;
  if (app.mode === 'tv' && tv.link) tv.link.wake();
  if (app.mode === 'phone' && phone.link) phone.link.wake();
  keepAwake();
  if (app.mode === 'phone') holdAwake();
}

document.addEventListener('visibilitychange', wakeLines);
addEventListener('online', wakeLines);
if (navigator.connection) navigator.connection.addEventListener('change', wakeLines);

export const checked = fetch('/healthz', { cache: 'no-store' })
  .then(r => {
    app.version = r.headers.get('x-khelo-version') || '';
    return r.ok ? r.text() : '';
  })
  .then(text => text.trim() === 'ok')
  .catch(() => false)
  .then(ok => {
    app.available = ok;
    for (const part of onlineParts) part.hidden = !ok;
    return ok;
  });
