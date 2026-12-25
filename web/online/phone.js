import { hideLoading, showLoading } from '../app/splash.js';
import { countUp } from '../games/shared/remote.js';
import { keepFocus, restoreFocus } from '../games/shared/widgets.js';
import { keepInside } from '../games/shared/fit.js';
import { sayAloud } from '../games/shared/speech.js';
import { loadGame } from '../app/loader.js';
import { GAMES } from '../app/registry.js';
import { $o, LEVELS, PHONE_KEY, REACTIONS, RULES, app, createLink, esc, joinUrl, readJson, show, wearColour, writeJson } from './core.js';
import { LABELS, labelArt } from '../app/labels.js';

import { createTiming } from './playback.js';
import { boardHtml } from './boards.js';
import { confirmLeave, confirmSheet, openHostSheet, openTrade } from './sheets.js';
import { deviceEvent, deviceMove, floatReaction, hideDevice, playsHere, showDevice } from './device.js';
import { leave } from './routing.js';

/* ---------- phone ---------- */

export const phone = {
  timing: createTiming(),
  stateAt: 0,
  link: null,
  id: '',
  name: '',
  code: '',
  state: null,
  handlers: [],
  folds: {},
  error: '',
  tvGone: false,
  connected: false,
  lastTurn: false,
  lastNote: 0,
  cardKey: '',
  pickOne: null,
  pickMany: new Set(),
  trade: null,
  watch: false
};

export function randomId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function savePhone() {
  writeJson(PHONE_KEY, { id: phone.id, name: phone.name, code: phone.code, watch: phone.watch });
}

export function up(data) {
  if (phone.link) phone.link.send({ t: 'up', data });
}

export const act = action => up({ t: 'act', act: action });
export const command = (cmd, extra) => up({ t: 'host', cmd, ...extra });

export function handler(run) {
  phone.handlers.push(run);
  return `data-h="${phone.handlers.length - 1}"`;
}

export function canVibrate() {
  return !!navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
}

export function toast(text) {
  const el = $o('phoneToast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2600);
}

export function flash(event) {
  const el = $o('phoneFlash');
  el.querySelector('b').textContent = event.big;
  el.querySelector('span').textContent = event.text || '';
  el.hidden = false;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => { el.hidden = true; }, 1800);
  if ((event.ids || []).includes(phone.id) && canVibrate()) navigator.vibrate([90, 50, 90, 50, 160]);
}

function startWithWantedGame() {
  if (!app.wanted || !phone.state.host) return;
  if (!phone.state.settings.game) command('game', { game: app.wanted });
  app.wanted = '';
}

export function phoneMessage(m) {
  if (m.t === 'data' && m.data && m.data.now) phone.timing.arrived(m.data.now);
  if (m.t === 'joined') {
    phone.connected = true;
    phone.tvGone = !m.screen;
    phone.error = '';
    up({ t: 'watch', on: phone.watch });
    renderPhone();
  }
  if (m.t === 'data' && m.data && m.data.t === 'state') {
    const view = m.data.s.view;
    const turn = !!(view && (view.turn || (view.ask && !view.ask.quiet)));
    if (turn && !phone.lastTurn && canVibrate()) navigator.vibrate([120, 60, 120]);
    phone.lastTurn = turn;
    const note = view && view.note ? view.note.n : 0;
    if (phone.state && note && note !== phone.lastNote) toast(view.note.text);
    phone.lastNote = note || phone.lastNote;
    const json = JSON.stringify(m.data.s);
    const same = json === phone.stateJson && !phone.tvGone;
    phone.stateJson = json;
    phone.state = m.data.s;
    phone.stateAt = m.data.now;
    phone.tvGone = false;
    if (!same) renderPhone();
    startWithWantedGame();
    if (phone.state.preload) loadGame(phone.state.preload).catch(() => {});
    doneLoading();
  }
  if (m.t === 'data' && m.data && m.data.t === 'event') {
    if (phone.state && (phone.state.table || playsHere(phone.state))) deviceEvent(m.data);
    else if (m.data.big) flash(m.data);
  }
  if (m.t === 'data' && m.data && m.data.t === 'speak' && phone.table) sayAloud(m.data.text);
  if (m.t === 'data' && m.data && m.data.t === 'move') deviceMove(m.data);
  if (m.t === 'data' && m.data && m.data.t === 'react' && phone.state) floatReaction(m.data);
  if (m.t === 'screen') {
    phone.tvGone = !m.online;
    renderPhone();
  }
  if (m.t === 'error') {
    const reasons = {
      'no-room': `There's no room with the code ${phone.code}. Check the code with the host.`,
      'room-full': 'That room is full.',
      removed: 'The host removed you from the room.',
      closed: 'The room was closed. Thanks for playing!'
    };
    phone.error = reasons[m.reason] || 'Couldn\u2019t join that room.';
    doneLoading();
    stopPhoneLink();
    phone.code = '';
    savePhone();
    renderJoin();
  }
  if (m.t === 'closed') {
    phone.connected = false;
    if (m.code === 4001) {
      phone.error = 'You opened this game in another tab, so this one stopped.';
      stopPhoneLink();
      renderJoin();
      return;
    }
    renderPhone();
  }
}

