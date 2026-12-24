import { SOUND_URLS } from '../games/shared/sounds.js';

const FONTS = ['500 16px Mukta', '600 16px Mukta', '700 16px Mukta', '800 16px Mukta', '400 40px Shrikhand'];
const firstVisit = 'serviceWorker' in navigator && !navigator.serviceWorker.controller;

export function registerOffline() {
  if (!('serviceWorker' in navigator) || window.parent !== window) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

function loadFonts() {
  return Promise.all(FONTS.map(font => document.fonts.load(font, 'Khelo ₹')));
}

export async function saveForOffline() {
  if (!firstVisit || window.parent !== window) return;
  await navigator.serviceWorker.ready;
  await Promise.all([loadFonts(), ...SOUND_URLS.map(url => fetch(url))]);
  const urls = performance.getEntriesByType('resource')
    .map(entry => entry.name)
    .filter(url => url.startsWith(location.origin));
  const cache = await caches.open('khelo');
  await Promise.all([location.origin + '/', ...urls].map(url => cache.add(url).catch(() => {})));
}
