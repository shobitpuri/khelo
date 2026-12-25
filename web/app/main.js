import { app } from '../online/core.js';
import { checked, route } from '../online/routing.js';
import { startHome } from './home.js';
import { loadAllGames } from './loader.js';
import { watchKeyboard } from './keyboard.js';
import { registerOffline, saveForOffline } from './offline.js';
import { hideLoading } from './splash.js';
import { contextFor, currentView, setHash, showView } from './view.js';

watchKeyboard();

function openGame(id) {
  showView(id);
  setHash(id);
}

function onHashChange() {
  if (route()) return;
  const id = location.hash.slice(1);
  if (id !== currentView()) showView(id);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function revealWhenReady() {
  const ready = Promise.all([checked, document.fonts.ready, wait(700)]);
  Promise.race([ready, wait(2500)]).then(hideLoading).then(prefetchGames);
}

function prefetchGames() {
  setTimeout(() => {
    if (!app.mode) loadAllGames().then(saveForOffline).catch(() => {});
  }, 1500);
}

async function exposeTestHook() {
  await loadAllGames();
  window.__khelo = { ctx: contextFor };
}

startHome(openGame);
window.addEventListener('hashchange', onHashChange);
if (new URLSearchParams(location.search).has('frame')) hideLoading();
else revealWhenReady();
if (!route()) showView(location.hash.slice(1));
if (new URLSearchParams(location.search).has('test')) exposeTestHook();
registerOffline();