export function stopPhoneLink() {
  doneLoading();
  if (phone.link) phone.link.stop();
  phone.link = null;
  phone.state = null;
  phone.stateJson = '';
  phone.connected = false;
  hideDevice();
}

export function joinRoom(code, name) {
  phone.code = code.toUpperCase();
  phone.name = name;
  phone.error = '';
  phone.timing = createTiming();
  savePhone();
  stopPhoneLink();
  phone.link = createLink(() => ({ t: 'join', code: phone.code, id: phone.id, name: phone.name }), phoneMessage);
  if (!phone.state) startLoading();
  renderPhone();
}

function startLoading() {
  if (phone.loading) return;
  phone.loading = true;
  showLoading(`Joining ${phone.code}`);
  setTimeout(doneLoading, 10000);
}

function doneLoading() {
  if (!phone.loading) return;
  phone.loading = false;
  hideLoading();
}

export function startPhone(code) {
  show('phone');
  const saved = readJson(PHONE_KEY) || {};
  phone.id = saved.id || randomId();
  phone.name = saved.name || '';
  phone.watch = !!saved.watch;
  const target = (code || saved.code || '').toUpperCase();
  savePhone();
  if (target && phone.name) joinRoom(target, phone.name);
  else renderJoin(target);
}

export function startTable() {
  show('phone');
  const saved = readJson(PHONE_KEY) || {};
  phone.id = saved.id || randomId();
  phone.name = saved.name || '';
  phone.watch = false;
  savePhone();
  renderTableStart();
}

function renderTableStart() {
  $o('phoneSheet').hidden = true;
  $o('phoneMain').className = 'phmain';
  $o('phoneMain').innerHTML = `<div class="phtop"><button class="phicon" type="button" id="phBack">‹ Games</button></div>
    <form class="phcard" id="phTable">
      <div class="infohead"><h1>Host a game</h1><span class="info" tabindex="0" aria-label="This device hosts. Others join with the room code from any device, anywhere. Keep Khelo open here while you play.">i<span class="tip">This device hosts. Others join with the room code from any device, anywhere. Keep Khelo open here while you play.</span></span></div>
      <label class="phfield"><span>Your name</span><input id="phName" maxlength="16" autocomplete="nickname" value="${esc(phone.name)}" required></label>
      <button class="phbtn" type="submit">Host</button>
      ${phone.error ? `<p class="pherr" role="alert">${esc(phone.error)}</p>` : ''}
    </form>`;
  $o('phBack').addEventListener('click', () => leave());
  $o('phTable').addEventListener('submit', e => {
    e.preventDefault();
    const name = $o('phName').value.trim();
    if (!name) return;
    phone.name = name;
    phone.error = '';
    savePhone();
    hostTable();
  });
}

function hostTable() {
  stopTable();
  showLoading('Setting up');
  const frame = document.createElement('iframe');
  frame.className = 'tablehost';
  frame.title = 'Game host';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.src = '/?table#big';
  document.body.appendChild(frame);
  phone.table = { frame, waiting: true, timer: setTimeout(tableFailed, 15000) };
}

