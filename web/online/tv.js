import { GAMES } from '../app/registry.js';
import { hideLoading, showLoading } from '../app/splash.js';
import { setCpuSpeed } from '../games/shared/pace.js';
import { $o, REACTIONS, RULES, SEAT_COLORS, TV_KEY, app, createLink, esc, joinUrl, qrSvg, readJson, show, tvEl, writeJson } from './core.js';
import { leave } from './routing.js';

/* ---------- big picture screen ---------- */

export const EMPTY_ROOM_MS = 45000;

const storeKey = () => (tv.table ? TV_KEY + '-table' : TV_KEY);

export const tv = {
  table: false,
  seen: {},
  link: null,
  code: '',
  key: '',
  players: [],
  settings: { game: '', cpus: 0, level: 2, speed: 'slow', rules: {} },
  phase: 'lobby',
  playing: '',
  round: 0,
  seats: [],
  instances: {},
  frame: null,
  frameReady: null,
  sent: {},
  lastReact: {},
  banners: [],
  bannerOn: false,
  syncTimer: 0,
  poll: 0,
  emptySince: 0,
  lock: null
};

export function saveTv() {
  writeJson(storeKey(), { code: tv.code, key: tv.key, settings: tv.settings, phase: tv.phase, playing: tv.playing, round: tv.round, seats: tv.seats, players: tv.players.map(p => ({ id: p.id, name: p.name, watch: !!p.watch })) });
}

export function hostId() {
  const host = tv.players.find(p => p.online && !p.watch);
  return host ? host.id : '';
}

export function humansFor(game) {
  const online = tv.players.filter(p => p.online && !p.watch);
  return game ? online.slice(0, RULES[game].max) : online;
}

export function startProblem() {
  const game = tv.settings.game;
  if (!humansFor(game).length) return 'Waiting for someone to join.';
  if (!game) return 'Pick a game.';
  const rule = RULES[game];
  const title = GAMES[game].title;
  const total = humansFor(game).length + tv.settings.cpus;
  if (total < rule.min) return `${title} needs ${rule.min} players. Add a CPU player or wait for a friend.`;
  if (total > rule.max) return `${title} takes at most ${rule.max} players.`;
  if (rule.counts && !rule.counts.includes(total)) return `${title} is for ${rule.counts.join(', ')} players. You have ${total}.`;
  return '';
}

export function savedGame(id) {
  const saved = readJson(GAMES[id].key + '-online');
  return saved && saved.game;
}

export function gameOver() {
  if (tv.phase !== 'game') return false;
  const game = savedGame(tv.playing);
  return !!(game && (game.over || game.result));
}

/* The game runs inside a frame so it lays out for a 1600 x 900 screen and is zoomed to fill any TV. */

export function makeFrame() {
  const frame = document.createElement('iframe');
  frame.className = 'tvframe';
  frame.title = 'Game';
  frame.setAttribute('allow', 'autoplay');
  frame.src = location.pathname + '?frame';
  $o('tvGame').appendChild(frame);
  tv.frame = frame;
  tv.frameReady = new Promise(resolve => {
    frame.addEventListener('load', () => {
      const wait = () => (frame.contentWindow.khelo ? resolve() : setTimeout(wait, 50));
      wait();
    });
  });
  fitFrame();
}

export function fitFrame() {
  if (!tv.frame) return;
  const scale = Math.max(1, Math.min(innerWidth / 1600, innerHeight / 900));
  tv.frame.style.width = innerWidth / scale + 'px';
  tv.frame.style.height = innerHeight / scale + 'px';
  tv.frame.style.zoom = scale;
}

function frameGames() {
  return tv.frame.contentWindow.khelo;
}

export function gameLoaded(id) {
  return frameGames().isLoaded(id);
}

export function loadInFrame(id) {
  return frameGames().load(id);
}

export function ensureInstance(id) {
  if (tv.instances[id]) return tv.instances[id];
  const ctx = {
    active: () => app.mode === 'tv' && tv.phase === 'game' && tv.playing === id,
    home: () => {},
    online: {
      active: true,
      table: tv.table,
      changed: scheduleSync,
      event: e => { if (tv.phase === 'game' && tv.playing === id) queueBanner(e); },
      speak: text => { if (tv.phase === 'game' && tv.playing === id) speak(text); },
      adapter: null
    }
  };
  const host = tv.frame.contentWindow.khelo.mount(id, ctx);
  tv.instances[id] = { host, ctx };
  return tv.instances[id];
}

