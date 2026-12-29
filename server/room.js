import crypto from 'node:crypto';
import { diff } from '../web/engine/patch.js';
import { createTable } from '../web/engine/table.js';
import { SPEEDS, isSpeed } from '../web/engine/speeds.js';
import { cpuName } from '../web/games/shared/people.js';
import { REACTIONS, RULES } from '../web/online/rules.js';
import { mayChoose, startProblem, withChoices } from './lobby.js';

/* One room: its people, its lobby, and the game they play. Every device is a window onto it. */

const REMEMBER = 40;
const BLINK_MS = 3000;
const SCREEN_BLINK_MS = 10000;
const REACT_GAP_MS = 350;
const EMPTY_GAME_MS = 45000;
const MOST_PEOPLE = 12;
const MOVING_MS = 15000;
const MOVED = 1012;
const COMES_BACK_MS = 20000;

const plain = value => JSON.parse(JSON.stringify(value));

export function createRoom({ code, engines, think, version = () => '', saved = null, onChange = () => {} }) {
  const key = saved ? saved.key : crypto.randomBytes(16).toString('hex');
  const people = [];
  const screens = new Map();
  const settings = { game: '', cpus: 0, level: 2, speed: 'slow', rules: {} };
  let phase = 'lobby';
  let playing = '';
  let round = 0;
  let seats = [];
  let table = null;
  let muted = false;
  let screenSeen = 0;
  let lastPid = 0;
  let lastActive = Date.now();
  let emptyTimer = 0;

  /* ---------- who is here ---------- */

  const present = () => people.filter(person => person.online && !person.watch);
  const host = () => present()[0] || null;
  const humansFor = game => (game ? present().slice(0, RULES[game].max) : present());
  const problem = () => startProblem(settings.game, humansFor(settings.game).length, settings.cpus);
  const hasScreen = () => [...screens.values()].some(window => window.socket) || Date.now() - screenSeen < SCREEN_BLINK_MS;
  const optionsOf = game => (game ? withChoices(engines[game].options || [], settings.rules[game]) : []);
  const seatOf = person => (person && table && table.state ? table.state.players.findIndex(player => player.id === person.pid) : -1);

  /* ---------- what one window shows ---------- */

  function gameFor(person) {
    const G = table.state;
    const seat = seatOf(person);
    return { id: playing, round, seat, view: { ...engines[playing].view(G, seat), at: G.at } };
  }

  function stateFor(person) {
    const leader = host();
    const seat = phase === 'game' ? seats.find(entry => person && entry.id === person.pid) : null;
    const state = {
      code,
      table: !hasScreen(),
      muted,
      phase,
      me: person ? person.pid : '',
      done: person ? person.done : 0,
      host: !!person && person === leader,
      hostName: leader ? leader.name : '',
      players: people.filter(entry => entry.online || (phase === 'game' && !entry.left)).map(entry => ({ id: entry.pid, name: entry.name, online: entry.online, watch: entry.watch, host: entry === leader })),
      settings: { game: settings.game, cpus: settings.cpus, level: settings.level, speed: settings.speed },
      rule: settings.game ? RULES[settings.game] : null,
      options: phase === 'lobby' ? optionsOf(settings.game) : [],
      games: Object.keys(engines),
      humans: humansFor(settings.game).length,
      problem: problem()
    };
    if (phase !== 'game') return state;
    state.playing = playing;
    state.seated = !!seat;
    state.cpuPlaying = !!(seat && seat.cpuFor);
    state.over = engines[playing].turnOf(table.state) < 0;
    state.game = gameFor(person);
    state.seats = seats.filter(entry => !entry.cpu).map(entry => {
      const owner = people.find(someone => someone.pid === entry.id);
      return { id: entry.id, name: entry.name, online: !!(owner && owner.online), cpuFor: entry.cpuFor };
    });
    return state;
  }

  /* ---------- telling the windows ---------- */

  const windows = () => [...people.filter(person => !person.left).map(person => [person.window, person]), ...[...screens.values()].map(window => [window, null])];

  function post(window, message) {
    if (window.socket) window.socket.post(message);
  }

  function update(window, person, steps, cause) {
    const next = plain(stateFor(person));
    const change = diff(window.state, next);
    const seat = seatOf(person);
    const seen = steps.filter(step => step.only === undefined || step.only === seat);
    if (change === undefined && !seen.length) return;
    window.state = next;
    window.k += 1;
    const message = { t: 'up', k: window.k, p: change === undefined ? null : change, steps: seen };
    if (cause.seat !== undefined && cause.seat === seat && cause.n) message.mine = cause.n;
    if (cause.fresh) message.fresh = true;
    if (cause.hurry > 1) message.hurry = cause.hurry;
    window.log = [...window.log, message].slice(-REMEMBER);
    post(window, message);
  }

  function tell(steps = [], cause = {}) {
    lastActive = Date.now();
    for (const [window, person] of windows()) if (window.k) update(window, person, steps, cause);
    onChange();
  }

  /* A window that comes back gets what it missed, or everything when that is too much. */
  function open(window, person, socket, { page, k }) {
    const missed = window.log.filter(message => message.k > k);
    const known = window.page === page && k > 0 && k <= window.k && missed.length === window.k - k;
    window.page = page;
    window.socket = socket;
    if (known) {
      post(window, { t: 'back', k, now: Date.now() });
      missed.forEach(message => post(window, message));
      return;
    }
    window.k += 1;
    window.log = [];
    window.state = plain(stateFor(person));
    post(window, { t: 'full', k: window.k, state: window.state, v: version(), now: Date.now() });
  }

  const newWindow = () => ({ socket: null, page: '', k: 0, state: null, log: [] });

  /* ---------- coming and going ---------- */

  function enter(socket, { id, name, watch, page, k = 0 }) {
    let person = people.find(entry => entry.id === id);
    if (!person) {
      if (people.filter(entry => !entry.left).length >= MOST_PEOPLE) return null;
      lastPid += 1;
      person = { id, pid: 'p' + lastPid, name, watch, online: false, left: false, done: 0, away: 0, lastReact: 0, window: newWindow() };
      people.push(person);
    }
    clearTimeout(person.away);
    clearTimeout(person.givenUp);
    const { window } = person;
    if (window.socket && window.socket !== socket) window.socket.replaced(window.page !== page);
    const news = !person.online || person.name !== name || person.watch !== watch;
    Object.assign(person, { name, watch, online: true, left: false });
    if (news && phase === 'lobby') fitCpus();
    open(window, person, socket, { page, k });
    if (news) tell();
    return person;
  }

  function leave(person, socket) {
    if (person.window.socket !== socket) return;
    person.window.socket = null;
    clearTimeout(person.away);
    person.away = setTimeout(() => goOffline(person), BLINK_MS);
  }

  /* Nobody left to play: the next people find a lobby. */
  function endIfEmpty() {
    if (phase !== 'game' || people.some(person => person.online)) return;
    backToLobby();
    tell();
  }

  function goOffline(person) {
    clearTimeout(person.away);
    person.window.socket = null;
    person.online = false;
    person.goneAt = Date.now();
    clearTimeout(person.givenUp);
    person.givenUp = setTimeout(dontWait, COMES_BACK_MS + 50);
    clearTimeout(emptyTimer);
    emptyTimer = setTimeout(endIfEmpty, EMPTY_GAME_MS);
    if (phase === 'lobby') fitCpus();
    tell();
  }

  function sayGoodbye(person) {
    person.left = phase === 'lobby';
    person.window = newWindow();
    goOffline(person);
    person.goneAt = 0;
    dontWait();
  }

  function enterScreen(socket, { id, page, k = 0 }) {
    const window = screens.get(id) || newWindow();
    screens.set(id, window);
    open(window, null, socket, { page, k });
    tell();
  }

  function leaveScreen(id, socket) {
    const window = screens.get(id);
    if (!window || window.socket !== socket) return;
    window.socket = null;
    screenSeen = Date.now();
    setTimeout(tell, SCREEN_BLINK_MS + 50);
  }

  function closeScreen(id) {
    screens.delete(id);
    screenSeen = 0;
    tell();
  }

  /* ---------- the lobby ---------- */

  function fitCpus() {
    const { game } = settings;
    if (!game) return;
    const room = RULES[game].people ? 0 : RULES[game].max - humansFor(game).length;
    settings.cpus = Math.max(0, Math.min(settings.cpus, room));
  }

  function startGame() {
    if (problem()) return;
    const humans = humansFor(settings.game);
    const first = round % humans.length;
    const order = [...humans.slice(first), ...humans.slice(0, first)];
    seats = order.map(person => ({ id: person.pid, name: person.name, cpu: false, cpuFor: false }));
    for (let k = 1; k <= settings.cpus; k++) seats.push({ id: 'cpu' + k, name: cpuName(k), cpu: true, cpuFor: false });
    round += 1;
    phase = 'game';
    const again = playing === settings.game && table;
    if (!again) openTable(settings.game);
    const rules = Object.fromEntries(optionsOf(playing).map(({ key: name, value }) => [name, value]));
    table.start({ players: seats.map(({ id, name, cpu }) => ({ id, name, cpu })), level: settings.level, rules, online: true });
  }

  function openTable(game, state = null) {
    if (table) table.stop();
    playing = game;
    table = createTable({
      engine: engines[game],
      state,
      pace: () => SPEEDS[settings.speed].pace,
      hurry: () => SPEEDS[settings.speed].hurry,
      think: (G, seat) => think(game, G, seat),
      onChange: ({ steps, seat, n, fresh, hurry }) => tell(steps, { seat, n, fresh, hurry })
    });
  }

  function backToLobby() {
    if (table) table.stop();
    phase = 'lobby';
    seats = [];
    people.filter(person => !person.online).forEach(person => { person.left = true; });
    fitCpus();
  }

  function letCpuPlay(pid, on) {
    const seat = seats.find(entry => entry.id === pid && !entry.cpu);
    if (!seat || seat.cpuFor === on) return;
    seat.cpuFor = on;
    table.setCpu(table.state.players.findIndex(player => player.id === pid), on);
  }

  /* When only people who are gone still have to finish, their turn is over. */
  function dontWait() {
    const { waitingFor } = phase === 'game' ? engines[playing] : {};
    if (!waitingFor) return;
    const busy = waitingFor(table.state).map(seat => people.find(person => person.pid === table.state.players[seat].id));
    const isGone = person => !person.online && Date.now() - person.goneAt >= COMES_BACK_MS;
    if (!present().length || !busy.length || !busy.every(isGone)) return;
    busy.forEach(person => letCpuPlay(person.pid, true));
    tell();
  }

  const COMMANDS = {
    game({ game }) {
      if (phase !== 'lobby' || !engines[game]) return;
      settings.game = game;
      fitCpus();
    },
    cpus({ count }) {
      if (phase !== 'lobby' || !settings.game || !Number.isInteger(count)) return;
      settings.cpus = Math.max(0, count);
      fitCpus();
    },
    level({ level }) {
      if ([1, 2, 3].includes(level)) settings.level = level;
    },
    speed({ speed }) {
      if (!isSpeed(speed)) return;
      settings.speed = speed;
      if (phase === 'game') table.resume();
    },
    rule({ key: name, value }) {
      const { game } = settings;
      if (phase !== 'lobby' || !game) return;
      if (!mayChoose(optionsOf(game).find(option => option.key === name), value)) return;
      settings.rules[game] = { ...settings.rules[game], [name]: value };
    },
    mute() {
      muted = !muted;
    },
    start() {
      if (phase === 'lobby') startGame();
    },
    again() {
      if (phase !== 'game') return;
      if (problem()) backToLobby();
      else startGame();
    },
    lobby: backToLobby,
    cpuFor({ id }) {
      if (phase === 'game') letCpuPlay(id, true);
    }
  };

  /* ---------- what people do ---------- */

  function act(person, { n, act: action, at, mine, round: meantRound }) {
    const seat = seatOf(person);
    const fine = phase === 'game' && meantRound === round && seat >= 0 && Number.isInteger(at) && table.act(seat, action, { at, mine, n });
    if (!fine) post(person.window, { t: 'no', n });
  }

  /* Numbered messages count once, however often they arrive. */
  function hear(person, message) {
    if (!Number.isInteger(message.n) || message.n <= person.done) return;
    person.done = message.n;
    if (message.c === 'act') act(person, message);
    if (message.c === 'act') dontWait();
    if (message.c === 'watch') person.watch = !!message.on;
    if (message.c === 'watch' && phase === 'lobby') fitCpus();
    if (message.c === 'reclaim' && phase === 'game') letCpuPlay(person.pid, false);
    if (message.c === 'host' && person === host() && Object.hasOwn(COMMANDS, message.cmd)) COMMANDS[message.cmd](message);
    tell();
  }

  /* ---------- moving to another server ---------- */

  const versionOf = game => engines[game].version || 1;

  function snapshot() {
    return {
      key,
      settings,
      phase,
      playing,
      round,
      seats,
      muted,
      lastPid,
      people: people.map(({ id, pid, name, watch, online, left, done }) => ({ id, pid, name, watch, online, left, done })),
      screens: [...screens.keys()],
      game: table && table.state,
      version: playing ? versionOf(playing) : 0
    };
  }

  /* Everyone keeps their place, and gets a while to come back. */
  function moveIn({ people: before, screens: windowsBefore, game, version: savedBy, ...rest }) {
    Object.assign(settings, rest.settings);
    if (!isSpeed(settings.speed)) settings.speed = 'slow';
    if (!engines[settings.game]) settings.game = '';
    ({ round, muted, lastPid } = rest);
    for (const entry of before) {
      const person = { ...entry, away: 0, givenUp: 0, goneAt: 0, lastReact: 0, window: newWindow() };
      if (person.online) person.away = setTimeout(() => goOffline(person), MOVING_MS);
      people.push(person);
    }
    windowsBefore.forEach(id => screens.set(id, newWindow()));
    if (windowsBefore.length) screenSeen = Date.now() + MOVING_MS - SCREEN_BLINK_MS;
    if (rest.phase !== 'game' || !engines[rest.playing] || savedBy !== versionOf(rest.playing)) return;
    ({ phase, seats } = rest);
    openTable(rest.playing, game);
    table.resume();
  }

  if (saved) moveIn(saved);

  function react(person, i) {
    if (!REACTIONS[i] || Date.now() - person.lastReact < REACT_GAP_MS) return;
    person.lastReact = Date.now();
    for (const [window, other] of windows()) if (other !== person) post(window, { t: 'react', i, name: person.name });
  }

  return {
    code,
    key,
    enter,
    leave,
    sayGoodbye,
    enterScreen,
    leaveScreen,
    closeScreen,
    hear,
    react,
    get table() { return table; },
    snapshot,
    connected: () => windows().some(([window]) => window.socket),
    get lastActive() { return lastActive; },
    close() {
      if (table) table.stop();
      clearTimeout(emptyTimer);
      people.forEach(person => {
        clearTimeout(person.away);
        clearTimeout(person.givenUp);
      });
    },
    /* Everyone finds the room again on its new server. */
    moveOut() {
      this.close();
      for (const [window] of windows()) if (window.socket) window.socket.close(MOVED);
    }
  };
}
