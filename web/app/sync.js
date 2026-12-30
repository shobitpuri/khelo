import { ask, followAccount, me } from './account.js';
import { GAMES } from './registry.js';

/*
 * Games in progress on one screen, and the look, the same on all my devices.
 * localStorage stays what the games read and write. This only copies it, and the newest wins.
 */

const KEY = 'khelo-sync';
const PUSH_MS = 4000;
const PULL_MS = 30000;
const LAST_WORD = 60000;
const OWN = Object.fromEntries(Object.entries(GAMES).map(([id, { key }]) => [key, id]));
const NAMES = [...Object.keys(OWN), 'khelo-look', 'khelo-home', 'khelo-recent'];

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

let memory = { who: 0, rev: 0, seen: {}, ...read() };
let work = Promise.resolve();
let pulled = 0;
let page = null;

function remember() {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch (e) {}
}

function printOf(text) {
  if (text === null) return '';
  let print = 2166136261;
  for (let k = 0; k < text.length; k++) print = Math.imul(print ^ text.charCodeAt(k), 16777619);
  return `${text.length} ${print >>> 0}`;
}

const isDirty = name => printOf(localStorage.getItem(name)) !== (memory.seen[name] ? memory.seen[name].print : '');

function gameIn(text) {
  try {
    const { game } = JSON.parse(text);
    return game && !game.over && !game.result ? game : null;
  } catch (e) {
    return null;
  }
}

/* First time here with this account: a game that was started later is worth more. */
function isMineBetter(name, theirs) {
  if (memory.seen[name] || !OWN[name]) return false;
  const [mine, other] = [gameIn(localStorage.getItem(name)), gameIn(theirs)];
  return !!mine && (!other || (mine.started || 0) > (other.started || 0));
}

function take({ name, value, rev }) {
  if (!NAMES.includes(name)) return;
  if (isMineBetter(name, value)) {
    memory.seen[name] = { rev, print: 'theirs' };
    return;
  }
  memory.seen[name] = { rev, print: printOf(value) };
  if (localStorage.getItem(name) === value) return;
  page.changing(OWN[name] || '');
  if (value === null) localStorage.removeItem(name);
  else localStorage.setItem(name, value);
  page.changed(OWN[name] || '', name);
}

async function pull() {
  pulled = Date.now();
  const { saves } = await ask(`/saves?since=${memory.rev}`);
  for (const save of saves) {
    const known = memory.seen[save.name];
    const same = known && known.rev === save.rev;
    if (!same && !(known && isDirty(save.name))) take(save);
    memory.rev = Math.max(memory.rev, save.rev);
  }
  remember();
}

async function push(last = false) {
  for (const name of NAMES.filter(isDirty)) {
    const value = localStorage.getItem(name);
    const known = memory.seen[name];
    if (last && (value || '').length > LAST_WORD) continue;
    const { rev, newer } = await ask('/saves', { name, value, seen: known ? known.rev : 0, age: 0 });
    if (newer) take(newer);
    else memory.seen[name] = { rev, print: printOf(value) };
    remember();
  }
}

/* One thing at a time, and never in the way when there is no connection. */
function queue(job) {
  work = work.then(() => (me() && memory.who === me().id ? job() : null)).catch(() => {});
  return work;
}

/* What another account left here goes. */
function clearGames() {
  for (const name of Object.keys(memory.seen).filter(known => OWN[known])) {
    page.changing(OWN[name]);
    localStorage.removeItem(name);
    page.changed(OWN[name], name);
  }
}

function whoIsHere() {
  if (!me() || memory.who === me().id) return;
  if (memory.who) clearGames();
  memory = { who: me().id, rev: 0, seen: {} };
  remember();
  queue(async () => {
    await pull();
    await push();
  });
}

/* Before logging out: everything is safe on the server, and nothing of mine stays here. */
export async function leaveNothing() {
  await queue(push);
  return () => {
    clearGames();
    memory = { who: 0, rev: 0, seen: {} };
    remember();
  };
}

/* page.changing(id) and page.changed(id, name) are told about a game or a setting from elsewhere. */
export function startSync(told) {
  if (window.parent !== window) return Promise.resolve();
  page = told;
  followAccount(whoIsHere);
  whoIsHere();
  setInterval(() => document.visibilityState === 'visible' && queue(push), PUSH_MS);
  setInterval(() => document.visibilityState === 'visible' && Date.now() - pulled > PULL_MS && page.calm() && queue(pull), PUSH_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') queue(pull);
    else queue(() => push(true));
  });
  return queue(pull);
}
