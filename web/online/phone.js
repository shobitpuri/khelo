import { hideLoading, showLoading } from '../app/splash.js';
import { countUp } from '../games/shared/remote.js';
import { keepFocus, restoreFocus, shapeHtml } from '../games/shared/widgets.js';
import { keepInside } from '../games/shared/fit.js';
import { loadGame } from '../app/loader.js';
import { GAMES } from '../app/registry.js';
import { $o, LEVELS, PHONE_KEY, REACTIONS, RULES, app, esc, joinUrl, readJson, show, socketUrl, wearColour, writeJson } from './core.js';
import { LABELS, labelArt } from '../app/labels.js';

import { SPEEDS } from '../engine/speeds.js';
import { manyButtons, toggled } from '../games/shared/choices.js';
import { createLink } from './link.js';
import { boardHtml } from './boards.js';
import { listHtml, openList, tabsHtml } from './pick.js';
import { deedHtml } from '../games/business/deed.js';
import { closeSheet, confirmLeave, confirmSheet, openHostSheet, openLesson, openTrade } from './sheets.js';
import { renewed } from './version.js';
import { floatReaction } from './device.js';
import { dressGame, followGame, isRemote, refused, remoteAct, remoteView, stopGame } from './play.js';
import { leave } from './routing.js';
import { ask, me } from '../app/account.js';
import { askNews } from '../app/me/news.js';
import { followLive, friendsAround } from '../app/live.js';
import { doingText } from '../app/me/told.js';
import { faceHtml, whenText } from '../app/me/parts.js';

/* ---------- phone ---------- */

