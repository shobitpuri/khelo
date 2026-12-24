import { GAMES } from './registry.js';
import { isLoaded, loadGame, mountGame } from './loader.js';
import { hideLoading, showLoading } from './splash.js';
import { fitToScreen } from '../games/shared/fit.js';

const hosts = {};
const contexts = {};
let current = '';
const bigScreenFrame = new URLSearchParams(location.search).has('frame');

function inProgress(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    const g = saved && saved.game;
    return !!(g && !g.over && !g.result);
  } catch (e) {
    return false;
  }
}

function markSaved() {
  for (const id in GAMES) {
    const card = document.getElementById('card-' + id);
    if (!card) continue;
    const saved = inProgress(GAMES[id].key);
    card.classList.toggle('saved', saved);
    card.querySelector('[data-label]').textContent = saved ? 'Continue' : 'Play';
  }
}

export function setHash(id) {
  try {
    if (location.hash.slice(1) !== id) location.hash = id;
  } catch (e) {}
}

export function currentView() {
  return current;
}

export function mountLocal(id) {
  const host = document.createElement('div');
  host.className = 'gamehost';
  host.id = 'game-' + id;
  host.hidden = current !== id;
  document.getElementById('stage').appendChild(host);
  contexts[id] = {
    active: () => current === id,
    home: () => {
      showView('');
      setHash('');
    }
  };
  hosts[id] = host;
  mountGame(host, id, contexts[id]);
  if (!bigScreenFrame) fitToScreen(host);
  return contexts[id];
}

async function openGame(id) {
  if (hosts[id]) {
    contexts[id].resume();
    return;
  }
  const slow = !isLoaded(id);
  if (slow) showLoading(GAMES[id].title);
  try {
    await loadGame(id);
    if (!hosts[id] && current === id) mountLocal(id);
  } catch (e) {
    if (current === id) {
      showView('');
      setHash('');
    }
  } finally {
    if (slow) hideLoading();
  }
}

export function showView(id) {
  current = GAMES[id] ? id : '';
  for (const key in hosts) hosts[key].hidden = key !== current;
  document.getElementById('menu').hidden = !!current;
  document.documentElement.classList.toggle('playing', !!current && !bigScreenFrame);
  window.scrollTo(0, 0);
  if (current) {
    document.title = GAMES[current].title;
    openGame(current);
  } else {
    document.title = 'Khelo';
    markSaved();
  }
}

export function contextFor(id) {
  return contexts[id] || mountLocal(id);
}
