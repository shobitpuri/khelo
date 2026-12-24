import '../games/shared/match.js';
import { createMoments } from '../games/shared/moments.js';
import { PALETTE } from '../games/shared/seats.js';
import { createSounds } from '../games/shared/sounds.js';
import { LABELS, labelArt } from './labels.js';
import { GAMES } from './registry.js';

const LONG_NAME = 16;
const BURN_SECONDS = 15;
const LAST_SECONDS = 10;
const COLOURS = ['red', 'gold', 'teal', 'navy', 'rani', 'leaf'];

const sounds = createSounds(() => true);
const $ = id => document.getElementById(id);

function labelHtml(id, players) {
  const { title } = GAMES[id];
  const size = title.length > LONG_NAME ? ' long' : '';
  const meta = players ? `<span class="m-meta">${players}</span>` : '';
  return `<div class="m-label on-${LABELS[id].colour}">
    <div class="m-pic">${labelArt(id)}</div>
    <div class="m-words"><span class="m-name${size}">${title}</span>${meta}</div>
  </div>`;
}

function boxHtml(id) {
  const dots = PALETTE.slice(0, 4).map(player => `<i class="m-piece" style="--c:${player.c}"></i>`).join('');
  return `<div class="m-tray"><div class="m-sheet dots">${dots}</div></div><div class="m-sleeve">${labelHtml(id, '2–4 players, one screen')}</div>`;
}

function colourHtml(colour) {
  return `<div class="m-page on-${colour}">
    <span>${colour[0].toUpperCase()}${colour.slice(1)}</span>
    <button class="m-go" type="button">Play ${colour}</button>
    <button class="m-go quiet" type="button">Join ${colour}</button>
  </div>`;
}

function pieceHtml(player) {
  return `<i class="m-piece" style="--c:${player.c}" title="${player.label}"></i>`;
}

function toggleBox() {
  const open = $('box').classList.toggle('open');
  if (open) sounds.play('open');
  $('openBox').textContent = open ? 'Close the box' : 'Open the box';
}

function tickAlong(event) {
  sounds.play('tick', event.detail <= LAST_SECONDS ? 1 : 0.4);
}

function lightMatch() {
  $('timer').setAttribute('left', BURN_SECONDS);
}

function addButton(row, name, run) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'm-go';
  button.textContent = name;
  button.addEventListener('click', () => {
    sounds.wake();
    moments.finish();
    run();
  });
  row.append(button);
}

const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

$('box').innerHTML = boxHtml('ludo');
$('labels').innerHTML = Object.keys(LABELS).map(id => labelHtml(id)).join('');
$('colours').innerHTML = COLOURS.map(colourHtml).join('');
$('pieces').innerHTML = PALETTE.map(pieceHtml).join('');
$('openBox').addEventListener('click', toggleBox);
$('light').addEventListener('click', lightMatch);
$('timer').addEventListener('tick', tickAlong);
addButton($('moments'), 'Small', () => moments.small($('moment')));
addButton($('moments'), 'Big', () => moments.big($('moment')));
addButton($('moments'), 'Win', () => moments.win($('moment'), { colour: '#2563e0' }));
for (const name of ['dice', 'piece', 'capture', 'card', 'stamp', 'open', 'tick']) {
  addButton($('sounds'), name[0].toUpperCase() + name.slice(1), () => sounds.play(name));
}
addEventListener('pointerdown', sounds.wake, { once: true });