export const phone = {
  link: null,
  id: '',
  name: '',
  code: '',
  state: null,
  handlers: [],
  tab: 0,
  picked: '',
  error: '',
  lost: false,
  loud: false,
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

const myName = () => (me() ? me().name : '');

export function savePhone() {
  writeJson(PHONE_KEY, { id: phone.id, name: phone.name, code: phone.code, watch: phone.watch, loud: phone.loud });
}

export const act = remoteAct;
export const command = (cmd, extra) => phone.link && phone.link.tell({ c: 'host', cmd, ...extra });

export function react(i) {
  if (!phone.link) return;
  phone.link.say({ t: 'react', i });
  floatReaction({ i, name: phone.name });
}

const takeSeatBack = () => phone.link.tell({ c: 'reclaim' });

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

/* Games from another day, for a host with an account. */
let kept = [];

function fetchKept() {
  kept = [];
  if (!me()) return;
  ask('/keeps').then(({ keeps }) => {
    kept = keeps.filter(({ old, live }) => !old && !live);
    renderPhone();
  }, () => {});
}

const KEPT = {
  kept: () => (me() ? 'Kept. The game waits on your page.' : 'The game is kept for another day.'),
  failed: () => 'The game can\u2019t be kept right now. Try again in a minute.',
  gone: () => 'That game isn\u2019t there any more.',
  old: () => 'Khelo changed since then, so that game can\u2019t go on.',
  live: ({ code }) => `They play it now in room ${code}.`
};

function hearKept(event) {
  if (Object.hasOwn(KEPT, event.how)) toast(KEPT[event.how](event));
  fetchKept();
}

function startWithWantedGame() {
  if (app.wantedKeep && phone.state.host) {
    command('bringBack', { id: app.wantedKeep });
    app.wantedKeep = '';
  }
  if (!app.wanted || !phone.state.host) return;
  if (!phone.state.settings.game) command('game', { game: app.wanted });
  app.wanted = '';
}

/* ---------- what the room says ---------- */

function noticeTurn(view) {
  const turn = !!(view && (view.turn || (view.ask && !view.ask.quiet)));
  if (turn && !phone.lastTurn && canVibrate()) navigator.vibrate([120, 60, 120]);
  if (turn && !phone.lastTurn) phone.tab = 0;
  phone.lastTurn = turn;
}

function noticeNote(view) {
  const note = view && view.note ? view.note.n : 0;
  if (note && phone.lastNote && note !== phone.lastNote) toast(view.note.text);
  phone.lastNote = note || phone.lastNote;
}

function onState(state, message) {
  if (renewed(message, joinUrl(state.code))) return;
  const before = phone.state;
  if (before && before.phase !== state.phase) closeSheet();
  if (state.phase === 'lobby' && (!before || before.phase !== 'lobby')) fetchKept();
  if (state.over && before && !before.over) setTimeout(askNews, 2500, true);
  phone.state = state;
  if (phone.code !== state.code) {
    phone.code = state.code;
    savePhone();
  }
  if (state.phase === 'game') followGame(state, message, room);
  else stopGame();
  renderPhone();
  startWithWantedGame();
  inviteWanted();
  if (state.settings.game) loadGame(state.settings.game).catch(() => {});
  doneLoading();
  holdAwake();
}

const REASONS = {
  'room-full': 'That room is full.',
  busy: 'Khelo is very busy. Try again in a minute.'
};

function backToJoin(error) {
  phone.error = error;
  stopPhoneLink();
  phone.code = '';
  savePhone();
  renderJoin();
}

function onEvent(event) {
  if (event.t === 'react') floatReaction(event);
  if (event.t === 'no') refused(event.n, phone.state);
  if (event.t === 'kept') hearKept(event);
  if (event.t === 'elsewhere') backToJoin('You opened this game in another tab, so this one stopped.');
  if (event.t === 'error') backToJoin(REASONS[event.reason] || `There's no room with the code ${phone.code}. Check the code with the host.`);
}

function onLost(lost) {
  phone.lost = lost;
  renderPhone();
}

/* What the game on this device needs from the room. */
const room = {
  get link() { return phone.link; },
  get loud() { return phone.loud; },
  announce: event => { if (event.big) flash(event); if (event.toast) toast(event.toast); },
  show: () => renderPhone(),
  again: () => onState(phone.state, { fresh: true }),
  rematch: () => command('again'),
  lobby: () => command('lobby'),
  menu: openHostSheet,
  speed: { now: () => phone.state.settings.speed, change: speed => command('speed', { speed }) },
  leave: confirmLeave
};

export function stopPhoneLink() {
  doneLoading();
  if (phone.link) phone.link.bye();
  phone.link = null;
  phone.state = null;
  phone.lost = false;
  stopGame();
}

function openLink() {
  phone.link = createLink({
    url: socketUrl(),
    hello: () => ({ role: 'player', open: !phone.code, code: phone.code, id: phone.id, name: phone.name, watch: phone.watch }),
    onState,
    onEvent,
    onLost,
    asleep: () => document.hidden
  });
}

export function joinRoom(code, name, loud = false) {
  stopPhoneLink();
  phone.code = code.toUpperCase();
  phone.name = name;
  phone.error = '';
  phone.loud = loud;
  savePhone();
  openLink();
  startLoading(`Joining ${phone.code}`);
  renderPhone();
}

function startLoading(text) {
  if (phone.loading) return;
  phone.loading = true;
  showLoading(text);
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
  phone.name = saved.name || myName();
  phone.watch = !!saved.watch;
  const target = (code || saved.code || '').toUpperCase();
  savePhone();
  if (target && phone.name) joinRoom(target, phone.name, !!saved.loud && saved.code === target);
  else renderJoin(target);
}

export function startTable() {
  show('phone');
  const saved = readJson(PHONE_KEY) || {};
  phone.id = saved.id || randomId();
  phone.name = saved.name || myName();
  phone.watch = false;
  savePhone();
  if ((app.wantedKeep || app.wantedFriend) && phone.name) hostTable();
  else renderTableStart();
}

function renderTableStart() {
  closeSheet();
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
  stopPhoneLink();
  phone.code = '';
  phone.loud = true;
  openLink();
  startLoading('Setting up');
}

export async function holdAwake() {
  const wanted = phone.state && navigator.wakeLock && document.visibilityState === 'visible';
  if (!wanted || (phone.lock && !phone.lock.released)) return;
  try {
    phone.lock = await navigator.wakeLock.request('screen');
  } catch (e) {
    return;
  }
}

function inviteHtml(s) {
  if (!s.table) return '';
  return `<div class="phcard phinvite"><div class="infohead"><small>Room code</small><span class="info" tabindex="0" aria-label="Others open ${esc(location.host)} and enter this code.">i<span class="tip">Others open ${esc(location.host)} and enter this code.</span></span></div><b>${esc(phone.code)}</b><button class="phbtn" type="button" ${handler(shareInvite)}>Share invite</button></div>`;
}

/* ---------- friends who are online ---------- */

const invited = new Set();

async function invite(id) {
  const key = `${phone.code} ${id}`;
  invited.add(key);
  renderPhone();
  try {
    await ask('/invite', { id, code: phone.code, game: phone.state.settings.game });
  } catch (error) {
    invited.delete(key);
    flash({ big: 'Not sent', text: error.message });
    renderPhone();
  }
}

function friendsHtml() {
  const friends = friendsAround().filter(({ name }) => !phone.state.players.some(player => player.name === name));
  if (!friends.length) return '';
  const rows = friends.map(({ id, name, face, doing }) => `<li>${faceHtml(face)}<span><b>${esc(name)}</b><small>${doingText(doing)}</small></span>${invited.has(`${phone.code} ${id}`) ? '<small>Invited</small>' : `<button class="phmini" type="button" aria-label="Invite ${esc(name)}" ${handler(() => invite(id))}>Invite</button>`}</li>`);
  return `<div class="phcard phfriends"><h2>Friends online</h2><ul class="phseats">${rows.join('')}</ul></div>`;
}

/* Who tapped Invite on the page of friends gets a room, and the friend hears it. */
function inviteWanted() {
  if (!app.wantedFriend || !phone.state) return;
  const id = app.wantedFriend;
  app.wantedFriend = 0;
  invite(id);
}

followLive(({ t }) => t === 'around' && phone.state && phone.state.phase === 'lobby' && renderPhone());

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
  closeSheet();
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
  if (app.mode !== 'phone' || !phone.link) return;
  phone.handlers = [];
  const s = phone.state;
  wearColour(s ? s.playing || s.settings.game : '');
  if (s) dressGame(s, phone.lost);
  if (s && s.phase === 'game' && s.table) return;
  if (s) {
    s.view = isRemote() ? remoteView() : null;
    noticeTurn(s.view);
    noticeNote(s.view);
  }
  const parts = [];
  parts.push(`<div class="phtop"><span class="phroom">${esc(phone.code)}</span><span class="grow"></span>
    ${s && s.settings.game ? `<button class="phicon phhow" type="button" aria-label="How to play ${esc(GAMES[s.settings.game].title)}" ${handler(() => openLesson(s.settings.game))}>?</button>` : ''}
    ${s && s.host ? `<button class="phicon" type="button" ${handler(openHostSheet)}>👑 Host</button>` : ''}
    <button class="phicon" type="button" ${handler(confirmLeave)}>Leave</button></div>`);
  if (!s) {
    parts.push(`<div class="phcard phwait"><h2>Joining…</h2><p>Hold on a moment.</p></div>`);
  } else {
    if (phone.lost) parts.push('<div class="phask"><h2>Reconnecting…</h2><p>Your seat is saved.</p></div>');
    if (s.phase === 'lobby') parts.push(inviteHtml(s) + (s.host ? '' : lobbyHtml(s)) + friendsHtml() + (s.host ? lobbyHtml(s) : ''));
    else if (!s.seated) parts.push(watchHtml(s));
    else parts.push(controllerHtml(s));
  }
  const reacts = s ? `<div class="phreacts"><div class="reactstrip">${REACTIONS.map((emoji, i) => `<button type="button" aria-label="React ${emoji}" ${handler(() => react(i))}>${emoji}</button>`).join('')}</div></div>` : '';
  if (!$o('phTop')) startRemote();
  $o('phoneMain').classList.toggle('tablemode', !!(s && s.table));
  $o('phoneMain').classList.toggle('inplay', !!(s && s.phase !== 'lobby'));
  keepFocus($o('phTop'));
  $o('phTop').innerHTML = parts.join('');
  countUp($o('phTop'));
  restoreFocus($o('phTop'));
  $o('phReacts').innerHTML = reacts;
  phone.fit();
}