function tableFailed() {
  if (!phone.table || !phone.table.waiting) return;
  stopTable();
  hideLoading();
  phone.error = 'Couldn\u2019t start the table. Check the connection and try again.';
  renderTableStart();
}

function onTableMessage(e) {
  const table = phone.table;
  if (!table || e.origin !== location.origin || e.source !== table.frame.contentWindow) return;
  if (!e.data || e.data.khelo !== 'room' || !/^[A-Z]{4}$/.test(e.data.code)) return;
  if (phone.code === e.data.code && phone.link) return;
  joinRoom(e.data.code, phone.name);
  if (table.waiting) {
    table.waiting = false;
    clearTimeout(table.timer);
    hideLoading();
  }
  holdAwake();
}

export async function holdAwake() {
  try {
    if (phone.table && navigator.wakeLock && document.visibilityState === 'visible') phone.lock = await navigator.wakeLock.request('screen');
  } catch (e) {
    return;
  }
}

export function stopTable() {
  if (!phone.table) return;
  const frame = phone.table.frame;
  clearTimeout(phone.table.timer);
  if (phone.table.waiting) hideLoading();
  phone.table = null;
  try {
    frame.contentWindow.closeTable();
  } catch (e) {
    frame.remove();
    return;
  }
  setTimeout(() => frame.remove(), 400);
}

function inviteHtml(s) {
  if (!s.table) return '';
  return `<div class="phcard phinvite"><div class="infohead"><small>Room code</small><span class="info" tabindex="0" aria-label="Others open ${esc(location.host)} and enter this code.">i<span class="tip">Others open ${esc(location.host)} and enter this code.</span></span></div><b>${esc(phone.code)}</b><button class="phbtn" type="button" ${handler(shareInvite)}>Share invite</button></div>`;
}

async function shareInvite() {
  const url = joinUrl(phone.code);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Khelo', text: `Join my game on Khelo: room ${phone.code}`, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    flash({ big: 'Link copied', text: url });
  } catch (e) {
    return;
  }
}

export function renderJoin(code) {
  $o('phoneSheet').hidden = true;
  $o('phoneMain').className = 'phmain';
  $o('phoneMain').innerHTML = `<div class="phtop"><button class="phicon" type="button" id="phBack">‹ Games</button></div>
    <form class="phcard" id="phJoin">
      <h1>Join the game</h1>
      <p>Type the code shown on the big screen and the name everyone will see.</p>
      <label class="phfield"><span>Room code</span><input class="code" id="phCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code || phone.code || '')}" required></label>
      <label class="phfield"><span>Your name</span><input id="phName" maxlength="16" autocomplete="nickname" value="${esc(phone.name)}" required></label>
      <div class="phchoice"><button class="phbtn" type="submit" data-watch="0">Join and play</button><button class="phbtn alt" type="submit" data-watch="1">Just watch</button></div>
      ${phone.error ? `<p class="pherr" role="alert">${esc(phone.error)}</p>` : ''}
    </form>`;
  $o('phBack').addEventListener('click', () => leave());
  $o('phJoin').addEventListener('submit', e => {
    e.preventDefault();
    phone.watch = !!(e.submitter && e.submitter.dataset.watch === '1');
    const codeValue = $o('phCode').value.trim().toUpperCase();
    const name = $o('phName').value.trim();
    if (!/^[A-Z]{4}$/.test(codeValue)) {
      phone.error = 'The room code is four letters.';
      renderJoin(codeValue);
      return;
    }
    if (!name) return;
    joinRoom(codeValue, name);
  });
  const empty = !$o('phCode').value ? $o('phCode') : !$o('phName').value ? $o('phName') : null;
  if (empty) empty.focus();
}

