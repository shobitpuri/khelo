import { matchBars } from '../games/shared/bars.js';
import { refreshHome } from './home.js';
import { forgetFinished, remember } from './progress.js';
import { GAMES } from './registry.js';
import { engineOf, isLoaded, loadGame, mountGame } from './loader.js';
import { askNews } from './me/news.js';
import { showMe } from './me/page.js';
import { showSettings } from './settings.js';
import { hideLoading, showLoading } from './splash.js';

const hosts = {};
const contexts = {};
let current = '';
const bigScreenFrame = new URLSearchParams(location.search).has('frame');

export function setHash(id) {
  try {
    if (location.hash.slice(1) !== id) location.hash = id;
  } catch (e) {}
}

export function currentView() {
  return current;
}

/* The game on this screen, if one is open. */
export function gameHere() {
  const context = contexts[current];
  return context && context.table ? { id: current, table: context.table, engine: engineOf(current) } : null;
}

export function mountLocal(id) {
  const host = document.createElement('div');
  host.className = 'gamehost';
  host.id = 'game-' + id;
  host.hidden = current !== id;
  document.getElementById('stage').appendChild(host);
  contexts[id] = {
    active: () => current === id && hosts[id] === host,
    home: () => {
      showView('');
      setHash('');
    }
  };
  hosts[id] = host;
  mountGame(host, id, contexts[id]);
  return contexts[id];
}

/* The saved game changed elsewhere: this one makes room for it. */
export function forgetGame(id) {
  if (!hosts[id]) return;
  contexts[id].table.pause();
  hosts[id].remove();
  delete hosts[id];
  delete contexts[id];
}

/* Continue goes to the game, even when its setup was left open. */
function closeSetup(id) {
  const back = contexts[id].root.getElementById('cancelSetup');
  if (back.offsetParent) back.click();
}

async function openGame(id, fresh) {
  if (hosts[id]) {
    contexts[id].resume();
    if (fresh) contexts[id].setup();
    else closeSetup(id);
    return;
  }
  const slow = !isLoaded(id);
  if (slow) showLoading(GAMES[id].title);
  try {
    await loadGame(id);
    if (!hosts[id] && current === id) {
      if (fresh) forgetFinished(id);
      mountLocal(id);
      if (fresh) contexts[id].setup();
    }
  } catch (e) {
    if (current === id) {
      showView('');
      setHash('');
    }
  } finally {
    if (slow) hideLoading();
  }
}

export function showView(id, fresh = false) {
  const isMe = /^me(\/|$)/.test(id);
  current = isMe ? 'me' : GAMES[id] || id === 'settings' ? id : '';
  const isGame = !!GAMES[current];
  for (const key in hosts) {
    hosts[key].hidden = key !== current;
    if (key !== current) contexts[key].table.pause();
  }
  document.getElementById('menu').hidden = !!current;
  document.getElementById('settings').hidden = current !== 'settings';
  document.getElementById('me').hidden = !isMe;
  document.documentElement.classList.toggle('playing', isGame && !bigScreenFrame);
  window.scrollTo(0, 0);
  if (current === 'settings') {
    document.title = 'Settings';
    showSettings();
  } else if (isMe) {
    showMe(id);
  } else if (isGame) {
    document.title = GAMES[current].title;
    remember(current);
    openGame(current, fresh);
  } else {
    document.title = 'Khelo';
    refreshHome();
    askNews();
  }
  matchBars();
}

export function contextFor(id) {
  return contexts[id] || mountLocal(id);
}
