import { createSounds } from '../games/shared/sounds.js';
import { matchBars } from '../games/shared/bars.js';
import { bindSoundButton } from '../games/shared/mute.js';
import { REDUCED } from '../games/shared/util.js';
import { RULES, app } from '../online/core.js';
import { LABELS, labelArt } from './labels.js';
import { loadGame } from './loader.js';
import { homeOrder, inProgress, lastPlayed } from './progress.js';
import { GAMES } from './registry.js';

const LONG_NAME = 16;
const SWIPE = 40;
const TAP = 10;
const OPENING = 420;
const SLIDE = { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' };

const LAYOUT = 'khelo-home';
const LIST_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 6h.1M4 12h.1M4 18h.1M9 6h11M9 12h11M9 18h11"/></svg>';
const BOX_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="6" y="3" width="12" height="13" rx="1.5"/><path d="M3 20h4M10 20h4M17 20h4" stroke-linecap="round"/></svg>';

const $ = id => document.getElementById(id);
const menu = $('menu');
const box = $('box');
const strip = $('strip');
const sounds = createSounds();

let chosen = '';
let kind = '';
let order = [];
let opening = false;
let fingerScroll = false;
let openGame = () => {};
let listed = false;

function seatCount(id) {
  const { min, max } = RULES[id];
  return min === max ? `${min} players` : `${min}\u2013${max} players`;
}

function seatsText(id) {
  return `${seatCount(id)}, ${GAMES[id].own ? 'own devices' : 'one screen'}`;
}

function showLayout() {
  menu.classList.toggle('listed', listed);
  $('layout').innerHTML = `${listed ? BOX_ICON : LIST_ICON}<span>${listed ? 'Box' : 'List'}</span>`;
}

function changeLayout() {
  listed = !listed;
  try {
    localStorage.setItem(LAYOUT, listed ? 'list' : 'box');
  } catch (e) {}
  closeBox();
  showLayout();
  bringIntoView();
}

/* On wide screens every game shows at once, and the choice of layout is hidden. */
const isList = () => listed && $('layout').offsetParent !== null;

/* In the list: go on, or start again? */
const askHtml = id => `<div class="home-ask" hidden><button type="button" data-go="on" data-of="${id}">Continue</button><button type="button" data-go="new" data-of="${id}">New game</button></div>`;

function drawStrip() {
  strip.innerHTML = order.map(id => `<li><button type="button" id="card-${id}" class="on-${LABELS[id].colour}" data-game="${id}" aria-label="${GAMES[id].title}">${labelArt(id)}<span>${GAMES[id].title}</span><small>${inProgress(id) ? 'In progress' : seatCount(id)}</small></button>${inProgress(id) ? askHtml(id) : ''}</li>`).join('');
}

function showChosen() {
  const { title } = GAMES[chosen];
  const saved = inProgress(chosen);
  const name = box.querySelector('.m-name');
  menu.className = `home on-${LABELS[chosen].colour}${listed ? ' listed' : ''}`;
  matchBars();
  box.querySelector('.m-pic').innerHTML = labelArt(chosen);
  name.textContent = title;
  name.classList.toggle('long', title.length > LONG_NAME);
  box.querySelector('.m-meta').textContent = saved ? 'Game in progress' : seatsText(chosen);
  $('play').textContent = saved ? 'Continue' : 'Play';
  $('fresh').hidden = !saved;
  strip.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.game === chosen)));
}

function slideIn(direction) {
  if (REDUCED) return;
  const from = { transform: `translateX(${direction * 28}px)`, opacity: 0 };
  box.querySelector('.m-pic').animate([from, {}], SLIDE);
  box.querySelector('.m-name').animate([from, {}], SLIDE);
}

function bringIntoView() {
  const button = $(`card-${chosen}`);
  const left = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
  fingerScroll = false;
  if (listed) button.scrollIntoView({ block: 'nearest' });
  else strip.scrollTo({ left, behavior: REDUCED ? 'auto' : 'smooth' });
}

/* The box opens on the game played last. The list always starts at its top. */
function startAtChosen() {
  const button = $(`card-${chosen}`);
  strip.scrollLeft = isList() ? 0 : button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
}

function choose(id) {
  if (id === chosen) return;
  if (chosen && !menu.hidden) sounds.play('card', 0.6);
  const direction = order.indexOf(id) < order.indexOf(chosen) ? -1 : 1;
  chosen = id;
  closeBox();
  showChosen();
  slideIn(direction);
  bringIntoView();
  loadGame(id).catch(() => {});
}

