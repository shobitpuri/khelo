import { app } from './core.js';

/* After an update, running games go on, but an open page still has the old code. It loads again, once. */

const RELOADED = 'khelo-reloaded';
const NOT_AGAIN_MS = 30000;

function justReloaded() {
  const at = Number(sessionStorage.getItem(RELOADED)) || 0;
  return Date.now() - at < NOT_AGAIN_MS;
}

/* True when the page is on its way to the new version. */
export function renewed({ v }, url) {
  if (!v || !app.version || v === app.version || justReloaded()) return false;
  sessionStorage.setItem(RELOADED, String(Date.now()));
  if (location.href === url) location.reload();
  else location.replace(url);
  return true;
}
