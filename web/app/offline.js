import { SOUND_URLS } from '../games/shared/sounds.js';

const WEIGHTS = [500, 600, 700, 800];
const firstVisit = 'serviceWorker' in navigator && !navigator.serviceWorker.controller;

export function registerOffline() {
  if (!('serviceWorker' in navigator) || window.parent !== window) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

function loadFonts() {
  const look = getComputedStyle(document.documentElement);
  const text = WEIGHTS.map(weight => `${weight} 16px ${look.getPropertyValue('--text')}`);
  const title = `${look.getPropertyValue('--display-weight')} 40px ${look.getPropertyValue('--display')}`;
  return Promise.all([...text, title].map(font => document.fonts.load(font, 'Khelo ₹')));
}

export async function saveForOffline() {
  if (!firstVisit || window.parent !== window) return;
  await navigator.serviceWorker.ready;
  await Promise.all([loadFonts(), ...SOUND_URLS.map(url => fetch(url))]);
  const urls = performance.getEntriesByType('resource')
    .map(entry => entry.name)
    .filter(url => url.startsWith(location.origin) && !/^\/(me|tally)(\/|$)/.test(new URL(url).pathname));
  const cache = await caches.open('khelo');
  await Promise.all([location.origin + '/', ...urls].map(url => cache.add(url).catch(() => {})));
}