export function adapter() {
  return tv.instances[tv.playing] ? tv.instances[tv.playing].ctx.online.adapter : null;
}

export function optionsFor(game) {
  if (!game) return [];
  if (!gameLoaded(game)) {
    loadInFrame(game).then(() => {
      renderTv();
      scheduleSync();
    }, () => {});
    return [];
  }
  const options = ensureInstance(game).ctx.online.adapter.options || [];
  const chosen = tv.settings.rules[game] || {};
  return options.map(o => ({ ...o, value: o.key in chosen ? chosen[o.key] : o.value }));
}

export function showGame() {
  const inGame = tv.phase === 'game';
  for (const id in tv.instances) tv.instances[id].host.hidden = !(inGame && id === tv.playing);
  $o('tvLobby').hidden = inGame;
  $o('tvGame').hidden = !inGame;
  $o('tvExit').hidden = !inGame;
  $o('tvHud').hidden = !inGame;
  if (inGame) tv.instances[tv.playing].ctx.resume();
  renderTv();
}

export function startGame() {
  if (startProblem()) return;
  const game = tv.settings.game;
  if (!gameLoaded(game)) {
    startWhenLoaded(game);
    return;
  }
  const humans = humansFor(game);
  const turn = tv.round % humans.length;
  const order = humans.slice(turn).concat(humans.slice(0, turn));
  const seats = order.map(p => ({ id: p.id, name: p.name, cpu: false, cpuFor: false }));
  for (let k = 1; k <= tv.settings.cpus; k++) seats.push({ id: 'cpu' + k, name: 'CPU ' + k, cpu: true, cpuFor: false });
  tv.round += 1;
  tv.seats = seats;
  tv.playing = game;
  tv.phase = 'game';
  const rules = {};
  optionsFor(game).forEach(o => { rules[o.key] = o.value; });
  ensureInstance(game).ctx.online.adapter.start(seats.map(s => ({ id: s.id, name: s.name, cpu: s.cpu })), { level: tv.settings.level, rules });
  tv.banners = [];
  showGame();
  saveTv();
  scheduleSync();
}

function startWhenLoaded(game) {
  if (tv.starting) return;
  tv.starting = true;
  showLoading(GAMES[game].title, 200);
  loadInFrame(game)
    .then(() => {
      if (tv.phase === 'lobby' && tv.settings.game === game) startGame();
    })
    .catch(() => showNote(`Couldn't load ${GAMES[game].title}. Check the connection and start again.`))
    .finally(() => {
      tv.starting = false;
      hideLoading();
    });
}

export function backToLobby() {
  tv.phase = 'lobby';
  tv.players = tv.players.filter(p => p.online);
  tv.seats = [];
  showGame();
  saveTv();
  scheduleSync();
}

export function setCpuFor(id, on) {
  const seat = tv.seats.find(s => s.id === id && !s.cpu);
  const game = adapter();
  if (!seat || !game) return;
  seat.cpuFor = on;
  game.setCpu(id, on);
  saveTv();
  renderTv();
}

export function fitCpus(game) {
  const humans = humansFor(game).length;
  const rule = RULES[game];
  tv.settings.cpus = Math.max(0, Math.min(tv.settings.cpus, rule.max - humans));
  if (humans + tv.settings.cpus < rule.min) tv.settings.cpus = Math.max(0, rule.min - humans);
}

