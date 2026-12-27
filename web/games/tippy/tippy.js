import { createKit } from '../kit/kit.js';
import { confetti } from '../shared/confetti.js';
import { colourOf } from '../shared/people.js';
import { REDUCED, esc, sleep } from '../shared/util.js';
import { currentTempo } from '../shared/tempo.js';
import { ASK, COLOURS, engine, starsText } from './engine.js';
import { SHUT, createModel } from './model.js';
import { ACROSS, FLAPS, FLAT, UPRIGHT, flapOf, numbersSeen } from './paper.js';

const MOST_STARS = 5;
const SHUT_FOR = 0.34;
const CORNER_MS = 170;
const BEAT_MS = 190;
const FLAP_OPEN = 2.55;
const SHEET_OPEN = 3.05;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.600l2.900 6 6.600.900-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.500l6.600-.900Z"/></svg>';

const lean = ([right, down]) => ({ right, down });
const allFlaps = angle => Object.fromEntries(FLAPS.map((_, k) => [`flap${k}`, angle]));
const inHand = { tilt: 0.24, zoom: 1.16, panX: 0, panY: 0 };
const fromAbove = { tilt: 0.12, zoom: 1.2, panX: 0, panY: 0 };

export function mount(root, ctx) {
  const GAME = {
    title: 'Tippy Tippy Top',
    sides: true,
    people: true,
    steady: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Pick a colour. The paper opens and shuts once for each of its letters.</li>
      <li>Pick one of the four numbers you see. It opens and shuts that many times.</li>
      <li>Pick a number again. This time its flap is lifted, and you read what is under it.</li>
      <li>There can be fortunes, answers or dares inside. For answers, think of a yes or no question first.</li>
      <li>Everything comes with 1 to 5 stars. For a dare you only get them if you do it.</li>
    </ul>
    <h3>Alone</h3><ul><li>Go on for as long as you like, then tap Finish.</li></ul>
    <h3>Together</h3><ul><li>Take turns. The most stars after the last turn win.</li></ul>`
  };
  const { table } = ctx;
  let kit = null;
  let box = null;
  let model = null;
  let game = 0;
  let said = '';
  let read = '';
  let timers = [];

  const later = (work, ms) => timers.push(setTimeout(work, REDUCED ? 0 : ms / currentTempo()));

  function stopWaiting() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  /* ---------- the words above the paper ---------- */

  const chantHtml = () => ASK.split(', ').map((line, k) => `<span>${line.split(' ').map((word, w) => `<i style="--beat:${k * 3 + w}">${esc(word)}${k ? '' : w === 2 ? ',' : ''}</i>`).join(' ')}</span>`).join('');
  const tilesHtml = says => says.map(say => `<b>${esc(say)}</b>`).join('');

  /* Says it with one letter or number for each time the paper opens. */
  function say(says, count, chanting = false) {
    const line = box.querySelector('.tpsay');
    const key = says.join('');
    if (said !== key) {
      said = key;
      line.innerHTML = says.length ? tilesHtml(says) : chantHtml();
      line.className = `tpsay ${says.length ? 'tiles' : 'chant'}${chanting ? ' new' : ''}`;
    }
    line.querySelectorAll('b').forEach((tile, k) => {
      tile.classList.toggle('lit', k < count);
      tile.classList.toggle('now', k === count - 1);
    });
  }

  function chant() {
    [0, 1, 2, 3.4, 4.4].forEach((beat, k) => later(() => model.push(k % 2 ? 'down' : 'right', 3.2), beat * BEAT_MS));
  }

  /* ---------- the chit with the message ---------- */

  function chitHtml(G) {
    const { n, stars, text } = G.told;
    const drawn = Array.from({ length: MOST_STARS }, (_, k) => `<i class="${k < stars ? 'won' : ''}" style="--k:${k}">${STAR}</i>`).join('');
    return `<small>${n}</small><p>${esc(text)}</p><span role="img" aria-label="${starsText(stars)}">${drawn}</span>`;
  }

  /* The chit comes from under the flap, and goes back there. */
  function underFlap(n) {
    const [x, y] = model.flapPoint(n);
    const { width } = box.querySelector('.tptoy svg').getBoundingClientRect();
    const scale = box.offsetWidth / box.getBoundingClientRect().width || 1;
    return `translate(${(x / 260 * width * scale).toFixed(1)}px,${(y / 260 * width * scale).toFixed(1)}px)`;
  }

  function showChit(G, moving) {
    const chit = box.querySelector('.tpchit');
    const key = `${G.turns.join()}|${G.told.n}`;
    if (read === key) return;
    read = key;
    chit.innerHTML = chitHtml(G);
    chit.hidden = false;
    chit.classList.toggle('new', moving && !REDUCED);
    if (!moving || REDUCED) return;
    chit.animate([
      { transform: `${underFlap(G.told.n)} rotate(-14deg) scale(.22,.08)`, opacity: 0.6 },
      { transform: 'translate(0,-6%) rotate(2deg) scale(1.04,.5)', opacity: 1, offset: 0.55 },
      { transform: 'none', opacity: 1 }
    ], { duration: 620, easing: 'cubic-bezier(.23,1,.32,1)' });
    if (G.told.stars === MOST_STARS) later(() => confetti(root.getElementById('confetti'), [colourOf(G, G.turn), 'var(--gold)', 'var(--paper)']), 380);
  }

  function hideChit(n) {
    const chit = box.querySelector('.tpchit');
    read = '';
    if (chit.hidden) return;
    const gone = () => { chit.hidden = !read; };
    if (REDUCED || !n) gone();
    else chit.animate([{ transform: 'none', opacity: 1 }, { transform: `${underFlap(n)} rotate(-10deg) scale(.2,.08)`, opacity: 0 }], { duration: 230, easing: 'cubic-bezier(.77,0,.175,1)' }).finished.then(gone, gone);
  }

  /* ---------- where the paper is ---------- */

  const opened = way => lean(way === 1 ? ACROSS : way === 2 ? UPRIGHT : SHUT);

  function lifted(n) {
    const [x, y] = FLAPS[flapOf(n)];
    return { ...lean(FLAT), ...allFlaps(0), [`flap${flapOf(n)}`]: FLAP_OPEN, tilt: 0.2, zoom: 0.84, panX: -x * 0.4, panY: -y * 0.42 };
  }

  function poseOf(G) {
    if (G.told) return lifted(G.told.n);
    return { ...opened(G.way), ...allFlaps(0), ...(G.way ? fromAbove : inHand) };
  }

  function offerPicks(G) {
    const mine = kit.viewer() >= 0 && !G.over && G.turn === kit.viewer() && !table.busy();
    if (!mine || G.told) model.offer({});
    else if (G.phase === 'colour') model.offer({ kind: 'colour', of: [0, 1, 2, 3], names: G.colours.map(colour => COLOURS[colour].name) });
    else model.offer({ kind: 'number', of: numbersSeen(G.way), names: numbersSeen(G.way).map(n => `Number ${n}`) });
  }

  function pick(kind, k) {
    kit.sounds.wake();
    model.mark(kind + k);
    model.push('hop', 1.6);
    table.act(kind === 'colour' ? { a: 'colour', k } : { a: 'number', n: k });
  }

  /* A school notebook page folds itself: corners in, then up into your fingers. */
  function foldFromPage() {
    if (REDUCED) return;
    model.jump({ ...lean(FLAT), ...allFlaps(SHEET_OPEN), tilt: 0.1, zoom: 0.6, panX: 0, panY: 0 });
    FLAPS.forEach((_, k) => later(() => model.to({ [`flap${k}`]: 0 }), 260 + k * CORNER_MS));
    later(() => model.to({ ...lean(SHUT), ...inHand }), 260 + 5 * CORNER_MS);
    later(chant, 1500);
  }

  function build(center, G) {
    stopWaiting();
    if (model) model.stop();
    center.innerHTML = `<div class="tp"><div class="tpsay" aria-live="polite"></div><div class="tptoy"><canvas aria-hidden="true"></canvas><svg viewBox="-130 -130 260 260" role="group" aria-label="Folded paper"></svg></div><div class="tpchit" hidden></div></div>`;
    box = center.firstElementChild;
    model = createModel(box.querySelector('.tptoy'), { colours: G.colours.map(colour => COLOURS[colour]), onPick: pick, still: REDUCED });
    game = G.started;
    said = null;
    read = '';
    model.jump(poseOf(G));
  }

  function drawCenter(center, G) {
    if (!G) {
      center.innerHTML = '';
      box = null;
      return;
    }
    const fresh = !box || !box.isConnected || game !== G.started;
    if (fresh) build(center, G);
    const starting = G.phase === 'colour' && !G.turns.some(Boolean);
    if (fresh && starting) foldFromPage();
    else if (!fresh) model.to(poseOf(G));
    if (G.phase === 'count') {
      model.offer({});
      return;
    }
    const spelled = G.phase === 'number' || G.phase === 'flap';
    const says = !spelled ? [] : G.phase === 'number' ? [...COLOURS[G.colours[G.colour]].name.toUpperCase()] : Array.from({ length: G.numbers[0] }, (_, k) => String(k + 1));
    if (spelled || G.phase === 'colour') {
      const chanting = said !== says.join('') && !fresh;
      say(says, says.length, !spelled);
      if (!spelled && chanting) chant();
    }
    box.classList.toggle('reading', !!G.told);
    if (G.told) {
      model.mark(`number${G.told.n}`);
      showChit(G, !fresh);
    } else if (!table.busy()) hideChit();
    offerPicks(G);
    if (!table.busy() && !G.told) model.mark('');
  }

  /* ---------- one step ---------- */

  const STEPS = {
    pinch({ way, says, k, ms }) {
      model.offer({});
      say(says, k + 1);
      model.to({ ...lean(SHUT), ...allFlaps(0), ...inHand, tilt: 0.36 });
      model.push('hop', 1.1);
      later(() => model.to({ ...opened(way), tilt: 0.3 }), ms * SHUT_FOR);
    },
    unfold() {
      model.offer({});
      model.to({ ...lean(FLAT), ...allFlaps(0), tilt: 0.22, zoom: 0.95, panX: 0, panY: 0 });
    },
    lift({ n }) {
      model.mark(`number${n}`);
      model.to(lifted(n));
    },
    fold({ n }) {
      hideChit(n);
      model.mark('');
      model.to({ ...allFlaps(0), panX: 0, panY: 0, zoom: 0.95 });
      later(() => model.to({ ...lean(SHUT), ...inHand }), 330);
    }
  };

  async function play(step) {
    if (!box || !STEPS[step.t]) return;
    stopWaiting();
    STEPS[step.t](step);
    await sleep(step.ms);
  }

  const seatInfo = (G, seat) => ({ sub: starsText(G.stars[seat]), count: 0, on: !G.over && G.turn === seat, tag: '' });

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'tippy-v1', engine, drawCenter, play, seatInfo });
  ctx.boot = () => kit.start({});
  ctx.resume = () => {
    if (model) model.dress();
    kit.wake();
  };
}
