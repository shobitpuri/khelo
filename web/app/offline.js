const firstVisit = 'serviceWorker' in navigator && !navigator.serviceWorker.controller;

export function registerOffline() {
  if (!('serviceWorker' in navigator) || window.parent !== window) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

export async function saveForOffline() {
  if (!firstVisit || window.parent !== window) return;
  await navigator.serviceWorker.ready;
  const urls = performance.getEntriesByType('resource')
    .map(entry => entry.name)
    .filter(url => url.startsWith(location.origin));
  const cache = await caches.open('khelo');
  await Promise.all([location.origin + '/', ...urls].map(url => cache.add(url).catch(() => {})));
}