export function hostCommand(command) {
  const game = tv.settings.game;
  if (command.cmd === 'game' && tv.phase === 'lobby' && RULES[command.game]) {
    tv.settings.game = command.game;
    fitCpus(command.game);
    loadInFrame(command.game).catch(() => {});
  }
  if (command.cmd === 'cpus' && tv.phase === 'lobby' && game && Number.isInteger(command.n)) {
    tv.settings.cpus = Math.max(0, Math.min(command.n, RULES[game].max - humansFor(game).length));
  }
  if (command.cmd === 'level' && [1, 2, 3].includes(command.level)) tv.settings.level = command.level;
  if (command.cmd === 'speed' && ['slow', 'fast'].includes(command.speed)) {
    tv.settings.speed = command.speed;
    setCpuSpeed(command.speed);
  }
  if (command.cmd === 'rule' && tv.phase === 'lobby' && game) {
    const option = optionsFor(game).find(o => o.key === command.key);
    const allowed = option && (option.choices ? option.choices.some(c => c[1] === command.value) : typeof command.value === 'boolean');
    if (allowed) tv.settings.rules[game] = { ...(tv.settings.rules[game] || {}), [command.key]: command.value };
  }
  if (command.cmd === 'start' && tv.phase === 'lobby') startGame();
  if (command.cmd === 'again' && tv.phase === 'game') startGame();
  if (command.cmd === 'lobby') backToLobby();
  if (command.cmd === 'cpuFor' && tv.phase === 'game') setCpuFor(command.id, true);
  saveTv();
  renderTv();
}

export function handleUp(id, data) {
  const player = tv.players.find(p => p.id === id);
  if (!player || !data) return;
  if (data.t === 'act' && tv.phase === 'game' && data.act && typeof data.act === 'object') {
    const seat = tv.seats.find(s => s.id === id);
    if (seat && !seat.cpuFor) adapter().act(id, data.act);
  }
  if (data.t === 'react' && REACTIONS[data.i]) {
    const now = Date.now();
    if (now - (tv.lastReact[id] || 0) > 350) {
      tv.lastReact[id] = now;
      floatReaction(REACTIONS[data.i], player.name);
    }
  }
  if (data.t === 'reclaim' && tv.phase === 'game') setCpuFor(id, false);
  if (data.t === 'watch') {
    player.watch = !!data.on;
    if (tv.phase === 'lobby' && tv.settings.game) fitCpus(tv.settings.game);
    saveTv();
    renderTv();
  }
  if (data.t === 'host' && id === hostId()) hostCommand(data);
  scheduleSync();
}

export function tvMessage(m) {
  if (m.t === 'room') {
    const fresh = m.code !== tv.code;
    tv.code = m.code;
    tv.key = m.key;
    if (fresh) {
      tv.players = [];
      tv.phase = 'lobby';
      tv.seats = [];
    }
    for (const known of m.players || []) {
      let player = tv.players.find(p => p.id === known.id);
      if (!player) {
        player = { id: known.id, name: known.name };
        tv.players.push(player);
      }
      player.online = known.online;
    }
    tv.sent = {};
    hideNote();
    drawQr();
    doneLoading();
    if (tv.table && window.parent !== window) window.parent.postMessage({ khelo: 'room', code: tv.code }, location.origin);
    showGame();
    saveTv();
    scheduleSync();
  }
  if (m.t === 'join') {
    let player = tv.players.find(p => p.id === m.id);
    if (!player) {
      player = { id: m.id };
      tv.players.push(player);
    }
    player.name = m.name;
    player.online = true;
    if (tv.phase === 'lobby' && tv.settings.game) fitCpus(tv.settings.game);
    delete tv.sent[m.id];
    renderTv();
    saveTv();
    scheduleSync();
  }
  if (m.t === 'left') {
    const player = tv.players.find(p => p.id === m.id);
    if (player) player.online = false;
    delete tv.sent[m.id];
    renderTv();
    scheduleSync();
  }
  if (m.t === 'up') handleUp(m.id, m.data);
  if (m.t === 'closed') {
    showNote(m.code === 4000 ? 'This room is now open on another screen.' : 'Reconnecting to the game server…');
  }
}

function drawsOnPhones(game) {
  const instance = game && tv.instances[game];
  return !!(instance && instance.ctx.online.adapter && instance.ctx.online.adapter.snapshot);
}

