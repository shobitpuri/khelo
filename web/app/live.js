import { ask, followAccount, me } from './account.js';
import { socketUrl } from '../online/core.js';

/* A quiet line to the server for whoever is logged in: friends who come, and what is new. */

const PING_MS = 15000;
const FIRST_RETRY_MS = 2000;
const LONGEST_RETRY_MS = 60000;
const DOING_MS = 3000;

const followers = new Set();
let socket = null;
let retry = FIRST_RETRY_MS;
let retryTimer = 0;
let who = 0;
let doing = '';
let playing = () => null;
let around = [];

const say = message => socket && socket.readyState === 1 && socket.send(JSON.stringify(message));
const tell = message => followers.forEach(follower => follower(message));

/* { t: 'notice', notice }, { t: 'came', person } or { t: 'around' } when the friends who are online change. */
export const followLive = follower => followers.add(follower);
export const friendsAround = () => around;

async function askAround() {
  const answer = await ask('/online').catch(() => null);
  if (!answer || !me()) return;
  around = answer.friends;
  tell({ t: 'around' });
}

function hear({ t, came, notice }) {
  if (t === 'here') {
    retry = FIRST_RETRY_MS;
    doing = '';
    sayDoing();
  }
  if (t === 'notice') tell({ t, notice });
  if (came) tell({ t: 'came', person: came });
  if (t === 'here' || t === 'around') askAround();
}

function open() {
  clearTimeout(retryTimer);
  if (socket || !me() || document.visibilityState !== 'visible') return;
  const mine = new WebSocket(socketUrl());
  socket = mine;
  who = me().id;
  mine.onopen = () => say({ t: 'hello', role: 'me' });
  mine.onmessage = event => mine === socket && hear(JSON.parse(event.data));
  mine.onclose = () => {
    if (mine !== socket) return;
    socket = null;
    retryTimer = setTimeout(open, retry);
    retry = Math.min(LONGEST_RETRY_MS, retry * 2);
  };
}

function shut() {
  const old = socket;
  socket = null;
  around = [];
  if (old) old.close();
}

function sayDoing() {
  const now = playing();
  const game = now && !now.over ? now.id : '';
  if (game === doing) return;
  doing = game;
  say({ t: 'doing', game });
}

export function startLive(playingNow) {
  playing = playingNow;
  open();
  followAccount(() => {
    if (who === (me() ? me().id : 0)) return;
    who = 0;
    shut();
    tell({ t: 'around' });
    open();
  });
  document.addEventListener('visibilitychange', open);
  addEventListener('online', open);
  setInterval(() => say({ t: 'ping', sent: Date.now() }), PING_MS);
  setInterval(() => socket && sayDoing(), DOING_MS);
}