function startRemote() {
  $o('phoneMain').classList.add('split');
  $o('phoneMain').innerHTML = '<div id="phScroll" class="phscroll"><div id="phFit" class="phfit"><div id="phTop" class="phpart"></div></div></div><div id="phReacts"></div>';
  phone.fit = keepInside($o('phScroll'), $o('phFit'), () => $o('phoneMain').classList.contains('inplay'));
}

export function speedHtml(s) {
  const choices = Object.entries(SPEEDS).map(([speed, { label }]) => `<button type="button" aria-pressed="${s.settings.speed === speed}" data-speed="${speed}" ${handler(() => command('speed', { speed }))}>${label}</button>`);
  return `<div class="phrow"><b>CPU speed</b></div><div class="phseg">${choices.join('')}</div>`;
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
    phone.link.tell({ c: 'watch', on: phone.watch });
    renderPhone();
  })}></button></div>`;
}

export function optionsHtml(s) {
  if (!s.options || !s.options.length) return '';
  const rows = s.options.map(o => {
    if (o.many) {
      return `<div class="phrow"><b>${esc(o.label)}</b></div><div class="phseg many">${manyButtons(o, o.value).map(([label, bit, on]) => `<button type="button" aria-pressed="${on}" ${handler(() => command('rule', { key: o.key, value: toggled(o, o.value, bit) }))}>${esc(label)}</button>`).join('')}</div>`;
    }
    if (o.choices && o.choices[0][2]) {
      return `<div class="phrow"><b>${esc(o.label)}</b></div><div class="pictures">${o.choices.map(([label, value, { picture, note }]) => `<button type="button" aria-pressed="${o.value === value}" ${handler(() => command('rule', { key: o.key, value }))}><img src="${picture}" alt="" loading="lazy"><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ''}</button>`).join('')}</div>`;
    }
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

/* A game from another day: who is here, and whose seat is still free. */
function waitingHtml(s) {
  const { game, seats } = s.waiting;
  const { title } = GAMES[game];
  const seated = seats.some(({ id }) => id === s.me);
  const rows = seats.map(({ id, name, cpu, here, free }) => {
    const mine = free && !seated ? `<button class="phmini" type="button" aria-label="I am ${esc(name)}" ${handler(() => phone.link.tell({ c: 'sit', id }))}>That\u2019s me</button>` : '';
    return `<li class="${cpu || here ? '' : 'off'}"><b>${esc(name)}</b>${mine || `<small>${cpu ? 'CPU' : here ? 'Here' : 'Not here yet'}</small>`}</li>`;
  }).join('');
  const missing = seats.some(({ cpu, here }) => !cpu && !here);
  const stand = s.rule && s.rule.people ? 'The game goes on without whoever is missing.' : 'The CPU plays for whoever is missing.';
  const wait = s.host ? '' : `<p>${esc(s.hostName)} starts when you\u2019re ready.</p>`;
  const buttons = s.host ? `<div class="phbtns"><button class="phbtn go" type="button" ${handler(() => command('goOn'))}>Go on</button><button class="phbtn alt" type="button" ${handler(() => command('lobby'))}>Play something else</button></div>` : '';
  return `<div class="phcard"><h1>Go on with ${esc(title)}</h1><ul class="phseats">${rows}</ul>${missing ? `<p>${stand} They can take their seat back any time.</p>` : ''}${wait}${buttons}</div>`;
}

function keptHtml() {
  if (!kept.length) return '';
  const rows = kept.slice(0, 5).map(({ id, game, seats, saved }) => `<li><span><b>${esc(GAMES[game].title)}</b><small>${esc(seats.filter(seat => !seat.me).map(({ name }) => name).join(', '))}, ${whenText(saved)}</small></span><button class="phmini" type="button" aria-label="Go on with ${esc(GAMES[game].title)}" ${handler(() => command('bringBack', { id }))}>Go on</button></li>`);
  return `<h2>From another day</h2><ul class="phseats">${rows.join('')}</ul>`;
}

export function lobbyHtml(s) {
  if (s.waiting) return waitingHtml(s);
  const who = `<ul class="phwho">${s.players.map(p => `<li class="${p.online ? '' : 'off'}">${esc(p.name)}${p.host ? ' 👑' : ''}</li>`).join('')}</ul>`;
  const title = s.settings.game ? GAMES[s.settings.game].title : '';
  if (!s.host) {
    const picking = s.hostName ? `${esc(s.hostName)} is the host and picks the game.` : 'Waiting for a player to host.';
    return `<div class="phcard"><h1>You're in!</h1><p>${picking}</p>${title ? `<h2>${esc(title)}</h2><div class="phbtns"><button class="phbtn" type="button" ${handler(() => openLesson(s.settings.game))}>Show me how to play</button></div>` : ''}${who}${watchToggle()}</div>`;
  }
  const games = filterHtml() + `<div class="phgames">${Object.keys(RULES).filter(id => s.games.includes(id)).filter(suitsCrowd).map(id => gameHtml(id, s)).join('')}</div>`;
  if (!s.rule) {
    return `<div class="phcard"><h1>You're the host</h1><p>Pick a game.</p>${keptHtml()}${games}<h2>Players</h2>${who}${watchToggle()}</div>`;
  }
  const room = s.rule.max - s.humans;
  const levels = s.rule.levels ? `<div class="phrow"><b>CPU strength</b></div><div class="phseg">${LEVELS.map(([label, level]) => `<button type="button" aria-pressed="${s.settings.level === level}" ${handler(() => command('level', { level }))}>${label}</button>`).join('')}</div>` : '';
  return `<div class="phcard"><h1>You're the host</h1><p>Pick a game${s.rule.people ? '' : ', add computer players if you need them,'} then start.</p>
    ${keptHtml()}${games}
    ${s.rule.people ? '' : `<div class="phrow"><b>CPU players</b><div class="phstep">
      <button type="button" aria-label="One less CPU player" ${s.settings.cpus <= 0 ? 'disabled' : ''} ${handler(() => command('cpus', { count: s.settings.cpus - 1 }))}>−</button>
      <output>${s.settings.cpus}</output>
      <button type="button" aria-label="One more CPU player" ${s.settings.cpus >= room ? 'disabled' : ''} ${handler(() => command('cpus', { count: s.settings.cpus + 1 }))}>+</button>
    </div></div>`}
    ${s.settings.cpus ? levels + speedHtml(s) : ''}
    ${optionsHtml(s)}
    <h2>Players</h2>${who}
    ${watchToggle()}
    <div class="phbtns phsticky">${s.problem ? `<p class="pherr">${esc(s.problem)}</p>` : ''}<button class="phbtn go" type="button" ${s.problem ? 'disabled' : ''} ${handler(() => command('start'))}>Start ${esc(title)}</button></div></div>`;
}

