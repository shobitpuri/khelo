import { GAMES } from './registry.js';

const RECENT = 'khelo-recent';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    return null;
  }
}

export function inProgress(id) {
  const saved = read(GAMES[id].key);
  const game = saved && saved.game;
  return !!(game && !game.over && !game.result);
}

/* A finished game makes room for a new one. Names and settings stay. */
export function forgetFinished(id) {
  const saved = read(GAMES[id].key);
  if (!saved || !saved.game || inProgress(id)) return;
  localStorage.setItem(GAMES[id].key, JSON.stringify({ ...saved, game: null }));
}

function recent() {
  const saved = read(RECENT);
  return Array.isArray(saved) ? saved.filter(id => GAMES[id]) : [];
}

export function remember(id) {
  const list = [id, ...recent().filter(other => other !== id)];
  try {
    localStorage.setItem(RECENT, JSON.stringify(list));
  } catch (e) {}
}

/* Every game keeps its place on Home, so people find it without looking. */
export const homeOrder = () => Object.keys(GAMES);

export const lastPlayed = () => recent()[0] || Object.keys(GAMES).find(inProgress) || '';
