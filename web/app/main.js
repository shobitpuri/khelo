import { app } from '../online/core.js';
import { checked, route } from '../online/routing.js';
import { checkAccount, followAccount } from './account.js';
import { askBigPicture, shouldAsk } from './bigscreen.js';
import { startCounting } from './count.js';
import { startHome } from './home.js';
import { loadAllGames } from './loader.js';
import { watchKeyboard } from './keyboard.js';
import { dressHomeButton } from './me/page.js';
import { registerOffline, saveForOffline } from './offline.js';
import { playingNow } from './playing.js';
import { hideLoading } from './splash.js';
import { contextFor, currentView, setHash, showView } from './view.js';

watchKeyboard();
followAccount(dressHomeButton);
dressHomeButton();

function openGame(id, fresh) {
  showView(id, fresh);
  setHash(id);
}

function onHashChange() {
  if (route()) return;
  const id = location.hash.slice(1);
  if (id !== currentView() || id === 'me') showView(id);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function revealWhenReady() {
  const asking = shouldAsk();
  const ready = Promise.all([checked, checkAccount(), document.fonts.ready, wait(700)]);
  Promise.race([ready, wait(asking ? 8000 : 2500)]).then(() => {
    if (asking) askBigPicture();
    hideLoading();
    prefetchGames();
  });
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

for (const id of ['settingsBack', 'meBack']) {
  document.getElementById(id).addEventListener('click', () => {
    showView('');
    setHash('');
  });
}
startHome(openGame);
window.addEventListener('hashchange', onHashChange);
if (new URLSearchParams(location.search).has('frame')) hideLoading();
else revealWhenReady();
if (!route()) showView(location.hash.slice(1));
if (new URLSearchParams(location.search).has('test')) exposeTestHook();
registerOffline();
startCounting(playingNow);
