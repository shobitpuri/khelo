import crypto from 'node:crypto';
import { placesOf, resultOf } from '../web/engine/glance.js';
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
const MOST_SECONDS = 12 * 60 * 60;

const plain = value => JSON.parse(JSON.stringify(value));

export function createRoom({ code, engines, think, version = () => '', saved = null, people: accounts = null, findKeep = async () => null, onChange = () => {} }) {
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
  /* For accounts: the last game that was counted, and a game that goes on another day. */
  let counted = 0;
  let keepId = '';
  let spent = 0;
  let since = 0;
  let waiting = null;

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
    state.mayKeep = state.host && mayKeep();
    if (waiting) state.waiting = { game: waiting.game, seats: waiting.seats.map(({ id, name, cpu, account }) => ({ id, name, cpu, here: isHere(id), free: !cpu && !account && !ownerOf(id) })) };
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

  /* ---------- who sits where, on another day too ---------- */

  const mark = id => crypto.createHash('sha256').update(id).digest('hex').slice(0, 24);
  const ownerOf = pid => people.find(person => person.pid === pid && !person.left);
  const isHere = pid => !!ownerOf(pid) && ownerOf(pid).online;
  const sameName = (one, other) => one.trim().toLowerCase() === other.trim().toLowerCase();

  /* My seat from another day: by account, then by device, then guests by name. */
  function claim(person) {
    const free = (waiting ? waiting.seats : seats).filter(({ id, cpu, mark: known }) => !cpu && known && !ownerOf(id));
    const seat = free.find(({ account }) => account && account === person.account)
      || free.find(entry => entry.mark === mark(person.id))
      || free.find(({ account, name }) => !account && sameName(name, person.name));
    if (seat) person.pid = seat.id;
  }

  function sit(person, pid) {
    const seat = waiting && waiting.seats.find(({ id }) => id === pid);
    if (seat && !seat.cpu && !seat.account && !ownerOf(pid)) person.pid = pid;
  }

  /* ---------- coming and going ---------- */

  function enter(socket, { id, name, watch, page, k = 0, account = null, guest = false }) {
    let person = people.find(entry => entry.id === id);
    if (!person && account) {
      person = people.find(entry => entry.account === account.id && !entry.online && !entry.left);
      if (person) person.id = id;
    }
    if (!person) {
      if (people.filter(entry => !entry.left).length >= MOST_PEOPLE) return null;
      lastPid += 1;
      person = { id, pid: 'p' + lastPid, name, watch, online: false, left: false, done: 0, away: 0, lastReact: 0, account: account ? account.id : 0, window: newWindow() };
      claim(person);
      people.push(person);
    }
    if (person.left && ownerOf(person.pid)) {
      lastPid += 1;
      person.pid = 'p' + lastPid;
      claim(person);
    }
    if (account || guest) person.account = account ? account.id : 0;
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
    if (keepId) accounts.onKeepAt(keepId, '');
    keepId = '';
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
    if (!people.some(entry => entry.online)) everyoneLeft();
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
    forgetKeep();
    waiting = null;
    spent = 0;
    since = Date.now();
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
      onChange({ steps, seat, n, fresh, hurry }) {
        tell(steps, { seat, n, fresh, hurry });
        countEnd();
      }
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

  /* ---------- for accounts: games that end, and games that go on another day ---------- */

  const isOver = () => engines[playing].turnOf(table.state) < 0;
  const secondsPlayed = () => Math.min(MOST_SECONDS, Math.round((spent + Date.now() - since) / 1000));
  const accountOf = pid => (ownerOf(pid) ? ownerOf(pid).account || 0 : 0);
  const mayKeep = () => phase === 'game' && !isOver() && seats.some(({ id, cpu }) => !cpu && accountOf(id));

  function countEnd() {
    if (!accounts || phase !== 'game' || counted === round || !isOver()) return;
    counted = round;
    forgetKeep();
    try {
      tellEnd(placesOf(playing, table.state));
    } catch (error) {
      console.error('a result was lost:', playing, error);
    }
  }

  function tellEnd(places) {
    accounts.onEnd({
      room: key,
      round,
      game: playing,
      seconds: secondsPlayed(),
      level: settings.level,
      seats: seats.map(({ id, name, cpu, cpuFor }, k) => ({ account: accountOf(id), name, cpu, left: cpuFor, place: places[k], result: resultOf(places, k) }))
    });
  }

  function forgetKeep() {
    if (keepId) accounts.onKeepGone(keepId);
    keepId = '';
  }

  function keepGame() {
    keepId = keepId || crypto.randomUUID();
    const { level, speed, rules } = settings;
    return accounts.onKeep({
      id: keepId,
      game: playing,
      version: versionOf(playing),
      code,
      state: plain({ G: table.kept, spent: spent + Date.now() - since, level, speed, rules: rules[playing] || {} }),
      seats: seats.map(({ id, name, cpu, account, mark: known }) => ({ id, name, cpu, account: accountOf(id) || account || 0, mark: ownerOf(id) ? mark(ownerOf(id).id) : known || '' }))
    });
  }

  function everyoneLeft() {
    if (waiting) stopWaiting();
    if (accounts && mayKeep()) keepGame();
  }

  /* The host stops for today. */
  async function keepForLater(leader) {
    if (!accounts || !mayKeep()) return;
    const id = keepId;
    const kept = await keepGame();
    if (phase !== 'game' || (id && id !== keepId)) return;
    if (!kept) {
      post(leader.window, { t: 'kept', how: 'failed' });
      return;
    }
    accounts.onKeepAt(keepId, '');
    keepId = '';
    backToLobby();
    for (const [window] of windows()) post(window, { t: 'kept', how: 'kept' });
    tell();
  }

  /* A game from another day: its people gather, then the host goes on. */
  async function bringBack(leader, id) {
    if (!accounts || phase !== 'lobby') return;
    const kept = await findKeep(present().map(({ account }) => account).filter(Boolean), String(id), code);
    if (phase !== 'lobby' || leader !== host()) return;
    const say = (how, more = {}) => post(leader.window, { t: 'kept', how, ...more });
    if (!kept) return say('gone');
    if (kept.live) return say('live', { code: kept.live });
    if (!engines[kept.game] || kept.version !== versionOf(kept.game)) return say('old');
    if (waiting) stopWaiting();
    waiting = { id: kept.id, game: kept.game, seats: kept.seats, state: kept.state };
    settings.game = kept.game;
    fitCpus();
    lastPid = Math.max(lastPid, ...kept.seats.map(seat => Number(seat.id.slice(1)) || 0));
    people.forEach(person => {
      lastPid += 1;
      person.pid = 'p' + lastPid;
    });
    [...present(), ...people.filter(person => !person.left && !person.online)].forEach(claim);
    accounts.onKeepAt(kept.id, code, [leader.account, ...present().map(({ account }) => account)].filter(Boolean));
    tell();
    return undefined;
  }

  function stopWaiting() {
    accounts.onKeepAt(waiting.id, '');
    waiting = null;
  }

  /* Whoever isn't here is played by the CPU, and can take the seat back. */
  function goOn() {
    if (!waiting || !waiting.seats.some(({ id }) => isHere(id))) return;
    const { state } = waiting;
    keepId = waiting.id;
    seats = waiting.seats.map((seat, k) => ({ ...seat, cpuFor: !seat.cpu && !!state.G.players[k].cpu }));
    settings.level = state.level;
    settings.speed = isSpeed(state.speed) ? state.speed : 'slow';
    settings.rules[waiting.game] = state.rules;
    spent = state.spent;
    since = Date.now();
    round += 1;
    phase = 'game';
    openTable(waiting.game);
    waiting = null;
    table.restore(state.G);
    seats.filter(({ cpu }) => !cpu).forEach(({ id }) => letCpuPlay(id, !isHere(id)));
    table.resume();
  }

  const COMMANDS = {
    later: (message, leader) => { keepForLater(leader); },
    bringBack: ({ id }, leader) => { bringBack(leader, id); },
    goOn() {
      if (phase === 'lobby') goOn();
    },
    game({ game }) {
      if (phase !== 'lobby' || !engines[game]) return;
      if (waiting) stopWaiting();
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
      if (phase === 'lobby' && !waiting) startGame();
    },
    again() {
      if (phase !== 'game') return;
      if (problem()) COMMANDS.lobby();
      else startGame();
    },
    lobby() {
      forgetKeep();
      if (waiting) stopWaiting();
      backToLobby();
    },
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
    if (message.c === 'sit') sit(person, message.id);
    if (message.c === 'reclaim' && phase === 'game') letCpuPlay(person.pid, false);
    if (message.c === 'host' && person === host() && Object.hasOwn(COMMANDS, message.cmd)) COMMANDS[message.cmd](message, person);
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
      people: people.map(({ id, pid, name, watch, online, left, done, account }) => ({ id, pid, name, watch, online, left, done, account })),
      accounts: { counted, keepId, spent, since, waiting },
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
    ({ counted = 0, keepId = '', spent = 0, since = Date.now(), waiting = null } = rest.accounts || {});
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
    recognise(person, account) {
      person.account = account;
      if (waiting && !waiting.seats.some(({ id }) => id === person.pid)) claim(person);
      tell();
    },
    hasKeep: id => (phase === 'game' && keepId === id) || (!!waiting && waiting.id === id),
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
