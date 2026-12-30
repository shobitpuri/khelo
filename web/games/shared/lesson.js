import { cardHtml } from './cards.js';
import { stdFace } from './deck.js';
import { createDie } from './die.js';
import { shake } from './pieces.js';
import { createSounds } from './sounds.js';
import { REDUCED, esc } from './util.js';

const MOVE_MS = 620;
const HOP_MS = 260;
const LETTER_MS = 26;
const NUDGE_MS = 4500;
const OVER = Symbol('this scene is over');

const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const AGAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/></svg>';

const listOf = names => (Array.isArray(names) ? names : [names]);

/* The stage of one scene: 100 wide, 62 high. Everything on it has a name. */
function createStage(box, caption, sounds) {
  const pieces = new Map();
  let over = false;
  let stopAsking = () => {};

  function wait(ms) {
    return new Promise((resolve, reject) => {
      setTimeout(() => (over ? reject(OVER) : resolve()), ms);
    });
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
      piece.el.style.zIndex = 5;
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

  function write(text, asking) {
    caption.innerHTML = `<span>${text}</span>`;
    caption.classList.toggle('l-asking', !!asking);
  }

  const face = (value, name = 'die') => dice[name].show(value);

  /* Gives people time to read before anything moves. */
  async function say(text) {
    write(text);
    await wait(500 + text.replace(/<[^>]+>/g, '').length * LETTER_MS);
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

  /* ---------- the player's turn ---------- */

  /* Waits for a tap on the right thing. A wrong tap says why. */
  function ask(text, right, { wrong = {}, sound = 'tick' } = {}) {
    const good = listOf(right);
    const names = [...new Set([...good, ...Object.keys(wrong)])];
    write(text, true);
    return new Promise((resolve, reject) => {
      const show = () => good.forEach(name => el(name).classList.add('l-here'));
      const nudge = setTimeout(show, names.length > good.length ? NUDGE_MS : 0);
      const finish = () => {
        clearTimeout(nudge);
        stopAsking = () => {};
        for (const name of names) {
          const target = pieces.get(name)?.el;
          if (!target) continue;
          target.classList.remove('l-can', 'l-here');
          target.onclick = target.onkeydown = null;
          ['role', 'tabindex', 'aria-label'].forEach(attribute => target.removeAttribute(attribute));
        }
      };
      const tapped = name => {
        if (!good.includes(name)) {
          shake(el(name));
          write(wrong[name], true);
          show();
          return;
        }
        finish();
        sounds.play(sound, 0.7);
        resolve(name);
      };
      stopAsking = () => {
        finish();
        reject(OVER);
      };
      for (const name of names) {
        const target = el(name);
        target.classList.add('l-can');
        target.setAttribute('role', 'button');
        target.setAttribute('tabindex', '0');
        target.setAttribute('aria-label', target.dataset.label || target.textContent.trim() || name);
        target.dataset.right = good.includes(name) ? 'yes' : '';
        target.onclick = () => tapped(name);
        target.onkeydown = event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          tapped(name);
        };
      }
    });
  }

  const cleanups = [];

  function stop() {
    if (over) return;
    over = true;
    cleanups.forEach(clean => clean());
    stopAsking();
    Object.values(dice).forEach(each => each.stop());
  }

  return {
    add, remove, el, move, hop, card, flip, die, face, roll, write, say, note, stamp, mark, dim, ask, wait, stop, box,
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
  let ready = false;

  host.className = 'lesson';
  root.innerHTML = `<style>${css}</style>
    <div class="lesson on-${colour}">
      <div class="l-stagebox"><div class="l-stage"></div></div>
      <p class="l-caption" aria-live="polite"></p>
      <nav class="lnav">
        <button class="lback" type="button" aria-label="Back">${BACK}</button>
        <button class="lagain" type="button" aria-label="Show it again" disabled>${AGAIN}</button>
        <span class="ldots">${scenes.map((_, k) => `<button type="button" data-k="${k}" aria-label="Part ${k + 1} of ${scenes.length}"><i></i></button>`).join('')}</span>
        <button class="lnext" type="button"></button>
      </nav>
    </div>`;
  const find = selector => root.querySelector(selector);
  const next = find('.lnext');

  async function show(k) {
    stop();
    at = k;
    const last = k === scenes.length - 1;
    const box = document.createElement('div');
    box.className = 'l-stage';
    find('.l-stage').replaceWith(box);
    find('.lagain').disabled = true;
    find('.lback').disabled = k === 0;
    next.textContent = last ? 'Got it' : 'Next';
    next.classList.remove('done');
    root.querySelectorAll('.ldots button').forEach((dot, i) => dot.setAttribute('aria-current', i === k ? 'step' : 'false'));
    host.dataset.scene = k;
    host.dataset.done = '';
    const mine = createStage(box, find('.l-caption'), sounds);
    stage = mine;
    try {
      await scenes[k](mine);
    } catch (error) {
      if (error !== OVER) throw error;
      return;
    }
    if (stage !== mine) return;
    find('.lagain').disabled = false;
    next.classList.add('done');
    host.dataset.done = 'yes';
  }

  function stop() {
    if (stage) stage.stop();
    stage = null;
  }

  function start() {
    if (stage) return;
    ready = true;
    show(0);
    next.focus({ preventScroll: true });
  }

  next.addEventListener('click', () => {
    if (at < scenes.length - 1) show(at + 1);
    else onDone();
  });
  find('.lback').addEventListener('click', () => show(at - 1));
  find('.lagain').addEventListener('click', () => show(at));
  find('.ldots').addEventListener('click', event => {
    const dot = event.target.closest('[data-k]');
    if (dot) show(Number(dot.dataset.k));
  });
  return { el: host, start, stop, show, started: () => ready };
}