const ofKind = () => order.filter(id => !kind || GAMES[id].kinds.includes(kind));

function step(direction) {
  const list = ofKind();
  const next = list[list.indexOf(chosen) + direction];
  if (next) choose(next);
}

function showKind(wanted) {
  kind = wanted;
  const list = ofKind();
  for (const id of order) $(`card-${id}`).parentElement.hidden = !list.includes(id);
  document.querySelectorAll('[data-kind]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.kind === kind)));
  strip.scrollTop = 0;
  if (!list.includes(chosen)) choose(list[0]);
}

function openBox(tray) {
  box.dataset.tray = tray;
  box.classList.add('open');
  box.querySelector('.home-choices').inert = tray !== 'together';
  $('together').setAttribute('aria-expanded', String(tray === 'together'));
  sounds.wake();
  sounds.play('open');
}

function closeBox() {
  box.classList.remove('open');
  box.querySelector('.home-choices').inert = true;
  $('together').setAttribute('aria-expanded', 'false');
}

function play(fresh) {
  if (opening) return;
  opening = true;
  openBox('play');
  setTimeout(() => {
    opening = false;
    openGame(chosen, fresh);
  }, REDUCED ? 0 : OPENING);
}

function toggleTogether() {
  if (box.dataset.tray === 'together' && box.classList.contains('open')) closeBox();
  else openBox('together');
}

function onKey(event) {
  if (menu.hidden || opening) return;
  if (event.key === 'Escape') {
    closeBox();
    stopAsking();
  }
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
}

function stopAsking() {
  strip.querySelectorAll('.home-ask').forEach(ask => { ask.hidden = true; });
}

/* A tap in the list opens the game. */
function tapGame(id) {
  stopAsking();
  if (!isList()) {
    choose(id);
    return;
  }
  closeBox();
  if (inProgress(id)) {
    $(`card-${id}`).nextElementSibling.hidden = false;
    $(`card-${id}`).nextElementSibling.firstElementChild.focus();
    sounds.play('card', 0.6);
  } else {
    openFromList(id, true);
  }
}

function openFromList(id, fresh) {
  sounds.wake();
  sounds.play('open');
  openGame(id, fresh);
}

function followSwipes() {
  let startX = 0;
  box.addEventListener('pointerdown', event => { startX = event.clientX; });
  box.addEventListener('pointerup', event => {
    const moved = event.clientX - startX;
    if (box.classList.contains('open')) return;
    if (Math.abs(moved) > SWIPE) step(moved < 0 ? 1 : -1);
    else if (Math.abs(moved) < TAP) play(!inProgress(chosen));
  });
}

/* Each label ticks past under your finger. */
function middleLabel() {
  const label = strip.querySelector('li:not([hidden])');
  const gap = parseFloat(getComputedStyle(strip).columnGap);
  return Math.round(strip.scrollLeft / (label.offsetWidth + gap));
}

function followStrip() {
  let last = 0;
  for (const type of ['touchstart', 'pointerdown', 'wheel']) strip.addEventListener(type, () => { fingerScroll = true; }, { passive: true });
  strip.addEventListener('scroll', () => {
    const now = middleLabel();
    if (now !== last && fingerScroll) sounds.play('tick', 0.7);
    last = now;
  }, { passive: true });
}

export function refreshHome() {
  order = homeOrder();
  chosen = lastPlayed() || order[0];
  drawStrip();
  showKind(kind);
  closeBox();
  showChosen();
  startAtChosen();
}

export function readLayout() {
  listed = localStorage.getItem(LAYOUT) === 'list';
  showLayout();
}

export function startHome(open) {
  openGame = open;
  readLayout();
  strip.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { game, go, of } = button.dataset;
    if (game) tapGame(game);
    else openFromList(of, go === 'new');
  });
  $('kinds').addEventListener('click', event => {
    const button = event.target.closest('[data-kind]');
    if (button) showKind(button.dataset.kind);
  });
  $('play').addEventListener('click', () => play(!inProgress(chosen)));
  $('fresh').addEventListener('click', () => play(true));
  $('together').addEventListener('click', toggleTogether);
  $('layout').addEventListener('click', changeLayout);
  box.querySelector('a[href="#table"]').addEventListener('click', () => { app.wanted = isList() ? '' : chosen; });
  document.addEventListener('keydown', onKey);
  bindSoundButton($('homeSound'));
  followSwipes();
  followStrip();
}