export function buttonHtml(b, extraClass) {
  const run = () => {
    if (b.confirm) confirmSheet(b.confirm, b.label, () => act(b.act));
    else act(b.act);
  };
  const classes = ['phbtn', b.alt ? 'alt' : '', b.warn ? 'warn' : '', b.shape ? 'shaped' : '', extraClass || ''].join(' ');
  const disc = b.disc ? `<span class="phdisc" style="--d:${b.disc}"></span>` : '';
  const text = b.shape ? `${shapeHtml(b.shape)}${esc(b.short)}` : esc(b.label);
  return `<button class="${classes}" type="button" ${b.shape ? `aria-label="${esc(b.label)}"` : ''} ${b.off ? 'disabled' : ''} ${handler(run)}>${disc}${text}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</button>`;
}

function playHtml(v) {
  const parts = [];
  const waiting = v.prompt || 'Waiting for your turn';
  parts.push(`<div class="phturn${v.turn ? '' : ' idle'}">${esc(v.turn ? v.prompt || 'Your turn!' : waiting)}</div>`);
  if (v.status) parts.push(`<p class="phstatus">${esc(v.status)}</p>`);
  if (v.board) parts.push(boardHtml(v.board));
  if (v.deed) parts.push(deedHtml(v.deed, { short: true }));
  if (v.list) parts.push(listHtml(v.list));
  const buttons = v.buttons || [];
  if (buttons.length) {
    const main = !v.columns && !buttons[0].alt && !buttons[0].warn && (!v.board || v.board.kind === 'stack');
    const html = buttons.map((b, k) => buttonHtml(b, main && k === 0 ? 'go' : '')).join('');
    parts.push(`<div class="phbtns${v.columns ? ' cols' : ''}" style="--n:${v.columns || 1};${v.me ? `--c:${v.me.color}` : ''}">${html}</div>`);
  }
  if (v.trade) parts.push(`<div class="phbtns"><button class="phbtn alt" type="button" ${handler(() => openTrade(v.trade))}>Propose a trade</button></div>`);
  return parts.join('');
}