export function renderPhone() {
  if (app.mode !== 'phone' || !phone.code) return;
  phone.handlers = [];
  const s = phone.state;
  wearColour(s ? s.playing || s.settings.game : '');
  if (playsHere(s)) {
    showDevice(s, deviceRoom(s));
    return;
  }
  hideDevice();
  const parts = [];
  parts.push(`<div class="phtop"><span class="phroom">${esc(phone.code)}</span><span class="grow"></span>
    ${s && s.host ? `<button class="phicon" type="button" ${handler(openHostSheet)}>👑 Host</button>` : ''}
    <button class="phicon" type="button" ${handler(confirmLeave)}>Leave</button></div>`);
  if (!s) {
    parts.push(`<div class="phcard phwait"><h2>${phone.connected ? 'Joining…' : 'Connecting…'}</h2><p>Hold on a moment.</p></div>`);
  } else {
    const screen = s.table ? 'The host\u2019s device' : 'The big screen';
    if (phone.tvGone || !phone.connected) parts.push(`<div class="phask"><h2>${phone.connected ? `${screen} disconnected` : 'Reconnecting…'}</h2><p>${phone.connected ? 'Waiting for it to come back. Your seat is saved.' : 'Your seat is saved.'}</p></div>`);
    if (s.phase === 'lobby') parts.push(inviteHtml(s) + lobbyHtml(s));
    else if (!s.seated) parts.push(watchHtml(s));
    else parts.push(controllerHtml(s));
  }
  const reacts = s ? `<div class="phreacts"><div class="reactstrip">${REACTIONS.map((emoji, i) => `<button type="button" aria-label="React ${emoji}" ${handler(() => up({ t: 'react', i }))}>${emoji}</button>`).join('')}</div></div>` : '';
  if (!$o('phTop')) startRemote();
  $o('phoneMain').classList.toggle('tablemode', !!(s && s.table));
  $o('phoneMain').classList.toggle('inplay', !!(s && s.phase !== 'lobby'));
  keepFocus($o('phTop'));
  $o('phTop').innerHTML = parts.join('');
  countUp($o('phTop'));
  watchFolds($o('phTop'));
  restoreFocus($o('phTop'));
  $o('phReacts').innerHTML = reacts;
  phone.fit();
}

function lostText(s) {
  if (!phone.connected) return 'Reconnecting\u2026 Your seat is saved.';
  if (phone.tvGone) return `${s.hostName || 'The host'} lost the connection. Your seat is saved.`;
  return '';
}

function deviceRoom(s) {
  return {
    me: phone.id,
    loud: !!phone.table,
    lost: lostText(s),
    act,
    again: () => command('again'),
    lobby: () => command('lobby'),
    menu: openHostSheet,
    leave: confirmLeave,
    clock: () => Date.now() - phone.timing.fastest(),
    timing: phone.timing,
    at: phone.stateAt,
    refresh: renderPhone
  };
}

function startRemote() {
  $o('phoneMain').innerHTML = '<div id="phFit" class="phfit"><div id="phTop" class="phpart"></div></div><div id="phReacts"></div>';
  phone.fit = keepInside($o('online'), $o('phFit'), () => $o('phoneMain').classList.contains('inplay'));
}

function watchFolds(container) {
  container.querySelectorAll('details[data-fold]').forEach(details => {
    details.addEventListener('toggle', () => { phone.folds[details.dataset.fold] = details.open; });
  });
}

function speedHtml(s) {
  const choices = [['Relaxed', 'slow'], ['Quick', 'fast']];
  return `<div class="phrow"><b>CPU speed</b></div><div class="phseg">${choices.map(([label, speed]) => `<button type="button" aria-pressed="${s.settings.speed === speed}" ${handler(() => command('speed', { speed }))}>${label}</button>`).join('')}</div>`;
}

export function watchHtml(s) {
  const v = s.view || {};
  const parts = [`<div class="phcard"><h2>You're watching</h2><p>${esc(s.status || v.status || '')}</p>${phone.watch ? '' : '<p>You\u2019ll get a seat in the next game.</p>'}</div>`];
  if (v.board && v.board.kind === 'cards') parts.push(boardHtml(v.board));
  return parts.join('');
}

export function watchToggle() {
  return `<div class="phopt"><span><b>Just watch</b><small>Follow along without a seat</small></span><button class="phswitch" type="button" aria-label="Just watch" aria-pressed="${phone.watch}" ${handler(() => {
    phone.watch = !phone.watch;
    savePhone();
    up({ t: 'watch', on: phone.watch });
    renderPhone();
  })}></button></div>`;
}

