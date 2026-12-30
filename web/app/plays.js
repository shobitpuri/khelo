import { placesOf, resultOf } from '../engine/glance.js';
import { ask, followAccount, me } from './account.js';
import { showAwards } from './me/toast.js';

/* Games on one screen that end go to my account. Without a connection they wait here. */

const KEY = 'khelo-plays';
const LOOK_MS = 1000;
const SAVE_EVERY = 10;
const MOST = 30;
const PUZZLES = ['mahjong', 'solitaire', 'marbles', 'sudoku', 'queens', 'crossword'];

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

let memory = read();
let engine = null;
let sending = false;

function keep(change) {
  memory = { ...memory, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch (e) {}
}

const line = () => (memory.who === me().id ? memory.line || [] : []);

function resultFor({ id, G, people, seat }) {
  if (G.players.length === 1) {
    if (!PUZZLES.includes(id)) return { place: 1, result: null };
    const { key, value } = engine.best(G);
    return { place: 1, result: G.cleared[0] ? 1 : null, variant: key, points: Math.round(value), seconds: G.spent[0] };
  }
  if (people > 1) return { place: 0, result: null };
  const places = placesOf(id, G);
  return { place: places[seat], result: resultOf(places, seat) };
}

function finished(play, seconds) {
  const { id, G, level, cpus } = play;
  const entry = { key: `${id} ${G.started}`, game: id, seconds, players: G.players.length, level: cpus ? level : 0, at: Date.now(), ...resultFor(play) };
  keep({ who: me().id, line: [...line(), entry].slice(-MOST) });
  send();
}

async function send() {
  if (sending || !me() || !line().length) return;
  sending = true;
  const sent = line();
  try {
    const plays = sent.map(({ at, ...entry }) => ({ ...entry, ago: Math.max(0, Math.round((Date.now() - at) / 1000)) }));
    const { awards } = await ask('/plays', { plays });
    keep({ line: line().filter(entry => !sent.some(({ key }) => key === entry.key)) });
    showAwards(awards);
  } catch (e) {}
  sending = false;
}

/* Time only runs while the game is seen. A game that was over when it was opened doesn't count again. */
function look(playingNow) {
  const play = me() ? playingNow() : null;
  if (!play || play.how !== 'one') return;
  const known = memory.now && memory.now.key === `${play.id} ${play.key}` ? memory.now : null;
  if (play.over) {
    if (!known) return;
    keep({ now: null });
    finished(play, known.seconds);
    return;
  }
  if (document.visibilityState !== 'visible') return;
  memory.now = { key: `${play.id} ${play.key}`, seconds: (known ? known.seconds : 0) + 1 };
  if (memory.now.seconds % SAVE_EVERY === 1) keep({});
}

export function startPlays(playingNow, engineNow) {
  if (window.parent !== window) return;
  setInterval(() => {
    engine = engineNow();
    look(playingNow);
  }, LOOK_MS);
  addEventListener('pagehide', () => keep({}));
  addEventListener('online', send);
  followAccount(send);
  send();
}
