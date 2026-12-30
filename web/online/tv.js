import { bySteps } from '../app/arrows.js';
import { GAMES } from '../app/registry.js';
import { LABELS, labelArt } from '../app/labels.js';
import { hideLoading, showLoading } from '../app/splash.js';
import { bindSoundButton, setMuted } from '../games/shared/mute.js';
import { soundBlocked, wakeAudio } from '../games/shared/sounds.js';
import { $o, REACTIONS, RULES, SEAT_COLORS, TV_KEY, app, esc, joinUrl, qrSvg, readJson, show, socketUrl, tvEl, wearColour, writeJson } from './core.js';
import { createLink } from './link.js';
import { leave } from './routing.js';
import { tableThere } from './table-there.js';
import { renewed } from './version.js';

/* ---------- the big screen: a window onto the room, like any other device ---------- */

const STILL_BLOCKED = 4;
const SOUND_CHECK_MS = 500;

export const tv = {
  link: null,
  state: null,
  id: '',
  code: '',
  key: '',
  seen: {},
  shown: null,
  muted: false,
  frame: null,
  frameReady: null,
  soundCheck: 0,
  silentChecks: 0,
  loading: false,
  lock: null
};

/* ---------- the game, inside a frame that lays out for 1600 x 900 and is zoomed to fill any screen ---------- */