export function optionsHtml(s) {
  if (!s.options || !s.options.length) return '';
  const rows = s.options.map(o => {
    if (o.choices) {
      return `<div class="phrow"><b>${esc(o.label)}</b></div><div class="phseg">${o.choices.map(([label, value]) => `<button type="button" aria-pressed="${o.value === value}" ${handler(() => command('rule', { key: o.key, value }))}>${esc(label)}</button>`).join('')}</div>`;
    }
    return `<div class="phopt"><span><b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span><button class="phswitch" type="button" aria-label="${esc(o.label)}" aria-pressed="${!!o.value}" ${handler(() => command('rule', { key: o.key, value: !o.value }))}></button></div>`;
  }).join('');
  return `<h2>House rules</h2>${rows}`;
}

const CROWDS = [['All', 0], ['2', 2], ['3', 3], ['4', 4], ['5+', 5]];

function suitsCrowd(id) {
  const { min, max, counts } = RULES[id];
  const crowd = phone.crowd || 0;
  if (!crowd) return true;
  if (crowd === 5) return max >= 5;
  return counts ? counts.includes(crowd) : min <= crowd && max >= crowd;
}

function filterHtml() {
  const buttons = CROWDS.map(([label, crowd]) => `<button type="button" aria-pressed="${(phone.crowd || 0) === crowd}" ${handler(() => {
    phone.crowd = crowd;
    renderPhone();
  })}>${label}</button>`).join('');
  return `<div class="phfilter" role="group" aria-label="Players"><span>Players</span>${buttons}</div>`;
}

function gameHtml(id, s) {
  return `<button class="phgame on-${LABELS[id].colour}" type="button" aria-pressed="${id === s.settings.game}" ${handler(() => command('game', { game: id }))}>${labelArt(id)}<span>${esc(GAMES[id].title)}</span></button>`;
}

export function lobbyHtml(s) {
  const who = `<ul class="phwho">${s.players.map(p => `<li class="${p.online ? '' : 'off'}">${esc(p.name)}${p.host ? ' 👑' : ''}</li>`).join('')}</ul>`;
  const title = s.settings.game ? GAMES[s.settings.game].title : '';
  if (!s.host) {
    const picking = s.hostName ? `${esc(s.hostName)} is the host and picks the game.` : 'Waiting for a player to host.';
    return `<div class="phcard"><h1>You're in!</h1><p>${picking}</p>${title ? `<h2>${esc(title)}</h2>` : ''}${who}${watchToggle()}</div>`;
  }
  const games = filterHtml() + `<div class="phgames">${Object.keys(RULES).filter(suitsCrowd).map(id => gameHtml(id, s)).join('')}</div>`;
  if (!s.rule) {
    return `<div class="phcard"><h1>You're the host</h1><p>Pick a game.</p>${games}<h2>Players</h2>${who}${watchToggle()}</div>`;
  }
  const room = s.rule.max - s.humans;
  const levels = s.rule.levels ? `<div class="phrow"><b>CPU strength</b></div><div class="phseg">${LEVELS.map(([label, level]) => `<button type="button" aria-pressed="${s.settings.level === level}" ${handler(() => command('level', { level }))}>${label}</button>`).join('')}</div>` : '';
  return `<div class="phcard"><h1>You're the host</h1><p>Pick a game, add computer players if you need them, then start.</p>
    ${games}
    <div class="phrow"><b>CPU players</b><div class="phstep">
      <button type="button" aria-label="One less CPU player" ${s.settings.cpus <= 0 ? 'disabled' : ''} ${handler(() => command('cpus', { n: s.settings.cpus - 1 }))}>−</button>
      <output>${s.settings.cpus}</output>
      <button type="button" aria-label="One more CPU player" ${s.settings.cpus >= room ? 'disabled' : ''} ${handler(() => command('cpus', { n: s.settings.cpus + 1 }))}>+</button>
    </div></div>
    ${s.settings.cpus ? levels + speedHtml(s) : ''}
    ${optionsHtml(s)}
    <h2>Players</h2>${who}
    ${watchToggle()}
    ${s.problem ? `<p class="pherr">${esc(s.problem)}</p>` : ''}
    <div class="phbtns phsticky"><button class="phbtn go" type="button" ${s.problem ? 'disabled' : ''} ${handler(() => command('start'))}>Start ${esc(title)}</button></div></div>`;
}

