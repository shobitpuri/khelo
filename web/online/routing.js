import { isLoaded, loadAllGames, loadGame, mountGame } from '../app/loader.js';
import { showView } from '../app/view.js';
import { app, onlineParts, show } from './core.js';
import { keepAwake, startTv, stopTv, tv } from './tv.js';
import { holdAwake, phone, startPhone, startTable, stopPhoneLink, stopTable } from './phone.js';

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
  window.khelo = { mount: mountInFrame, load: loadGame, isLoaded };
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
      if (app.mode === 'phone') {
        stopPhoneLink();
        stopTable();
      }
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
  if (app.mode === 'phone') {
    stopPhoneLink();
    stopTable();
  }
  if (app.mode) {
    show('');
    showView(location.hash.slice(1));
  }
  return false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (app.mode === 'tv') {
    keepAwake();
    if (tv.link) tv.link.wake();
  }
  if (app.mode === 'phone' && phone.link) phone.link.wake();
  if (app.mode === 'phone') holdAwake();
});

export const checked = fetch('/healthz', { cache: 'no-store' })
  .then(r => (r.ok ? r.text() : ''))
  .then(text => text.trim() === 'ok')
  .catch(() => false)
  .then(ok => {
    app.available = ok;
    for (const part of onlineParts) part.hidden = !ok;
    return ok;
  });
