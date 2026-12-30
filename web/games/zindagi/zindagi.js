import { createKit } from '../kit/kit.js';
import { wheelSvg } from '../shared/remote.js';
import { colourOf } from '../shared/people.js';
import { REDUCED, esc, sleep } from '../shared/util.js';
import { carSvg } from './car.js';
import { engine } from './engine.js';
import { pictureHtml } from './pictures.js';
import { HEIGHT, SQUARES, START, WIDTH } from './road.js';
import { boardSvg } from './scenery.js';
import { rupees } from './texts.js';

/* The table of Zindagi: the road, the cars on it, and a camera that follows them on a small screen. */

const GAME = {
  title: 'Zindagi',
  min: 2,
  max: 6,
  defaultCpus: 3,
  levels: true,
  steady: true,
  rules: `
    <p>Drive from your first day out of school to your favourite chair. Along the way: a job, a wedding, a house, children, pets, and plenty of surprises. The richest one at the end wins.</p>
    <h3>Your turn</h3>
    <ul>
      <li>Start with college, which costs ₹1 lakh but leads to better jobs, or go straight to work.</li>
      <li>Spin the wheel and drive that far. At a red stop sign you always stop, do what it says, and spin again.</li>
      <li>Every payday you pass pays your salary. Land on one for ₹1 lakh more.</li>
      <li>Your job has a number. When somebody else spins it, you get ₹20,000.</li>
    </ul>
    <h3>On the road</h3>
    <ul>
      <li><b>Lightning:</b> an action card. <b>Paw:</b> a pet. Both are worth ₹1 lakh each at the end.</li>
      <li><b>House:</b> look at two houses and buy one, or sell one of yours. Odd or even on the wheel decides the price.</li>
      <li><b>Clover:</b> the lucky wheel. Pick two numbers, everyone else gets one. The first number to come up wins ₹2 lakh.</li>
      <li><b>Wedding:</b> spin for gifts. Odd is ₹50,000 from everyone, even is ₹1 lakh.</li>
      <li><b>Children:</b> worth ₹50,000 each at the end, and the back seat gets louder.</li>
      <li>Out of money? The bank lends ₹50,000 at a time, and wants ₹60,000 back at the end.</li>
    </ul>
    <h3>The end</h3>
    <p>The first to retire gets ₹4 lakh, then ₹3, ₹2 and ₹1 lakh. When everyone has, houses are sold and everything is counted.</p>
    <p class="credit">Pictures: <a href="https://openmoji.org" target="_blank" rel="noopener">OpenMoji</a>, in our own colours, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</p>`
};

const CAR = 78;
const SQUARE_PX = 40;
const WHOLE_FROM = 0.5;
const SIDE_BY_SIDE = [[0, 0], [0, 15], [0, -15], [-20, 0], [-20, 15], [-20, -15]];
const AT_THE_START = 25;

