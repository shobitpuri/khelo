import { app } from '../online/core.js';
import { checked, route } from '../online/routing.js';
import { checkAccount } from './account.js';
import { askBigPicture, shouldAsk } from './bigscreen.js';
import { startCounting } from './count.js';
import { followLive, startLive } from './live.js';
import { startNotices } from './notices.js';
import { readLayout, refreshHome, startHome } from './home.js';
import { loadAllGames } from './loader.js';
import { watchKeyboard } from './keyboard.js';
import { askNews, startNews } from './me/news.js';
import { refreshNow } from './me/page.js';
import { phone } from '../online/phone.js';
import { registerOffline, saveForOffline } from './offline.js';
import { readLook } from './look.js';
import { playingNow } from './playing.js';
import { startPlays } from './plays.js';
import { hideLoading } from './splash.js';
import { startSync } from './sync.js';
import { contextFor, currentView, forgetGame, gameHere, setHash, showView } from './view.js';

watchKeyboard();
startNews();

/* A game or a setting that changed on another of my devices. */
const elsewhere = {
  calm: () => !app.mode && !currentView(),
  changing: id => forgetGame(id),
  changed(id, name) {
    if (name === 'khelo-look') readLook();
    if (name === 'khelo-home') readLayout();
    if (id && id === currentView()) showView(id);
    if (!currentView() && !app.mode) refreshHome();
  }
};

const known = window.parent === window ? checkAccount().then(() => startSync(elsewhere)).then(() => askNews()) : null;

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
  const ready = Promise.all([checked, known, document.fonts.ready, wait(700)]);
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

const busy = () => {
  const now = playingNow();
  return !!now && !now.over;
};
const besideBigScreen = () => app.mode === 'phone' && !!phone.state && !phone.state.table;
if (window.parent === window) {
  startNotices({ playing: busy, quiet: besideBigScreen });
  followLive(({ t }) => t === 'around' && refreshNow());
  known.then(() => startLive(playingNow));
}

startPlays(playingNow, () => (gameHere() || {}).engine);