function makeFrame() {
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

function fitFrame() {
  if (!tv.frame) return;
  const scale = Math.max(1, Math.min(innerWidth / 1600, innerHeight / 900));
  tv.frame.style.width = innerWidth / scale + 'px';
  tv.frame.style.height = innerHeight / scale + 'px';
  tv.frame.style.zoom = scale;
}

const games = () => tv.frame.contentWindow.khelo;

function openGame(id) {
  closeGame();
  let table = null;
  const ctx = {
    active: () => app.mode === 'tv' && !!tv.shown && tv.shown.id === id,
    home() {},
    setTempo: games().setTempo,
    table: made => {
      table = tableThere({ engine: games().engineOf(id), kind: 'big', link: tv.link, ctx: made });
      return table;
    }
  };
  tv.shown = { id, table: null, host: null };
  tv.shown.host = games().mount(id, ctx);
  tv.shown.host.hidden = false;
  tv.shown.table = table;
  wakeAudio();
}

function closeGame() {
  if (tv.shown) tv.shown.host.remove();
  tv.shown = null;
}

async function followGame(state, message) {
  const { id } = state.game;
  if (!games().isLoaded(id)) {
    showLoading(GAMES[id].title, 200);
    await games().load(id).catch(() => {});
    hideLoading();
    if (tv.state && tv.state.phase === 'game' && games().isLoaded(id)) followGame(tv.state, { fresh: true });
    return;
  }
  const fresh = message.fresh || !tv.shown || tv.shown.id !== id;
  if (!tv.shown || tv.shown.id !== id) openGame(id);
  tv.shown.table.follow(state.game, { ...message, fresh });
}

/* ---------- what the room says ---------- */

function onState(state, message) {
  if (renewed(message, location.href)) return;
  const newCode = !tv.state || tv.state.code !== state.code;
  tv.state = state;
  if (newCode) drawQr(state.code);
  const inGame = state.phase === 'game';
  $o('tvLobby').hidden = inGame;
  $o('tvGame').hidden = !inGame;
  $o('tvExit').hidden = !inGame;
  $o('tvHud').hidden = !inGame;
  if (inGame) followGame(state, message);
  else closeGame();
  if (state.settings.game && !inGame) games().load(state.settings.game).catch(() => {});
  if (state.muted !== tv.muted) setMuted(state.muted);
  tv.muted = state.muted;
  render();
  doneLoading();
}

function onEvent(event) {
  if (event.t === 'yours') {
    tv.code = event.code;
    tv.key = event.key;
    saveTv();
  }
  if (event.t === 'react') floatReaction(REACTIONS[event.i], event.name);
  if (event.t === 'elsewhere') showNote('This room is now open on another screen.');
  if (event.t === 'error') showNote('Khelo is very busy. Try again in a minute.');
}

function onLost(lost) {
  if (lost) showNote('Reconnecting\u2026');
  else $o('tvNote').hidden = true;
}

function saveTv() {
  writeJson(TV_KEY, { id: tv.id, code: tv.code, key: tv.key });
}

/* ---------- the lobby ---------- */

function drawQr(code) {
  const url = joinUrl(code);
  $o('tvQr').innerHTML = qrSvg(url);
  $o('tvMiniQr').innerHTML = qrSvg(url);
  $o('tvCode').textContent = code;
  $o('tvMiniCode').textContent = code;
  $o('tvUrl').textContent = location.host;
}

function seatsText({ settings, humans }) {
  const { min, max } = RULES[settings.game];
  if (!humans) return `${min === max ? min : min + ' to ' + max} players`;
  return `${humans} ${humans === 1 ? 'player' : 'players'}${settings.cpus ? ` + ${settings.cpus} CPU` : ''}`;
}

function gameCardHtml(state) {
  const id = state.settings.game;
  if (!id) return `<ul class="tvall">${Object.keys(GAMES).map(other => `<li class="on-${LABELS[other].colour}">${labelArt(other)}<span>${esc(GAMES[other].title)}</span></li>`).join('')}</ul>`;
  const { title } = GAMES[id];
  return `<div class="m-label on-${LABELS[id].colour}"><div class="m-pic">${labelArt(id)}</div><div class="m-words"><h1 class="m-name${title.length > 14 ? ' long' : ''}">${esc(title)}</h1><span class="m-meta">${seatsText(state)}</span></div></div>`;
}

function statusText(state) {
  const { hostName, players, settings, problem } = state;
  if (!hostName && players.some(player => player.online)) return 'Everyone is watching. Someone needs to join to play.';
  if (!hostName) return 'Scan the code to join. The first one in is the host.';
  if (state.waiting) return `A game from another day. ${hostName} starts when everyone is here.`;
  if (!settings.game) return `${hostName} is the host and picks the game on their device.`;
  return problem || `Ready! ${hostName} starts the game from their device.`;
}

function noteOf(player, seated) {
  if (!player.online) return '<small>offline</small>';
  if (player.watch) return '<small>👀 watching</small>';
  return seated ? '' : '<small>watching</small>';
}

function playersHtml({ players, settings, waiting }) {
  if (!players.length) return '<li class="empty">Nobody here yet</li>';
  const most = settings.game ? RULES[settings.game].max : players.length;
  const seated = waiting
    ? players.filter(player => waiting.seats.some(({ id }) => id === player.id))
    : players.filter(player => player.online && !player.watch).slice(0, most);
  return players.map((player, i) => {
    const sits = seated.includes(player);
    const classes = [player.online ? '' : 'off', player.online && !sits ? 'watch' : '', tv.seen[player.id] ? '' : 'fresh'].join(' ').trim();
    tv.seen[player.id] = true;
    return `<li class="${classes}" style="--c:${SEAT_COLORS[i % SEAT_COLORS.length]}"><i></i>${esc(player.name)}${player.host ? ' 👑' : ''}${noteOf(player, sits)}</li>`;
  }).join('');
}

function showPlayers(html) {
  const list = $o('tvPlayers');
  const same = html.replaceAll('fresh', '');
  if (list.dataset.html === same) return;
  list.dataset.html = same;
  list.innerHTML = html;
}

function renderOffline({ phase, seats = [] }) {
  const missing = phase === 'game' ? seats.filter(seat => !seat.cpuFor && !seat.online) : [];
  $o('tvOffline').hidden = !missing.length;
  $o('tvOffline').innerHTML = missing.map(seat => `<span>📵 ${esc(seat.name)} is offline</span>`).join('');
}

function render() {
  const { state } = tv;
  wearColour(state.phase === 'game' ? state.playing : state.settings.game);
  $o('tvGameCard').innerHTML = gameCardHtml(state);
  $o('tvStatus').textContent = statusText(state);
  showPlayers(playersHtml(state));
  renderOffline(state);
}

function showNote(text) {
  doneLoading();
  $o('tvNote').hidden = false;
  $o('tvNote').textContent = text;
}

function floatReaction(emoji, name) {
  const box = $o('tvReacts');
  if (!emoji || box.childElementCount > 30) return;
  const el = document.createElement('div');
  el.className = 'tvreact';
  el.style.left = (6 + Math.random() * 84) + '%';
  el.style.setProperty('--dx', (Math.random() * 16 - 8) + 'vw');
  el.innerHTML = `<b>${emoji}</b><small>${esc(name)}</small>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3300);
}

/* ---------- open and close ---------- */

function doneLoading() {
  if (!tv.loading) return;
  tv.loading = false;
  hideLoading();
}

export async function keepAwake() {
  try {
    if (app.mode === 'tv' && navigator.wakeLock && document.visibilityState === 'visible') tv.lock = await navigator.wakeLock.request('screen');
  } catch (e) {
    return;
  }
}

function offerSound() {
  wakeAudio();
  tv.silentChecks = soundBlocked() ? tv.silentChecks + 1 : 0;
  $o('tvSound').hidden = tv.silentChecks < STILL_BLOCKED;
}

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export async function startTv() {
  show('tv');
  tv.loading = true;
  showLoading('Big picture');
  setTimeout(doneLoading, 10000);
  const saved = readJson(TV_KEY) || {};
  Object.assign(tv, { id: saved.id || newId(), code: saved.code || '', key: saved.key || '', seen: {} });
  if (!tv.frame) makeFrame();
  await tv.frameReady;
  if (app.mode !== 'tv' || tv.link) return;
  tv.link = createLink({
    url: socketUrl(),
    hello: () => ({ role: 'screen', id: tv.id, code: tv.code, key: tv.key }),
    onState,
    onEvent,
    onLost,
    asleep: () => document.hidden
  });
  tv.soundCheck = setInterval(offerSound, SOUND_CHECK_MS);
  keepAwake();
}

export function stopTv() {
  if (tv.link) tv.link.bye();
  clearInterval(tv.soundCheck);
  closeGame();
  Object.assign(tv, { link: null, state: null, code: '', key: '' });
  writeJson(TV_KEY, null);
  $o('tvNote').hidden = true;
  $o('tvConfirm').hidden = true;
  doneLoading();
  ['tvCode', 'tvMiniCode', 'tvQr', 'tvMiniQr'].forEach(id => { $o(id).textContent = ''; });
  if (tv.lock) tv.lock.release().catch(() => {});
  tv.lock = null;
}

function closeScreen() {
  stopTv();
  leave();
}

function askClose() {
  $o('tvConfirm').hidden = false;
  $o('tvConfirmYes').focus();
}

function wakeButtons() {
  tvEl.classList.add('awake');
  clearTimeout(tv.awakeTimer);
  tv.awakeTimer = setTimeout(() => tvEl.classList.remove('awake'), 2500);
}

bindSoundButton($o('tvMute'));
$o('tvClose').addEventListener('click', askClose);
$o('tvExit').addEventListener('click', askClose);
$o('tvConfirmYes').addEventListener('click', closeScreen);
$o('tvConfirmNo').addEventListener('click', () => { $o('tvConfirm').hidden = true; });
addEventListener('resize', fitFrame);
addEventListener('keydown', e => {
  if (app.mode !== 'tv') return;
  if (e.key === 'Escape') {
    if ($o('tvConfirm').hidden) askClose();
    else $o('tvConfirm').hidden = true;
  }
  wakeButtons();
  bySteps(e, $o('tvConfirm').hidden ? tvEl : $o('tvConfirm'));
});
tvEl.addEventListener('pointermove', wakeButtons);
