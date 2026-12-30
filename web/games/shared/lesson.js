import { cardHtml } from './cards.js';
import { stdFace } from './deck.js';
import { createDie } from './die.js';
import { createSounds } from './sounds.js';
import { REDUCED, esc } from './util.js';

const MOVE_MS = 620;
const HOP_MS = 260;
/* As fast as subtitles in a film. */
const LETTER_MS = 55;
const BEAT_MS = 100;
const FINGER = '<span aria-hidden="true">\u{1F446}</span>';
const OVER = Symbol('this scene is over');

const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.4" height="14" rx="1.4"/><rect x="13.600" y="5" width="4.4" height="14" rx="1.4"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.500v13a1 1 0 0 0 1.500.900l10.500-6.500a1 1 0 0 0 0-1.800L9.500 4.600A1 1 0 0 0 8 5.500Z"/></svg>';
const AGAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/></svg>';

const listOf = names => (Array.isArray(names) ? names : [names]);

/* The stage of one scene: 100 wide, 62 high. Everything on it has a name. */
function createStage(box, caption, sounds, running) {
  const pieces = new Map();
  let over = false;

  /* In short beats, so a pause holds at once. */
  async function wait(ms) {
    for (let left = ms; left > 0; left -= BEAT_MS) {
      await new Promise(resolve => { setTimeout(resolve, Math.min(left, BEAT_MS)); });
      await running();
      if (over) throw OVER;
    }
  }

  function place({ el, x, y, turn, scale }) {
    el.style.transform = `translate(calc(${x}*1cqw),calc(${y}*1cqw)) translate(-50%,-50%) rotate(${turn}deg) scale(${scale})`;
  }

  function add(name, html, x, y, { w = 0, h = 0, turn = 0, scale = 1, cls = '', label = '' } = {}) {
    const el = document.createElement('div');
    el.className = ['lp', ...cls.split(' ').filter(Boolean).map(name => `l-${name}`)].join(' ');
    el.dataset.name = name;
    el.dataset.label = label;
    el.innerHTML = html;
    if (w) el.style.width = `${w}cqw`;
    if (h) el.style.height = `${h}cqw`;
    const piece = { el, x, y, turn, scale };
    remove(name);
    pieces.set(name, piece);
    place(piece);
    box.append(el);
    return el;
  }

  function remove(names) {
    for (const name of listOf(names)) {
      const piece = pieces.get(name);
      if (!piece) continue;
      pieces.delete(name);
      piece.el.classList.add('l-gone');
      setTimeout(() => piece.el.remove(), 240);
    }
  }

  const el = name => pieces.get(name).el;

  async function move(names, x, y, { ms = MOVE_MS, turn, scale, sound = '' } = {}) {
    const moving = listOf(names).map(name => pieces.get(name));
    for (const piece of moving) {
      piece.moves = (piece.moves || 0) + 1;
      Object.assign(piece, { x, y, turn: turn ?? piece.turn, scale: scale ?? piece.scale });
      piece.el.style.transitionDuration = REDUCED ? '1ms' : `${ms}ms`;
      if (piece !== pieces.get('finger')) piece.el.style.zIndex = 5;
      place(piece);
    }
    const counts = moving.map(({ moves }) => moves);
    await wait(ms);
    moving.forEach((piece, k) => { if (piece.moves === counts[k]) piece.el.style.transitionDuration = ''; });
    if (sound) sounds.play(sound, 0.7);
  }

  async function hop(name, spots) {
    for (const [x, y] of spots) {
      if (!REDUCED) el(name).firstElementChild.animate({ translate: ['0 0', '0 -28%', '0 0'] }, { duration: HOP_MS, easing: 'ease-out' });
      await move(name, x, y, { ms: HOP_MS, sound: 'piece' });
    }
  }

  /* A card by its name, like H7. Nothing shows its back. */
  function card(name, id, x, y, { w = 13, face, ...more } = {}) {
    const drawn = cardHtml(face || (id ? stdFace(id) : null));
    const piece = add(name, drawn, x, y, { ...more, cls: `card ${more.cls || ''}` });
    piece.style.setProperty('--cw', `${w}cqw`);
    return piece;
  }

  async function flip(name, id, face) {
    const inside = el(name);
    const turned = scaleX => ({ duration: REDUCED ? 1 : 130, easing: 'ease-in-out', fill: 'forwards', ...scaleX });
    inside.firstElementChild.animate({ scale: ['1 1', '0 1'] }, turned());
    await wait(130);
    inside.innerHTML = cardHtml(face || (id ? stdFace(id) : null));
    inside.firstElementChild.animate({ scale: ['0 1', '1 1'] }, turned());
    sounds.play('card', 0.6);
    await wait(150);
  }

  /* ---------- the die ---------- */

  const dice = {};

  function die(x, y, name = 'die') {
    dice[name] = createDie(() => {});
    dice[name].setReady(false);
    dice[name].show(1);
    add(name, '', x, y, { cls: name === 'die' ? 'dielp' : 'dielp choice', label: name === 'die' ? 'Roll the die' : `A ${name.slice(1)}` }).append(dice[name].el);
  }

  async function roll(value, name = 'die') {
    sounds.play('dice', 0.7);
    await dice[name].roll(value);
    await wait(180);
  }

  /* ---------- words ---------- */

  const readingTime = () => 700 + caption.textContent.length * LETTER_MS;

  function write(text) {
    caption.innerHTML = `<span>${text}</span>`;
  }

  const face = (value, name = 'die') => dice[name].show(value);

  /* Gives people time to read before anything moves. */
  async function say(text) {
    write(text);
    await wait(readingTime());
  }

  function note(name, text, x, y, cls = '') {
    return add(name, `<span>${text}</span>`, x, y, { cls: `note ${cls}` });
  }

  async function stamp(text, x = 50, y = 28) {
    add('stamp', `<span>${esc(text)}</span>`, x, y, { cls: 'stampword', turn: -7 });
    sounds.play('stamp', 0.7);
    await wait(1000);
    remove('stamp');
  }

  const mark = (names, on = true) => listOf(names).forEach(name => el(name).classList.toggle('l-lit', on));
  const dim = (names, on = true) => listOf(names).forEach(name => el(name).classList.toggle('l-faded', on));

  /* ---------- the finger ---------- */

  /* Shows what a player would tap, once the words are read. */
  async function tap(text, name, sound = 'tick') {
    const { x, y } = pieces.get(name);
    write(text);
    if (!pieces.has('finger')) add('finger', FINGER, 88, 74, { cls: 'finger' });
    el(name).classList.add('l-here');
    await wait(readingTime());
    await move('finger', x + 1, y + 6, { ms: 520 });
    el('finger').firstElementChild.animate({ scale: ['1', '.8', '1'] }, { duration: 260, easing: 'ease-out' });
    sounds.play(sound, 0.7);
    await wait(240);
    el(name).classList.remove('l-here');
    remove('finger');
  }

  const cleanups = [];

  function stop() {
    if (over) return;
    over = true;
    cleanups.forEach(clean => clean());
    Object.values(dice).forEach(each => each.stop());
  }

  return {
    add, remove, el, move, hop, card, flip, die, face, roll, write, say, note, stamp, mark, dim, tap, wait, stop, box, readingTime,
    atEnd: clean => cleanups.push(clean),
    html: (name, html) => { el(name).innerHTML = html; },
    sound: (name, volume = 0.7) => sounds.play(name, volume),
    both: (...works) => Promise.all(works)
  };
}

