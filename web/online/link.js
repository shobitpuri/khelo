import { patch } from '../engine/patch.js';

/*
 * One device's line to its room. It notices silence, opens a new line next to the old one,
 * asks for what it missed, and sends every numbered message until the room has counted it.
 */

const PING_MS = 700;
const CHECK_MS = 250;
const SILENT_MS = 1500;
const NEXT_TRY_MS = 1200;
const MOST_TRIES = 4;
const TELL_PEOPLE_MS = 1000;
const FIRST_RETRY_MS = 150;
const LONGEST_RETRY_MS = 2500;
const ELSEWHERE = 4001;

const newPage = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function createClock() {
  let best = Infinity;
  let ahead = 0;
  let trip = 0;
  return {
    now: () => Date.now() + ahead,
    trip: () => trip,
    heard({ now, sent }) {
      trip = Date.now() - sent;
      best *= 1.02;
      if (trip > best) return;
      best = trip;
      ahead = now + trip / 2 - Date.now();
    }
  };
}

export function createLink({ url, hello, onState, onEvent = () => {}, onLost = () => {}, asleep = () => false }) {
  const page = newPage();
  const clock = createClock();
  let line = null;
  let tries = [];
  let state = null;
  let k = 0;
  let n = 0;
  let pending = [];
  let retry = FIRST_RETRY_MS;
  let retryTimer = 0;
  let heardAt = Date.now();
  let pingedAt = 0;
  let lostSince = 0;
  let told = false;
  let stopped = false;

  /* ---------- lines ---------- */

  function post(to, message) {
    if (to && to.socket.readyState === 1) to.socket.send(JSON.stringify(message));
  }

  function drop(old) {
    if (!old) return;
    old.dropped = true;
    old.socket.close();
  }

  function openLine() {
    clearTimeout(retryTimer);
    if (tries.length >= MOST_TRIES) drop(tries.shift());
    const socket = new WebSocket(url);
    const fresh = { socket, since: Date.now(), dropped: false };
    tries.push(fresh);
    socket.onopen = () => post(fresh, { ...hello(), t: 'hello', page, k });
    socket.onmessage = event => read(fresh, JSON.parse(event.data));
    socket.onclose = event => closed(fresh, event.code);
    socket.onerror = () => {};
  }

  function closed(old, code) {
    if (old.dropped || stopped) return;
    if (code === ELSEWHERE) {
      stop();
      onEvent({ t: 'elsewhere' });
      return;
    }
    if (old === line) {
      line = null;
      lostSince = lostSince || Date.now();
    }
    tries = tries.filter(other => other !== old);
    if (line || tries.length) return;
    retryTimer = setTimeout(openLine, retry);
    retry = Math.min(LONGEST_RETRY_MS, retry * 2);
  }

  /* The first line that gets an answer from the room wins. */
  function settle(winner) {
    if (line && line !== winner) drop(line);
    line = winner;
    tries.filter(other => other !== winner).forEach(drop);
    tries = [];
    retry = FIRST_RETRY_MS;
    pending.forEach(message => post(line, message));
    lostSince = 0;
    tellLost();
  }

  /* ---------- hearing ---------- */

  function take(next, message) {
    state = next;
    k = message.k;
    n = Math.max(n, state.done || 0);
    pending = pending.filter(waiting => waiting.n > (state.done || 0));
    onState(state, message);
  }

  function read(from, message) {
    if (from.dropped) return;
    if (from === line || !line) heardAt = Date.now();
    if (message.now && message.sent) clock.heard(message);
    if (message.t === 'full') {
      take(message.state, { ...message, steps: [], fresh: true });
      settle(from);
    } else if (message.t === 'back') {
      settle(from);
    } else if (message.t === 'up') {
      if (message.k <= k) return;
      if (message.k > k + 1) openLine();
      else take(patch(state, message.p), message);
    } else if (message.t !== 'pong') {
      if (message.t === 'error') stop();
      onEvent(message);
    }
  }

  /* ---------- watching over the line ---------- */

  function tellLost() {
    const lost = !!lostSince && Date.now() - lostSince > TELL_PEOPLE_MS;
    if (lost === told) return;
    told = lost;
    onLost(lost);
  }

  function check() {
    if (stopped || asleep()) return;
    const now = Date.now();
    if (line && now - pingedAt >= PING_MS) {
      pingedAt = now;
      post(line, { t: 'ping', sent: now });
    }
    const silent = line && now - heardAt > SILENT_MS;
    if (silent) lostSince = lostSince || heardAt;
    const last = tries[tries.length - 1];
    if (last ? now - last.since > NEXT_TRY_MS : silent) openLine();
    tellLost();
  }

  const watching = setInterval(check, CHECK_MS);

  /* The app came back, or the network changed: don't trust the old line. */
  function wake() {
    if (stopped) return;
    if (line && Date.now() - heardAt < SILENT_MS) post(line, { t: 'ping', sent: Date.now() });
    else openLine();
  }

  function stop() {
    stopped = true;
    clearInterval(watching);
    clearTimeout(retryTimer);
    drop(line);
    tries.forEach(drop);
    line = null;
    tries = [];
  }

  openLine();

  return {
    clock,
    wake,
    stop,
    get state() { return state; },
    tell(message) {
      if (stopped || !state) return 0;
      n += 1;
      const numbered = { ...message, t: 'tell', n };
      pending.push(numbered);
      post(line, numbered);
      return n;
    },
    say: message => post(line, message),
    bye() {
      post(line, { t: 'bye' });
      stop();
    }
  };
}