export function phoneState(id) {
  const host = hostId();
  const seat = tv.seats.find(s => s.id === id);
  const game = tv.settings.game;
  const state = {
    code: tv.code,
    table: tv.table,
    phase: tv.phase,
    host: id === host,
    hostName: (tv.players.find(p => p.id === host) || {}).name || '',
    players: tv.players.filter(p => p.online || tv.phase === 'game').map(p => ({ name: p.name, online: !!p.online, host: p.id === host })),
    settings: { game, cpus: tv.settings.cpus, level: tv.settings.level, speed: tv.settings.speed },
    rule: game ? RULES[game] : null,
    options: tv.phase === 'lobby' ? optionsFor(game) : [],
    humans: humansFor(game).length,
    problem: startProblem(),
    preload: tv.phase === 'lobby' && drawsOnPhones(game) ? game : ''
  };
  if (tv.phase === 'game') {
    const current = adapter();
    state.playing = tv.playing;
    state.seated = !!seat;
    state.cpuPlaying = !!(seat && seat.cpuFor);
    state.over = gameOver();
    state.view = seat ? current.view(id) : null;
    if (!seat) {
      const view = current.view('');
      state.status = view ? view.status : '';
    }
    if (current.snapshot && (!current.tableOnly || tv.table)) state.mirror = { game: tv.playing, watch: !!(current.watchOnly || current.tableOnly), S: current.snapshot() };
    if (id === host) {
      state.seats = tv.seats.filter(s => !s.cpu).map(s => {
        const player = tv.players.find(p => p.id === s.id);
        return { id: s.id, name: s.name, online: !!(player && player.online), cpuFor: s.cpuFor };
      });
    }
  }
  return state;
}

export function sync() {
  tv.syncTimer = 0;
  if (app.mode !== 'tv' || !tv.link) return;
  for (const player of tv.players) {
    if (!player.online) continue;
    const json = JSON.stringify(phoneState(player.id));
    if (tv.sent[player.id] === json) continue;
    tv.sent[player.id] = json;
    tv.link.send({ t: 'to', id: player.id, data: { t: 'state', s: JSON.parse(json) } });
  }
  renderOffline();
}

export function scheduleSync() {
  if (!tv.syncTimer) tv.syncTimer = setTimeout(sync, 30);
}

export function checkEmpty() {
  if (app.mode !== 'tv') return;
  const someoneHere = tv.players.some(p => p.online);
  if (someoneHere || !tv.players.length) {
    if (tv.emptySince) hideNote();
    tv.emptySince = 0;
    return;
  }
  if (!tv.emptySince) tv.emptySince = Date.now();
  const left = Math.ceil((EMPTY_ROOM_MS - (Date.now() - tv.emptySince)) / 1000);
  if (left <= 0) {
    closeRoom();
    return;
  }
  showNote(`Everyone has left. Closing the room in ${left} s unless someone rejoins.`);
}

function doneLoading() {
  if (!tv.loading) return;
  tv.loading = false;
  hideLoading();
}

export function showNote(text) {
  doneLoading();
  $o('tvNote').hidden = false;
  $o('tvNote').textContent = text;
}

export function hideNote() {
  $o('tvNote').hidden = true;
}

export function drawQr() {
  if (!tv.code) return;
  const url = joinUrl(tv.code);
  $o('tvQr').innerHTML = qrSvg(url);
  $o('tvMiniQr').innerHTML = qrSvg(url);
  $o('tvCode').textContent = tv.code;
  $o('tvMiniCode').textContent = tv.code;
  $o('tvUrl').textContent = location.host;
}

