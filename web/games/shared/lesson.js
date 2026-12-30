import { breath, clockText, createClock, placeAt, startOf } from './film.js';
import { createStage } from './lessonstage.js';
import { createSounds } from './sounds.js';

const HOP_MS = 5000;
const SPEEDS = [1, 1.5, 2, 0.5];
const SPEED_KEY = 'khelo-lesson-speed';
/* After a break, like another app, the film doesn't jump. */
const LONGEST_FRAME_MS = 100;

const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5.5" y="4.5" width="4.8" height="15" rx="1.4"/><rect x="13.7" y="4.5" width="4.8" height="15" rx="1.4"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 5v14a1.1 1.1 0 0 0 1.7.9l11-7a1.1 1.1 0 0 0 0-1.8l-11-7A1.1 1.1 0 0 0 7.5 5Z"/></svg>';
const AGAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/></svg>';
const back = '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>';
const hopIcon = flipped => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"${flipped ? ' transform="matrix(-1 0 0 1 24 0)"' : ''}>${back}</g><text x="12" y="15.6" text-anchor="middle" font-size="9.5" font-weight="800" fill="currentColor">5</text></svg>`;

const STATES = { play: [PAUSE, 'Pause'], pause: [PLAY, 'Play'], end: [AGAIN, 'Watch again'] };

const frame = () => new Promise(resolve => { requestAnimationFrame(resolve); });

function savedSpeed() {
  const speed = Number(localStorage.getItem(SPEED_KEY));
  return SPEEDS.includes(speed) ? speed : 1;
}

