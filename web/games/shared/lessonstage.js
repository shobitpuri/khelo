import { cardHtml } from './cards.js';
import { stdFace } from './deck.js';
import { createDie } from './die.js';
import { REDUCED, esc } from './util.js';

const MOVE_MS = 560;
const HOP_MS = 240;
const FLIP_MS = 130;
const ROLL_MS = 880;
const LETTER_MS = 34;
/* The part of the reading time before something moves. */
const HEARD = 0.5;
const LAST_LOOK_MS = 700;
const FINGER = '<span aria-hidden="true">\u{1F446}</span>';

const listOf = names => (Array.isArray(names) ? names : [names]);

/* The stage of one scene: 100 wide, 62 high. Everything on it has a name. */
export function createStage(box, caption, sounds, clock) {
  const pieces = new Map();
  const { wait } = clock;
  let hurrying = false;
  let readBy = 0;

  function play(sound, volume = 0.7) {
    if (!hurrying) sounds.play(sound, volume);
  }

  function animate(el, frames, options) {
    if (!hurrying && !REDUCED) el.animate(frames, options);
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
      if (hurrying) piece.el.remove();
      else setTimeout(() => piece.el.remove(), 240);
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
    if (sound) play(sound);
  }

  async function hop(name, spots) {
    for (const [x, y] of spots) {
      animate(el(name).firstElementChild, { translate: ['0 0', '0 -28%', '0 0'] }, { duration: HOP_MS, easing: 'ease-out' });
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
    const turning = { duration: FLIP_MS, easing: 'ease-in-out' };
    animate(inside.firstElementChild, { scale: ['1 1', '0 1'] }, { ...turning, fill: 'forwards' });
    await wait(FLIP_MS);
    inside.innerHTML = cardHtml(face || (id ? stdFace(id) : null));
    animate(inside.firstElementChild, { scale: ['0 1', '1 1'] }, turning);
    play('card', 0.6);
    await wait(FLIP_MS);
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
    play('dice');
    if (hurrying) dice[name].show(value);
    else dice[name].roll(value);
    await wait(ROLL_MS);
  }

  /* ---------- words ---------- */

  const readingTime = () => 500 + caption.textContent.length * LETTER_MS;

  function write(text) {
    caption.innerHTML = `<span>${text}</span>`;
    readBy = clock.now() + readingTime();
  }

  /* Words stay until they are read, but nothing else waits for them. */
  const read = () => wait(Math.max(0, readBy - clock.now()));

  const face = (value, name = 'die') => dice[name].show(value);

  /* Things start to move while people read. */
  async function say(text) {
    await read();
    write(text);
    await wait(readingTime() * HEARD);
  }

  async function finish() {
    await read();
    await wait(LAST_LOOK_MS);
  }

  function note(name, text, x, y, cls = '') {
    return add(name, `<span>${text}</span>`, x, y, { cls: `note ${cls}` });
  }

  async function stamp(text, x = 50, y = 28) {
    add('stamp', `<span>${esc(text)}</span>`, x, y, { cls: 'stampword', turn: -7 });
    play('stamp');
    await wait(900);
    remove('stamp');
  }

  const mark = (names, on = true) => listOf(names).forEach(name => el(name).classList.toggle('l-lit', on));
  const dim = (names, on = true) => listOf(names).forEach(name => el(name).classList.toggle('l-faded', on));

  /* ---------- the finger ---------- */

  /* Shows what a player would tap, while the words say why. */
  async function tap(text, name, sound = 'tick') {
    const { x, y } = pieces.get(name);
    await read();
    write(text);
    if (!pieces.has('finger')) add('finger', FINGER, 88, 74, { cls: 'finger' });
    el(name).classList.add('l-here');
    await wait(readingTime() * HEARD);
    await move('finger', x + 1, y + 6, { ms: 460 });
    animate(el('finger').firstElementChild, { scale: ['1', '.8', '1'] }, { duration: 260, easing: 'ease-out' });
    play(sound);
    await wait(240);
    el(name).classList.remove('l-here');
    remove('finger');
  }

  const cleanups = [];

  const moving = () => box.getAnimations({ subtree: true });
  const ends = each => each.effect.getComputedTiming().endTime < Infinity;

  /* While a scene hurries to a moment, nothing glides, fades or sounds. */
  function hurry(on) {
    hurrying = on;
    if (on) {
      box.classList.add('l-still');
      return;
    }
    box.classList.add('l-old');
    pieces.forEach(piece => piece.el.classList.add('l-old'));
    box.getBoundingClientRect();
    box.classList.remove('l-still');
    moving().filter(ends).forEach(each => each.finish());
  }

  const freeze = on => moving().forEach(each => (on ? each.pause() : each.play()));
  const pace = speed => moving().filter(each => each.playbackRate !== speed).forEach(each => { each.playbackRate = speed; });

  function stop() {
    clock.stop();
    cleanups.forEach(clean => clean());
    Object.values(dice).forEach(each => each.stop());
  }

  return {
    add, remove, el, move, hop, card, flip, die, face, roll, write, read, say, note, stamp, mark, dim, tap, wait, finish, hurry, freeze, pace, stop, box,
    atEnd: clean => cleanups.push(clean),
    html: (name, html) => { el(name).innerHTML = html; },
    sound: play,
    both: (...works) => Promise.all(works)
  };
}