export function renderTv() {
  if (app.mode !== 'tv') return;
  const game = tv.settings.game;
  const host = hostId();
  const hostPlayer = tv.players.find(p => p.id === host);
  if (game) {
    const rule = RULES[game];
    const art = document.querySelector(`#card-${game} .art`);
    const humans = humansFor(game).length;
    const seatsText = humans ? `${humans} ${humans === 1 ? 'player' : 'players'}${tv.settings.cpus ? ` + ${tv.settings.cpus} CPU` : ''}` : `${rule.min === rule.max ? rule.min : rule.min + ' to ' + rule.max} players`;
    $o('tvGameCard').innerHTML = `${art ? art.outerHTML : ''}<div><h1>${esc(GAMES[game].title)}</h1><p>${seatsText}</p></div>`;
  } else {
    $o('tvGameCard').innerHTML = `<div><h1>Big picture</h1><p>${hostPlayer ? `${esc(hostPlayer.name)} is picking a game` : 'The first person to join picks the game'}</p></div>`;
  }
  const problem = startProblem();
  let status;
  if (!hostPlayer && tv.players.some(p => p.online)) status = 'Everyone is watching. Someone needs to join to play.';
  else if (!hostPlayer) status = 'Scan the code to join. The first one in is the host.';
  else if (!game) status = `${hostPlayer.name} is the host and picks the game on their device.`;
  else if (problem) status = problem;
  else status = `Ready! ${hostPlayer.name} starts the game from their device.`;
  $o('tvStatus').textContent = status;
  const seated = humansFor(game).map(p => p.id);
  const shown = tv.phase === 'lobby' ? tv.players.filter(p => p.online) : tv.players;
  const items = shown.map((p, i) => {
    const classes = [p.online ? '' : 'off', p.online && !seated.includes(p.id) ? 'watch' : ''].join(' ');
    const tag = p.id === host ? ' 👑' : '';
    const note = !p.online ? '<small>offline</small>' : p.watch ? '<small>👀 watching</small>' : seated.includes(p.id) ? '' : '<small>watching</small>';
    const fresh = tv.seen[p.id] ? '' : ' fresh';
    tv.seen[p.id] = true;
    return `<li class="${classes}${fresh}" style="--c:${SEAT_COLORS[i % SEAT_COLORS.length]}"><i></i>${esc(p.name)}${tag}${note}</li>`;
  });
  if (!shown.length) items.push('<li class="empty">Nobody here yet</li>');
  showPlayers(items.join(''));
  renderOffline();
}

function showPlayers(html) {
  const list = $o('tvPlayers');
  const same = html.replaceAll(' fresh', '');
  if (list.dataset.html === same) return;
  list.dataset.html = same;
  list.innerHTML = html;
}

export function renderOffline() {
  if (tv.phase !== 'game') {
    $o('tvOffline').hidden = true;
    return;
  }
  const missing = tv.seats.filter(s => !s.cpu && !s.cpuFor && !(tv.players.find(p => p.id === s.id) || {}).online);
  $o('tvOffline').hidden = !missing.length;
  $o('tvOffline').innerHTML = missing.map(s => `<span>📵 ${esc(s.name)} is offline</span>`).join('');
}

/* ---------- big moments ---------- */

export let audio = null;

export function fanfare(win) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const notes = win ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
    notes.forEach((freq, k) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const at = audio.currentTime + k * (win ? 0.13 : 0.08);
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + (win ? 0.3 : 0.18));
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + 0.35);
    });
  } catch (e) {}
}

export function speak(text) {
  if (tv.table) return;
  try {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.rate = 0.95;
    speechSynthesis.speak(line);
  } catch (e) {}
}

export function queueBanner(event) {
  if (app.mode !== 'tv' || !event) return;
  tv.banners.push(event);
  if (tv.banners.length > 4) tv.banners.splice(tv.banners.findIndex(b => !b.win), 1);
  if (tv.link) tv.link.send({ t: 'all', data: { t: 'event', big: event.big, text: event.text, color: event.color, ids: event.ids || [] } });
  if (!tv.bannerOn) nextBanner();
}

export function nextBanner() {
  const event = tv.banners.shift();
  const banner = $o('tvBanner');
  if (!event) {
    tv.bannerOn = false;
    return;
  }
  tv.bannerOn = true;
  $o('tvBig').textContent = event.big;
  $o('tvText').textContent = event.text || '';
  banner.style.setProperty('--c', event.color || '#8b45c7');
  banner.classList.toggle('win', !!event.win);
  banner.classList.remove('out');
  banner.hidden = false;
  tvEl.classList.remove('shake');
  void tvEl.offsetWidth;
  tvEl.classList.add('shake');
  fanfare(event.win);
  setTimeout(() => {
    banner.classList.add('out');
    setTimeout(() => {
      banner.hidden = true;
      nextBanner();
    }, 340);
  }, event.win ? 3600 : 2100);
}