/* A lesson: scenes with a caption, one after the other. */
export function createLesson({ css, scenes, colour, quiet, onDone }) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const sounds = createSounds(() => !quiet);
  let at = 0;
  let stage = null;
  let paused = false;
  let goOn = () => {};

  host.className = 'lesson';
  root.innerHTML = `<style>${css}</style>
    <div class="lesson on-${colour}">
      <div class="l-stagebox"><div class="l-stage"></div></div>
      <p class="l-caption" aria-live="polite"></p>
      <nav class="lnav">
        <button class="lback" type="button" aria-label="Back">${BACK}</button>
        <button class="lpause" type="button"></button>
        <span class="ldots">${scenes.map((_, k) => `<button type="button" data-k="${k}" aria-label="Part ${k + 1} of ${scenes.length}"><i></i></button>`).join('')}</span>
        <button class="lnext" type="button"></button>
      </nav>
    </div>`;
  const find = selector => root.querySelector(selector);
  const next = find('.lnext');
  const pause = find('.lpause');

  /* Resolves at once, or when somebody taps play. */
  const running = () => (paused ? new Promise(resolve => { goOn = resolve; }) : null);

  function drawPause(state) {
    const [icon, name] = { play: [PAUSE, 'Pause'], pause: [PLAY, 'Play'], end: [AGAIN, 'Show it again'] }[state];
    pause.innerHTML = icon;
    pause.setAttribute('aria-label', name);
    host.dataset.state = state;
  }

  function setPaused(next) {
    paused = next;
    drawPause(paused ? 'pause' : 'play');
    if (!paused) goOn();
  }

  /* Plays one part, and then the next by itself. */
  async function show(k) {
    stop();
    at = k;
    const last = k === scenes.length - 1;
    const box = document.createElement('div');
    box.className = 'l-stage';
    find('.l-stage').replaceWith(box);
    find('.lback').disabled = k === 0;
    next.textContent = last ? 'Got it' : 'Next';
    next.classList.remove('done');
    root.querySelectorAll('.ldots button').forEach((dot, i) => dot.setAttribute('aria-current', i === k ? 'step' : 'false'));
    host.dataset.scene = k;
    host.dataset.done = '';
    setPaused(false);
    const mine = createStage(box, find('.l-caption'), sounds, running);
    stage = mine;
    try {
      await scenes[k](mine);
      host.dataset.done = 'yes';
      await mine.wait(mine.readingTime());
    } catch (error) {
      if (error !== OVER) throw error;
      return;
    }
    if (!last) show(k + 1);
    else {
      next.classList.add('done');
      drawPause('end');
    }
  }

  function stop() {
    if (stage) stage.stop();
    stage = null;
    paused = false;
    goOn();
  }

  function start() {
    if (stage) return;
    show(0);
    next.focus({ preventScroll: true });
  }

  next.addEventListener('click', () => {
    if (at < scenes.length - 1) show(at + 1);
    else onDone();
  });
  find('.lback').addEventListener('click', () => show(at - 1));
  pause.addEventListener('click', () => {
    if (host.dataset.state === 'end') show(0);
    else setPaused(!paused);
  });
  find('.ldots').addEventListener('click', event => {
    const dot = event.target.closest('[data-k]');
    if (dot) show(Number(dot.dataset.k));
  });
  return { el: host, start, stop };
}