export function buttonHtml(b, extraClass) {
  const run = () => {
    if (b.confirm) confirmSheet(b.confirm, b.label, () => act(b.act));
    else act(b.act);
  };
  const classes = ['phbtn', b.alt ? 'alt' : '', b.warn ? 'warn' : '', extraClass || ''].join(' ');
  const disc = b.disc ? `<span class="phdisc" style="--d:${b.disc}"></span>` : '';
  return `<button class="${classes}" type="button" ${b.off ? 'disabled' : ''} ${handler(run)}>${disc}${esc(b.label)}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</button>`;
}

export function controllerHtml(s) {
  const v = s.view || { status: '', buttons: [] };
  const parts = [];
  if (v.me) parts.push(`<div class="phme" style="--c:${v.me.color}"><i></i><span><b>${esc(v.me.name)}</b><small>${esc(v.me.sub || '')}</small></span></div>`);
  if (s.cpuPlaying) {
    parts.push(`<div class="phask"><h2>The computer is playing for you</h2><p>The host handed your seat to the CPU while you were away.</p><div class="phbtns"><button class="phbtn" type="button" ${handler(() => up({ t: 'reclaim' }))}>Take my seat back</button></div></div>`);
  }
  if (v.ask) {
    parts.push(`<div class="phask"><h2>${esc(v.ask.title)}</h2><p>${esc(v.ask.text)}</p><div class="phbtns">${v.ask.buttons.map(b => buttonHtml(b)).join('')}</div></div>`);
  }
  const waiting = v.prompt || 'Waiting for your turn';
  parts.push(`<div class="phturn${v.turn ? '' : ' idle'}">${esc(v.turn ? v.prompt || 'Your turn!' : waiting)}</div>`);
  if (v.status) parts.push(`<p class="phstatus">${esc(v.status)}</p>`);
  if (v.board) parts.push(boardHtml(v.board));
  const buttons = v.buttons || [];
  if (buttons.length) {
    const main = !v.columns && buttons.length && !buttons[0].alt && !buttons[0].warn && (!v.board || v.board.kind === 'stack');
    const html = buttons.map((b, k) => buttonHtml(b, main && k === 0 ? 'go' : '')).join('');
    parts.push(`<div class="phbtns${v.columns ? ' cols' : ''}" style="--n:${v.columns || 1};${v.me ? `--c:${v.me.color}` : ''}">${html}</div>`);
  }
  if (v.trade) parts.push(`<div class="phbtns"><button class="phbtn alt" type="button" ${handler(() => openTrade(v.trade))}>Propose a trade</button></div>`);
  if (v.list && v.list.items.length) {
    const items = v.list.items.map(item => `<div class="phitem" style="--c:${item.color}"><b>${esc(item.label)}</b>${item.sub ? `<small>${esc(item.sub)}</small>` : ''}${item.buttons.length ? `<div class="phbtns">${item.buttons.map(b => buttonHtml(b)).join('')}</div>` : ''}</div>`).join('');
    if (v.list.fold) parts.push(`<details class="phlist" data-fold="${esc(v.list.fold)}"${phone.folds[v.list.fold] ? ' open' : ''}><summary>${esc(v.list.title)}</summary>${items}</details>`);
    else parts.push(`<div class="phlist"><h3>${esc(v.list.title)}</h3>${items}</div>`);
  }
  if (s.over) {
    parts.push(s.host
      ? `<div class="phcard"><h2>Game over</h2><div class="phbtns"><button class="phbtn go" type="button" ${handler(() => command('again'))}>Play again</button><button class="phbtn alt" type="button" ${handler(() => command('lobby'))}>Pick another game</button></div></div>`
      : `<div class="phcard"><h2>Game over</h2><p>${esc(s.hostName)} can start the next game.</p></div>`);
  }
  return parts.join('');
}

window.addEventListener('message', onTableMessage);
$o('deviceReacts').addEventListener('click', e => {
  const button = e.target.closest('[data-react]');
  if (button) up({ t: 'react', i: +button.dataset.react });
});
$o('deviceNote').addEventListener('click', e => {
  if (e.target.id === 'deviceBack') up({ t: 'reclaim' });
});
