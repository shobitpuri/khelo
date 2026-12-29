import { engineOf, mountGame } from '../app/loader.js';
import { stayQuiet } from '../games/shared/mute.js';
import { $o, REACTIONS, esc } from './core.js';
import { tableThere } from './table-there.js';

/* ---------- the real game, on every device in a room ---------- */

let shown = null;

function takeOverButtons(root, room) {
  const jobs = { homeBtn: room.leave, newBtn: room.menu, rematch: room.rematch, changePlayers: room.lobby };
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

function mount(id, room) {
  stayQuiet(!room.loud);
  const host = document.createElement('div');
  host.className = 'gamehost device';
  $o('deviceGame').appendChild(host);
  let table = null;
  const ctx = {
    active: () => !!shown,
    home: room.leave,
    speed: room.speed,
    table: made => {
      table = tableThere({ engine: engineOf(id), kind: 'device', link: room.link, ctx: made });
      return table;
    }
  };
  const root = mountGame(host, id, ctx);
  takeOverButtons(root, room);
  nameButtons(root);
  return { id, host, table, ctx };
}

function reactionsHtml(code) {
  const buttons = REACTIONS.map((emoji, i) => `<button type="button" data-react="${i}" aria-label="React ${emoji}">${emoji}</button>`).join('');
  return `<div class="reactstrip"><span class="devicecode" aria-label="Room code">${esc(code)}</span>${buttons}</div>`;
}

function noteFor(s, lost) {
  if (lost) return '<p>Reconnecting\u2026 Your seat is saved.</p>';
  if (s.cpuPlaying) return '<p>The CPU is playing for you</p><button type="button" id="deviceBack">Take my seat back</button>';
  if (!s.seated) return '<p>You\u2019re watching</p>';
  return '';
}

function showNote(s, lost) {
  const html = noteFor(s, lost);
  const note = $o('deviceNote');
  note.hidden = !html;
  if (note.innerHTML !== html) note.innerHTML = html;
}

/* The table to follow, opened when this game is not on screen yet. */
export function deviceTable(id, s, room) {
  if (!shown || shown.id !== id) {
    hideDevice();
    $o('device').hidden = false;
    $o('phoneMain').hidden = true;
    $o('deviceReacts').innerHTML = reactionsHtml(s.code);
    shown = mount(id, room);
  }
  return shown.table;
}

export function dressDevice(s, lost) {
  if (!shown) return;
  shown.host.classList.toggle('guest', !s.host);
  if (shown.table.game) shown.ctx.follow(shown.table.game);
  shown.host.shadowRoot.querySelector('.s-foot').dataset.wait = `${s.hostName} can start the next game.`;
  showNote(s, lost);
}

export function hideDevice() {
  if (!shown) return;
  stayQuiet(false);
  shown.host.remove();
  shown = null;
  $o('device').hidden = true;
  $o('phoneMain').hidden = false;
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
