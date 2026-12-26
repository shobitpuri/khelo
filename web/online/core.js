import { matchBars } from '../games/shared/bars.js';
import { showView } from '../app/view.js';
import { colourNow, labelColour } from '../app/look.js';
import qrcode from './vendor/qrcode.js';
import { REACTIONS, RULES } from './rules.js';

export { REACTIONS, RULES };

export const LEVELS = [['Easy', 1], ['Medium', 2], ['Hard', 3]];
export const SEAT_COLORS = ['var(--p-red)', 'var(--p-green)', 'var(--p-yellow)', 'var(--p-blue)', 'var(--p-purple)', 'var(--p-orange)'];
export const TV_KEY = 'khelo-tv';
export const PHONE_KEY = 'khelo-phone';

export const onlineParts = document.querySelectorAll('[data-online]');
export const shellEl = document.getElementById('online');
export const tvEl = document.getElementById('tv');
export const phoneEl = document.getElementById('phone');
export const $o = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
export const app = { mode: '', available: false, wanted: '', version: '' };

export function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || null;
  } catch (e) {
    return null;
  }
}

export function writeJson(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

export function socketUrl() {
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}

export function joinUrl(code) {
  return location.origin + '/?room=' + code;
}

export function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

export function show(which) {
  app.mode = which;
  shellEl.hidden = !which;
  tvEl.hidden = which !== 'tv';
  phoneEl.hidden = which !== 'phone';
  document.getElementById('menu').hidden = !!which || document.getElementById('menu').hidden;
  if (which) {
    showView('');
    document.getElementById('menu').hidden = true;
  }
}

export function wearColour(game) {
  shellEl.className = `ol on-${game ? labelColour(game) : colourNow() || 'navy'}`;
  matchBars();
}