export function controllerHtml(s) {
  const v = s.view || { status: '', buttons: [] };
  const parts = [];
  if (v.me) parts.push(`<div class="phme" style="--c:${v.me.color}"><i></i><span><b>${esc(v.me.name)}</b><small>${esc(v.me.sub || '')}</small></span></div>`);
  if (s.cpuPlaying) {
    parts.push(`<div class="phask"><h2>The computer is playing for you</h2><p>The host handed your seat to the CPU while you were away.</p><div class="phbtns"><button class="phbtn" type="button" ${handler(takeSeatBack)}>Take my seat back</button></div></div>`);
  }
  if (v.ask) {
    parts.push(`<div class="phask"><h2>${esc(v.ask.title)}</h2><p>${esc(v.ask.text)}</p><div class="phbtns">${v.ask.buttons.map(b => buttonHtml(b)).join('')}</div></div>`);
  }
  if (v.lists) parts.push(tabsHtml(v));
  const list = openList(v);
  parts.push(list ? listHtml(list) : playHtml(v));
  if (s.over) {
    parts.push(s.host
      ? `<div class="phcard"><h2>Game over</h2><div class="phbtns"><button class="phbtn go" type="button" ${handler(() => command('again'))}>Play again</button><button class="phbtn alt" type="button" ${handler(() => command('lobby'))}>Back to the lobby</button></div></div>`
      : `<div class="phcard"><h2>Game over</h2><p>${esc(s.hostName)} can start the next game.</p></div>`);
  }
  return parts.join('');
}

$o('deviceReacts').addEventListener('click', e => {
  const button = e.target.closest('[data-react]');
  if (button) react(+button.dataset.react);
});
$o('deviceNote').addEventListener('click', e => {
  if (e.target.id === 'deviceBack') takeSeatBack();
});