export function floatReaction(emoji, name) {
  const box = $o('tvReacts');
  if (box.childElementCount > 30) return;
  const el = document.createElement('div');
  el.className = 'tvreact';
  el.style.left = (6 + Math.random() * 84) + '%';
  el.style.setProperty('--dx', (Math.random() * 16 - 8) + 'vw');
  el.innerHTML = `<b>${emoji}</b><small>${esc(name)}</small>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3300);
}

export async function keepAwake() {
  try {
    if (app.mode === 'tv' && navigator.wakeLock && document.visibilityState === 'visible') tv.lock = await navigator.wakeLock.request('screen');
  } catch (e) {}
}

/* ---------- open and close ---------- */

function restoreSaved() {
  const saved = readJson(storeKey());
  if (!saved || !saved.code) return;
  Object.assign(tv, { code: saved.code, key: saved.key, settings: { ...tv.settings, ...saved.settings, rules: saved.settings.rules || {} }, phase: saved.phase, playing: saved.playing, round: saved.round || 0, seats: saved.seats || [] });
  tv.players = (saved.players || []).map(p => ({ id: p.id, name: p.name, watch: !!p.watch, online: false }));
}

async function resumeSavedGame() {
  if (tv.phase !== 'game') return;
  if (!GAMES[tv.playing] || !savedGame(tv.playing)) {
    tv.phase = 'lobby';
    return;
  }
  try {
    await loadInFrame(tv.playing);
    ensureInstance(tv.playing);
  } catch (e) {
    tv.phase = 'lobby';
  }
}

export async function startTv() {
  tv.table = new URLSearchParams(location.search).has('table');
  if (tv.table) window.closeTable = stopTv;
  show('tv');
  tv.loading = true;
  showLoading('Big picture');
  setTimeout(doneLoading, 10000);
  restoreSaved();
  setCpuSpeed(tv.settings.speed);
  const resumeAs = tv.phase;
  tv.phase = 'lobby';
  showGame();
  if (!tv.frame) makeFrame();
  await tv.frameReady;
  if (app.mode !== 'tv') return;
  tv.phase = resumeAs;
  await resumeSavedGame();
  if (app.mode !== 'tv') return;
  showGame();
  drawQr();
  tv.link = createLink(() => ({ t: 'host', code: tv.code, key: tv.key }), tvMessage);
  tv.poll = setInterval(() => {
    sync();
    checkEmpty();
  }, 500);
  keepAwake();
}

export function stopTv() {
  if (tv.link) {
    tv.link.send({ t: 'close' });
    tv.link.stop();
  }
  tv.link = null;
  clearInterval(tv.poll);
  tv.phase = 'lobby';
  tv.emptySince = 0;
  for (const id in tv.instances) tv.instances[id].host.hidden = true;
  writeJson(storeKey(), null);
  Object.assign(tv, { code: '', key: '', players: [], seats: [], playing: '', settings: { game: '', cpus: 0, level: 2, speed: 'slow', rules: {} } });
  hideNote();
  doneLoading();
  $o('tvConfirm').hidden = true;
  ['tvCode', 'tvMiniCode', 'tvQr', 'tvMiniQr'].forEach(id => { $o(id).textContent = ''; });
  try {
    if (tv.lock) tv.lock.release();
  } catch (e) {}
}

export function closeRoom() {
  stopTv();
  leave();
}

export function askClose() {
  $o('tvConfirm').hidden = false;
  $o('tvConfirmYes').focus();
}

$o('tvClose').addEventListener('click', askClose);
$o('tvExit').addEventListener('click', askClose);
$o('tvConfirmYes').addEventListener('click', closeRoom);
$o('tvConfirmNo').addEventListener('click', () => { $o('tvConfirm').hidden = true; });
addEventListener('resize', fitFrame);
addEventListener('keydown', e => {
  if (app.mode === 'tv' && e.key === 'Escape') {
    if ($o('tvConfirm').hidden) askClose();
    else $o('tvConfirm').hidden = true;
  }
});
tvEl.addEventListener('pointermove', () => {
  tvEl.classList.add('awake');
  clearTimeout(tv.awakeTimer);
  tv.awakeTimer = setTimeout(() => tvEl.classList.remove('awake'), 2500);
});