/* The scenes of a lesson as one film, with a player around it. */
export function createLesson({ css, scenes, colour, quiet, onDone }) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const sounds = createSounds(() => !quiet);
  let lengths = null;
  let total = 0;
  let at = 0;
  let clock = null;
  let stage = null;
  let state = 'pause';
  let speed = savedSpeed();
  let turn = 0;
  let goal = null;
  let seeking = null;

  host.className = 'lesson';
  root.innerHTML = `<style>${css}</style>
    <div class="lesson on-${colour}">
      <div class="l-stagebox">
        <div class="l-stage"></div>
        <button class="lscreen" type="button" tabindex="-1" aria-hidden="true"><span>${PAUSE}</span></button>
        <div class="lend" hidden>
          <button class="lagain" type="button">${AGAIN}Watch again</button>
          <button class="ldone" type="button">Got it</button>
        </div>
      </div>
      <p class="l-caption" aria-live="polite"></p>
      <div class="lbar">
        <div class="lparts"></div>
        <i class="lknob"></i>
        <input type="range" min="0" value="0" aria-label="Place in the film">
      </div>
      <nav class="lnav">
        <button class="lplay" type="button"></button>
        <button class="lhop" data-by="${-HOP_MS}" type="button" aria-label="Back 5 seconds">${hopIcon(false)}</button>
        <button class="lhop" data-by="${HOP_MS}" type="button" aria-label="On 5 seconds">${hopIcon(true)}</button>
        <span class="ltime"></span>
        <button class="lspeed" type="button"></button>
      </nav>
    </div>`;
  const find = selector => root.querySelector(selector);
  const bar = find('.lbar');
  const slider = find('.lbar input');

  /* ---------- what it shows ---------- */

  const time = () => (goal === null ? startOf(lengths, at) + clock.now() : goal);

  function draw() {
    const now = Math.min(time(), total);
    root.querySelectorAll('.lparts i').forEach((part, k) => {
      const done = (now - startOf(lengths, k)) / lengths[k];
      part.style.setProperty('--done', Math.min(1, Math.max(0, done)).toFixed(4));
    });
    bar.style.setProperty('--at', (now / total).toFixed(4));
    const text = `${clockText(now)} / ${clockText(total)}`;
    if (find('.ltime').textContent === text) return;
    find('.ltime').textContent = text;
    slider.value = now;
    slider.setAttribute('aria-valuetext', text);
  }

  function setState(next) {
    state = next;
    const [icon, name] = STATES[state];
    find('.lplay').innerHTML = icon;
    find('.lplay').setAttribute('aria-label', name);
    find('.lend').hidden = state !== 'end';
    host.dataset.state = state;
  }

  function drawSpeed() {
    find('.lspeed').textContent = `${speed}\u00d7`;
    find('.lspeed').setAttribute('aria-label', `Speed ${speed}`);
  }

  /* ---------- the film ---------- */

  async function perform(scene, on) {
    await scene(on);
    await on.finish();
  }

  /* Every scene once in secret, to know how long it takes. */
  async function measure() {
    const silent = { play() {} };
    const all = [];
    for (const scene of scenes) {
      const own = createClock();
      const hidden = createStage(document.createElement('div'), document.createElement('p'), silent, own);
      hidden.hurry(true);
      perform(scene, hidden);
      await breath();
      all.push(await own.toTheEnd());
      hidden.stop();
    }
    return all;
  }

  function leave() {
    if (stage) stage.stop();
    stage = null;
  }

  async function enter(k, hurrying) {
    leave();
    at = k;
    host.dataset.scene = k;
    const box = document.createElement('div');
    box.className = 'l-stage';
    find('.l-stage').replaceWith(box);
    clock = createClock();
    stage = createStage(box, find('.l-caption'), sounds, clock);
    stage.hurry(hurrying);
    perform(scenes[k], stage);
    await breath();
  }

  async function goOn(ms) {
    const next = clock.now() + ms;
    if (next < lengths[at]) await clock.goTo(next);
    else if (at < scenes.length - 1) await enter(at + 1, false);
    else pause('end');
  }

  async function play() {
    if (state === 'end') await seek(0);
    const mine = ++turn;
    setState('play');
    stage.freeze(false);
    let last = await frame();
    while (mine === turn) {
      const now = await frame();
      if (mine !== turn) return;
      await goOn(Math.min(now - last, LONGEST_FRAME_MS) * speed);
      last = now;
      if (mine !== turn) return;
      stage.pace(speed);
      draw();
    }
  }

  function pause(next = 'pause') {
    turn++;
    setState(next);
    if (stage) stage.freeze(true);
  }

  /* Somebody who drags only waits for the last place they went to. */
  async function reach() {
    while (goal !== null) {
      const wanted = goal;
      const { k, into } = placeAt(lengths, wanted);
      if (k !== at || into < clock.now()) await enter(k, true);
      stage.hurry(true);
      await clock.goTo(into);
      stage.hurry(false);
      if (goal === wanted) goal = null;
    }
    stage.freeze(true);
  }

  async function seek(to) {
    goal = Math.min(total, Math.max(0, to));
    draw();
    seeking = seeking || reach();
    await seeking;
    seeking = null;
  }

  async function jump(to) {
    const playing = state !== 'pause';
    pause();
    await seek(to);
    if (playing && goal === null) play();
  }

  const toggle = () => (state === 'play' ? pause() : play());

  /* ---------- the controls ---------- */

  const placeOf = ({ clientX }) => {
    const { left, width } = bar.getBoundingClientRect();
    return (clientX - left) / width * total;
  };

  function drag(event) {
    const playing = state !== 'pause';
    const follow = moved => seek(placeOf(moved));
    event.preventDefault();
    slider.focus({ preventScroll: true });
    bar.setPointerCapture(event.pointerId);
    pause();
    follow(event);
    bar.addEventListener('pointermove', follow);
    const letGo = async () => {
      bar.removeEventListener('pointermove', follow);
      await seeking;
      if (playing) play();
    };
    bar.addEventListener('lostpointercapture', letGo, { once: true });
  }

  function nextSpeed() {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    localStorage.setItem(SPEED_KEY, speed);
    drawSpeed();
  }

  function onKey(event) {
    const by = { ArrowLeft: -HOP_MS, ArrowRight: HOP_MS }[event.key];
    const space = event.key === ' ' && !event.target.closest('button');
    if (!by && !space) return;
    event.preventDefault();
    event.stopPropagation();
    if (by) jump(time() + by);
    else toggle();
  }

  bar.addEventListener('pointerdown', drag);
  slider.addEventListener('input', () => jump(Number(slider.value)));
  root.addEventListener('keydown', onKey);
  find('.lplay').addEventListener('click', toggle);
  find('.lscreen').addEventListener('click', toggle);
  find('.lagain').addEventListener('click', play);
  find('.ldone').addEventListener('click', onDone);
  find('.lspeed').addEventListener('click', nextSpeed);
  root.querySelectorAll('.lhop').forEach(button => button.addEventListener('click', () => jump(time() + Number(button.dataset.by))));
  setState('pause');
  drawSpeed();

  /* ---------- the window opens and shuts ---------- */

  let open = false;

  async function start() {
    if (open) return;
    open = true;
    if (!lengths) {
      const measured = await measure();
      lengths = measured;
      total = startOf(lengths, lengths.length);
      slider.max = total;
      find('.lparts').innerHTML = lengths.map(length => `<i style="flex-grow:${length}"></i>`).join('');
    }
    if (!open || stage) return;
    await enter(0, false);
    find('.lplay').focus({ preventScroll: true });
    play();
  }

  function stop() {
    open = false;
    pause();
    leave();
  }

  /* For tests: somebody who watches at any speed. */
  host.film = { seek: jump, length: () => total };
  return { el: host, start, stop, film: host.film };
}
