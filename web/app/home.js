import { createSounds } from '../games/shared/sounds.js';
import { matchBars } from '../games/shared/bars.js';
import { bindSoundButton } from '../games/shared/mute.js';
import { REDUCED } from '../games/shared/util.js';
import { RULES, app } from '../online/core.js';
import { LABELS, labelArt } from './labels.js';
import { loadGame } from './loader.js';
import { homeOrder, inProgress } from './progress.js';
import { GAMES } from './registry.js';

const LONG_NAME = 16;
const SWIPE = 40;
const OPENING = 420;
const SLIDE = { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' };

const $ = id => document.getElementById(id);
const menu = $('menu');
const box = $('box');
const strip = $('strip');
const sounds = createSounds();

let chosen = '';
let seats = 1;
let order = [];
let opening = false;
let fingerScroll = false;
let openGame = () => {};

function seatsText(id) {
  const { min, max } = RULES[id];
  const count = min === max ? `${min}` : `${min}\u2013${max}`;
  return `${count} players, ${GAMES[id].own ? 'own devices' : 'one screen'}`;
}

function drawStrip() {
  strip.innerHTML = order.map(id => `<li><button type="button" id="card-${id}" class="on-${LABELS[id].colour}" data-game="${id}" aria-label="${GAMES[id].title}">${labelArt(id)}<span>${GAMES[id].title}</span></button></li>`).join('');
}

function showChosen() {
  const { title } = GAMES[chosen];
  const saved = inProgress(chosen);
  const name = box.querySelector('.m-name');
  menu.className = `home on-${LABELS[chosen].colour}`;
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
  strip.scrollTo({ left, behavior: REDUCED ? 'auto' : 'smooth' });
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

const seating = () => order.filter(id => RULES[id].max >= seats);

function step(direction) {
  const list = seating();
  const next = list[list.indexOf(chosen) + direction];
  if (next) choose(next);
}

function filterSeats(count) {
  seats = count;
  const list = seating();
  for (const id of order) $(`card-${id}`).parentElement.hidden = !list.includes(id);
  document.querySelectorAll('[data-seats]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.seats) === seats)));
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
  if (event.key === 'Escape') closeBox();
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
}

function followSwipes() {
  let startX = 0;
  box.addEventListener('pointerdown', event => { startX = event.clientX; });
  box.addEventListener('pointerup', event => {
    const moved = event.clientX - startX;
    if (Math.abs(moved) > SWIPE && !box.classList.contains('open')) step(moved < 0 ? 1 : -1);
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
  chosen = order[0];
  drawStrip();
  filterSeats(seats);
  closeBox();
  showChosen();
  strip.scrollLeft = 0;
}

export function startHome(open) {
  openGame = open;
  strip.addEventListener('click', event => {
    const button = event.target.closest('[data-game]');
    if (button) choose(button.dataset.game);
  });
  $('players').addEventListener('click', event => {
    const button = event.target.closest('[data-seats]');
    if (button) filterSeats(Number(button.dataset.seats));
  });
  $('play').addEventListener('click', () => play(!inProgress(chosen)));
  $('fresh').addEventListener('click', () => play(true));
  $('together').addEventListener('click', toggleTogether);
  box.querySelector('a[href="#table"]').addEventListener('click', () => { app.wanted = chosen; });
  document.addEventListener('keydown', onKey);
  bindSoundButton($('homeSound'));
  followSwipes();
  followStrip();
}