export function mount(root, ctx) {
  const { table } = ctx;
  let kit = null;
  let box = null;
  let started = 0;
  let camera = null;
  let whole = false;
  let watched = 0;
  const cars = [];
  const placed = [];

  const $ = selector => box.querySelector(selector);

  /* ---------- the camera ---------- */

  /* A big box shows the whole road. A small one shows a part, unless you tap for the whole. */
  function measure() {
    const { clientWidth: width, clientHeight: height } = box;
    const fit = Math.min(width / WIDTH, height / HEIGHT);
    const close = Math.max(SQUARE_PX / 58, height / HEIGHT);
    const small = fit < WHOLE_FROM;
    camera = { width, height, small, unit: small && !whole ? close : fit };
    box.classList.toggle('small', small);
    box.classList.toggle('whole', !small || whole);
    box.style.setProperty('--u', `${camera.unit}px`);
  }

  const within = (value, size, room) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, value)));

  function lookAt({ x, y }) {
    const { width, height, unit } = camera;
    const left = within(width / 2 - x * unit, WIDTH * unit, width);
    const top = within(height / 2 - y * unit, HEIGHT * unit, height);
    return `translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`;
  }

  function moveCamera(place, ms = 0) {
    const board = $('.zboard');
    const to = lookAt(place);
    const from = getComputedStyle(board).transform;
    board.getAnimations().forEach(animation => animation.cancel());
    board.style.transform = to;
    if (ms && !REDUCED && from !== 'none') board.animate([{ transform: from }, { transform: to }], { duration: ms, easing: 'cubic-bezier(.4,0,.2,1)' });
  }

  /* ---------- cars ---------- */

  /* Cars on the same square stand beside each other. */
  function slotOf(G, seat) {
    return G.pos.slice(0, seat).filter(at => at === G.pos[seat]).length;
  }

  function placeOf(at, slot, count = 1) {
    const { x, y, turn } = SQUARES[at];
    if (at === START) return { x: x + (slot - (count - 1) / 2) * AT_THE_START, y, turn };
    const [ahead, side] = SIDE_BY_SIDE[slot % SIDE_BY_SIDE.length];
    return { x: x + Math.cos(turn) * ahead - Math.sin(turn) * side, y: y + Math.sin(turn) * ahead + Math.cos(turn) * side, turn };
  }

  /* The short way round, so a car never spins on its roof. */
  function nearestTurn(turn, before) {
    return before + Math.atan2(Math.sin(turn - before), Math.cos(turn - before));
  }

  const poseOf = ({ x, y, turn }, hop = 1) => `translate(${(x * camera.unit).toFixed(1)}px,${(y * camera.unit).toFixed(1)}px) rotate(${turn.toFixed(3)}rad) scale(${hop})`;

  function dressCar(G, seat) {
    const family = [colourOf(G, seat), G.married[seat], G.kids[seat], G.pets[seat].length].join();
    if (cars[seat].dataset.family === family) return;
    const grew = !!cars[seat].dataset.family;
    cars[seat].dataset.family = family;
    cars[seat].innerHTML = carSvg({ color: colourOf(G, seat), married: G.married[seat], kids: G.kids[seat], pets: G.pets[seat].length });
    if (grew && !REDUCED) cars[seat].firstChild.animate({ scale: [1, 1.5, 1] }, { duration: 520, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  }

  function parkCars(G) {
    cars.forEach((car, seat) => {
      dressCar(G, seat);
      const place = placeOf(G.pos[seat], slotOf(G, seat), G.pos.filter(at => at === START).length);
      place.turn = nearestTurn(place.turn, placed[seat] ? placed[seat].turn : place.turn);
      placed[seat] = place;
      car.style.transform = poseOf(place);
      car.classList.toggle('on', !G.over && G.turn === seat);
    });
  }

  async function driveCar({ seat, path, ms }) {
    const from = placed[seat];
    const stops = [from];
    path.forEach(at => {
      const place = placeOf(at, 0);
      stops.push({ ...place, turn: nearestTurn(place.turn, stops[stops.length - 1].turn) });
    });
    const last = stops[stops.length - 1];
    placed[seat] = last;
    cars[seat].style.transform = poseOf(last);
    cars[seat].style.zIndex = 9;
    if (camera.small && !whole) moveCamera(last, ms);
    if (!REDUCED) {
      const frames = stops.flatMap((place, k) => (k ? [{ transform: poseOf(middle(stops[k - 1], place), 1.16) }, { transform: poseOf(place) }] : [{ transform: poseOf(place) }]));
      cars[seat].animate(frames, { duration: ms, easing: 'linear' });
      path.forEach((_, k) => setTimeout(() => ctx.active() && kit.sounds.play('piece', 0.35), (k + 1) * ms / path.length));
    }
    await sleep(ms);
    cars[seat].style.zIndex = '';
  }

  const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, turn: (a.turn + b.turn) / 2 });

  /* ---------- money, cards and the final count ---------- */

  async function showMoney({ changes, ms }) {
    changes.forEach(([seat, amount]) => {
      const note = document.createElement('span');
      note.className = `znote ${amount < 0 ? 'less' : 'more'}`;
      note.textContent = `${amount < 0 ? '−' : '+'}${rupees(Math.abs(amount))}`;
      const { x, y } = placed[seat];
      note.style.transform = `translate(${(x * camera.unit).toFixed(1)}px,${(y * camera.unit).toFixed(1)}px)`;
      $('.zboard').appendChild(note);
      setTimeout(() => note.remove(), 1500);
    });
    await sleep(ms);
  }

  const KINDS = { action: 'Action card', pet: 'A new pet', story: 'On the road', risk: 'Risky road' };

  async function showCard({ kind, art, title, text, money, ms }) {
    const card = $('.zcard');
    const sum = money ? `<strong class="${money < 0 ? 'less' : 'more'}">${money < 0 ? '−' : '+'}${rupees(Math.abs(money))}</strong>` : '';
    card.className = `zcard ${kind}`;
    card.innerHTML = `<small>${KINDS[kind]}</small>${pictureHtml(art)}${title ? `<b>${esc(title)}</b>` : ''}<p>${esc(text)}</p>${sum}`;
    card.hidden = false;
    if (!REDUCED) card.animate([{ transform: 'translate(-50%,-50%) rotate(-9deg) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(1.5deg) scale(1.04)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-50%)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.23,1,.32,1)' });
    await sleep(ms);
  }

  const lineHtml = ([label, amount], k) => `<li style="--k:${k}"><span>${esc(label)}</span><b class="${amount < 0 ? 'less' : ''}">${rupees(amount)}</b></li>`;

  async function showCount(G, { seat, lines, total, ms }) {
    const card = $('.zcard');
    card.className = 'zcard ledger';
    card.innerHTML = `<header>${carSvg({ color: colourOf(G, seat), married: G.married[seat], kids: G.kids[seat], pets: G.pets[seat].length })}<b>${esc(G.players[seat].name)}</b></header><ul>${lines.map(lineHtml).join('')}</ul><strong style="--k:${lines.length + 1}">${rupees(total)}</strong>`;
    card.hidden = false;
    await sleep(ms);
  }

  const hideCard = () => { $('.zcard').hidden = true; };

  /* ---------- drawing ---------- */

  function build(center, G) {
    center.innerHTML = `<div class="zmap"><div class="zboard">${boardSvg()}</div><button type="button" class="zlook" aria-label="See the whole road"></button><div class="zcard" hidden></div></div>`;
    box = center.firstElementChild;
    started = G.started;
    whole = false;
    placed.length = 0;
    cars.length = 0;
    G.players.forEach(() => {
      const car = document.createElement('div');
      car.className = 'zcar';
      car.style.width = `calc(${CAR}*var(--u))`;
      $('.zboard').appendChild(car);
      cars.push(car);
    });
    $('.zlook').addEventListener('click', () => {
      whole = !whole;
      relook();
    });
    new ResizeObserver(relook).observe(box);
    measure();
  }

  function relook() {
    if (!box || !box.isConnected || !box.clientWidth || !table.game) return;
    measure();
    $('.zlook').setAttribute('aria-label', whole ? 'Follow the cars' : 'See the whole road');
    parkCars(table.game);
    moveCamera(placed[watched]);
  }

  /* The big screen has no panel, so the wheel stands under the players. */
  function drawWheel(G) {
    if (table.kind !== 'big') return;
    const tableEl = root.getElementById('tbl');
    const wheel = tableEl.querySelector('.zwheel') || tableEl.appendChild(Object.assign(document.createElement('div'), { className: 'zwheel' }));
    wheel.innerHTML = wheelSvg({ key: `zindagi-${G.started}`, n: G.wheel.n, spins: G.wheel.spins });
  }

  function drawCenter(center, G) {
    if (!G) {
      center.innerHTML = '';
      box = null;
      return;
    }
    if (!box || !box.isConnected || started !== G.started) build(center, G);
    if (!camera.width) measure();
    parkCars(G);
    drawWheel(G);
    if (!table.busy() || watched === G.turn) hideCard();
    if (watched !== G.turn || !table.busy()) {
      watched = G.turn;
      moveCamera(placed[watched], 420);
    }
  }

  async function play(step, G) {
    if (!box) return;
    if (step.t === 'drive') {
      hideCard();
      await driveCar(step);
    } else if (step.t === 'money') await showMoney(step);
    else if (step.t === 'card') await showCard(step);
    else if (step.t === 'count') await showCount(G, step);
  }

  const seatInfo = (G, seat) => ({ sub: rupees(G.cash[seat]), count: 0, on: !G.over && G.turn === seat, out: false, tag: G.retired.includes(seat) ? 'Retired' : '' });

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'zindagi-v1', engine, drawCenter, play, seatInfo });
  ctx.boot = () => kit.start({});
  ctx.resume = () => {
    relook();
    kit.wake();
  };
}
