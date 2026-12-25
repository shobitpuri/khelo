import { isLoaded, loadGame, mountGame } from '../app/loader.js';
import { stayQuiet } from '../games/shared/mute.js';
import { GAMES } from '../app/registry.js';
import { hideLoading, showLoading } from '../app/splash.js';
import { $o, REACTIONS, esc } from './core.js';
import { createPlayback } from './playback.js';

/* ---------- the real game, on every device in a room ---------- */

let shown = null;
let fetching = '';

export const playsHere = s => !!(s && s.phase === 'game' && s.mirror);

let early = [];
const STILL_FRESH = 4000;

function takeOverButtons(root, room) {
  const jobs = { homeBtn: room.leave, newBtn: room.menu, rematch: room.again, changePlayers: room.lobby };
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const job = jobs[button.id] || (button.matches('[data-home]') && room.leave);
    if (!job) return;
    event.stopPropagation();
    job();
  }, true);
}

const CROWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8l4 4 4-7 4 7 4-4-1.6 10H5.6Z"/></svg>';

/* In a room the same buttons lead to the lobby, not to the menu. */
function nameButtons(root) {
  root.getElementById('homeBtn').setAttribute('aria-label', 'Leave the room');
  root.querySelector('#homeBtn .lbl').textContent = 'Leave';
  root.getElementById('newBtn').setAttribute('aria-label', 'Host controls');
  root.getElementById('newBtn').innerHTML = `${CROWN}<span class="lbl">Host</span>`;
  root.getElementById('rematch').textContent = 'Play again';
  root.getElementById('changePlayers').textContent = 'Back to the lobby';
  root.querySelector('#over [data-home]').textContent = 'Leave the room';
}

let hurry = 0;

function hurryAnimations(root, tempo) {
  cancelAnimationFrame(hurry);
  for (const animation of root.getAnimations()) animation.playbackRate = tempo;
  if (tempo !== 1) hurry = requestAnimationFrame(() => hurryAnimations(root, tempo));
}

function mount(id, room) {
  stayQuiet(!room.loud);
  const host = document.createElement('div');
  host.className = 'gamehost device';
  const online = { active: false, mirror: true, device: true, me: room.me, clock: room.clock, send: action => {
    shown.playback.hurry();
    room.act(action);
  }, move() {}, changed() {}, event() {}, speak() {}, adapter: null };
  $o('deviceGame').appendChild(host);
  const ctx = { active: () => !!shown, home: room.leave, online };
  const root = mountGame(host, id, ctx);
  takeOverButtons(root, room);
  nameButtons(root);
  const playback = createPlayback({
    play: move => online.adapter.play(move),
    announce: ctx.announce,
    timing: room.timing,
    onTempo: tempo => hurryAnimations(host.shadowRoot, tempo),
    apply: ({ S, view }) => online.adapter.apply(S, view)
  });
  return { id, host, playback, json: '' };
}

async function fetchThenShow(s, room) {
  const id = s.mirror.game;
  if (fetching === id) return;
  fetching = id;
  showLoading(GAMES[id].title);
  await loadGame(id).catch(() => {});
  fetching = '';
  hideLoading();
  if (isLoaded(id)) room.refresh();
}

function reactionsHtml(code) {
  const buttons = REACTIONS.map((emoji, i) => `<button type="button" data-react="${i}" aria-label="React ${emoji}">${emoji}</button>`).join('');
  return `<div class="reactstrip"><span class="devicecode" aria-label="Room code">${esc(code)}</span>${buttons}</div>`;
}

function noteFor(s, room) {
  if (room.lost) return `<p>${esc(room.lost)}</p>`;
  if (s.cpuPlaying) return '<p>The CPU is playing for you</p><button type="button" id="deviceBack">Take my seat back</button>';
  if (!s.seated) return '<p>You\u2019re watching</p>';
  return '';
}

function showNote(s, room) {
  const html = noteFor(s, room);
  const note = $o('deviceNote');
  note.hidden = !html;
  if (note.innerHTML !== html) note.innerHTML = html;
}

export function showDevice(s, room) {
  const { game, S } = s.mirror;
  if (!isLoaded(game)) {
    fetchThenShow(s, room);
    return;
  }
  if (!shown || shown.id !== game) {
    hideDevice();
    $o('device').hidden = false;
    $o('phoneMain').hidden = true;
    $o('deviceReacts').innerHTML = reactionsHtml(s.code);
    shown = mount(game, room);
  }
  shown.host.classList.toggle('guest', !s.host);
  shown.host.shadowRoot.querySelector('.s-foot').dataset.wait = `${s.hostName} can start the next game.`;
  showNote(s, room);
  const json = JSON.stringify([S, s.view]);
  if (json === shown.json) return;
  shown.json = json;
  shown.playback.state(JSON.parse(JSON.stringify({ S, view: s.view })), room.at);
  playEarly();
}

export function hideDevice() {
  if (!shown) return;
  stayQuiet(false);
  shown.playback.clear();
  shown.host.remove();
  shown = null;
  $o('device').hidden = true;
  $o('phoneMain').hidden = false;
}

export function deviceMove({ game, m, now }) {
  if (shown && shown.id === game) shown.playback.move(m, now);
}

export function deviceEvent(event) {
  if (shown) shown.playback.event(event, event.now);
  else early.push({ event, at: Date.now() });
}

function playEarly() {
  const fresh = early.filter(({ at }) => Date.now() - at < STILL_FRESH);
  early = [];
  fresh.forEach(({ event }) => shown.playback.event(event));
}

export function floatReaction({ i, name }) {
  const box = $o('deviceFloat');
  if (!REACTIONS[i] || box.childElementCount > 20) return;
  const el = document.createElement('div');
  el.style.left = `${8 + Math.random() * 70}%`;
  el.innerHTML = `<b>${REACTIONS[i]}</b><small>${esc(name)}</small>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
