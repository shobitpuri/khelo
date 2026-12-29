import { carSvg } from '../zindagi/car.js';
import { pictureHtml } from '../zindagi/pictures.js';
import { FACE, PIPS } from './dice.js';
import { currentTempo } from './tempo.js';
import { esc } from './util.js';

export const REMOTE_KINDS = ['dice', 'tokens', 'journey', 'wallet', 'columns', 'wheel', 'offers', 'car', 'stack'];

const seenRolls = {};
const waiting = {};
const shownCash = {};
const seenEvents = {};
const startedAt = {};

function sinceStart(key, ms) {
  const elapsed = performance.now() - (startedAt[key] || -1e9);
  return elapsed < ms ? Math.round(elapsed) : -1;
}

function buzz(pattern) {
  if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(pattern);
}

export function remoteHtml(board, bind, send) {
  if (board.kind === 'dice') return diceHtml(board, bind, send);
  if (board.kind === 'tokens') return tokensHtml(board, bind, send);
  if (board.kind === 'journey') return journeyHtml(board);
  if (board.kind === 'wallet') return walletHtml(board);
  if (board.kind === 'columns') return columnsHtml(board, bind, send);
  if (board.kind === 'wheel') return wheelHtml(board, bind, send);
  if (board.kind === 'offers') return offersHtml(board, bind, send);
  if (board.kind === 'car') return carHtml(board);
  if (board.kind === 'stack') return board.parts.map(part => remoteHtml(part, bind, send)).join('');
  return '';
}

function dieHtml(value, state, delay) {
  const [x, y] = FACE[value || 1];
  const faces = [1, 2, 3, 4, 5, 6].map(n => `<i class="f${n}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(spot => `<b${PIPS[n].includes(spot) ? ' class="on"' : ''}></b>`).join('')}</i>`).join('');
  return `<span class="wdie ${state}" style="--x:${x}deg;--y:${y}deg;animation-delay:-${delay}ms">${faces}</span>`;
}

function diceHtml(board, bind, send) {
  const key = board.key;
  const fresh = key in seenRolls && seenRolls[key] !== board.roll;
  seenRolls[key] = board.roll;
  if (fresh) {
    waiting[key] = false;
    startedAt['dice' + key] = performance.now();
    buzz([18, 40, 18, 40, 30]);
  }
  const elapsed = sinceStart('dice' + key, 1000);
  let state = waiting[key] ? 'spin' : '';
  if (elapsed >= 0) state = 'tumble';
  const tap = () => {
    if (waiting[key]) return;
    waiting[key] = true;
    document.querySelectorAll(`[data-dice="${key}"] .wdie`).forEach(die => { die.className = 'wdie spin'; });
    setTimeout(() => { waiting[key] = false; }, 4000);
    send(board.act);
  };
  const dice = board.values.map(value => dieHtml(value, state, Math.max(0, elapsed))).join('');
  const label = board.live ? board.label || 'Tap to roll!' : board.note || '';
  const attrs = board.live ? bind(tap) : 'disabled';
  return `<button type="button" class="wdice${board.live ? ' live' : ''}" data-dice="${esc(key)}" ${attrs} aria-label="${esc(label || 'Dice')}"><span class="wdicerow">${dice}</span><span class="wdicelabel">${esc(label)}</span></button>`;
}

function tokensHtml(board, bind, send) {
  const tokens = board.tokens.map(token => {
    const can = board.live && token.can;
    const ring = `conic-gradient(${board.color} ${token.progress}%, rgba(43,29,18,.14) 0)`;
    const tap = can ? bind(() => send({ ...board.act, i: token.n - 1 })) : 'disabled';
    const hint = can && token.hint ? `<em>${esc(token.hint)}</em>` : '';
    return `<button type="button" class="wtoken${can ? ' can' : ''}${token.home ? ' home' : ''}" style="--ring:${ring}" ${tap} aria-label="Token ${token.n}, ${esc(token.where)}">
      <span class="wpawn"><b>${token.home ? '★' : token.n}</b></span><small>${esc(token.where)}</small>${hint}</button>`;
  }).join('');
  return `<div class="wtokens${board.live ? ' live' : ''}" style="--c:${board.color};--on:${board.on || '#fff'}">${tokens}</div>`;
}

function journeyHtml(board) {
  const event = board.event;
  const fresh = event && seenEvents[board.key] !== undefined && seenEvents[board.key] !== event.n;
  if (event) seenEvents[board.key] = event.n;
  if (fresh) {
    startedAt['event' + board.key] = performance.now();
    buzz(event.kind === 'snake' ? [60, 40, 120] : [20, 30, 20, 30, 20]);
  }
  const elapsed = sinceStart('event' + board.key, 1000);
  const playing = elapsed >= 0 ? ` fresh" style="animation-delay:-${elapsed}ms` : '';
  const banner = event && event.text ? `<p class="wevent ${event.kind}${playing}"><span>${event.kind === 'snake' ? '🐍' : '🪜'}</span>${esc(event.text)}</p>` : '';
  return `<div class="wjourney" style="--c:${board.color};--p:${board.square}%">
    <div class="wsquare"><small>${esc(board.title)}</small><b>${board.square || 'Start'}</b></div>
    <div class="wtrack"><i></i><span></span><em>🏁</em></div>${banner}</div>`;
}

const money = (prefix, n) => prefix + n.toLocaleString('en-IN');

function walletHtml(board) {
  const prefix = board.prefix || '';
  const before = shownCash[board.key];
  shownCash[board.key] = board.cash;
  const diff = before === undefined ? 0 : board.cash - before;
  if (diff) {
    startedAt['cash' + board.key] = performance.now();
    shownCash['diff' + board.key] = diff;
  }
  const elapsed = sinceStart('cash' + board.key, 2500);
  const shown = elapsed >= 0 ? shownCash['diff' + board.key] : 0;
  const delta = shown ? `<em class="${shown > 0 ? 'up' : 'down'}" style="animation-delay:-${elapsed}ms">${shown > 0 ? '+' : '−'}${esc(money(prefix, Math.abs(shown)))}</em>` : '';
  const start = diff ? before : board.cash;
  return `<div class="wwallet" style="--c:${board.color}"><small>${esc(board.title)}</small><b data-count-from="${start}" data-count-to="${board.cash}" data-prefix="${esc(prefix)}">${esc(money(prefix, start))}</b>${delta}<span>${esc(board.sub || '')}</span></div>`;
}

export function countUp(container) {
  container.querySelectorAll('[data-count-from]').forEach(el => {
    const from = +el.dataset.countFrom;
    const to = +el.dataset.countTo;
    if (from === to) return;
    const started = performance.now();
    const step = now => {
      const t = Math.min(1, (now - started) / 700);
      el.textContent = money(el.dataset.prefix, Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function columnsHtml(board, bind, send) {
  const columns = board.heights.map((height, c) => {
    const full = height >= board.rows;
    const can = board.live && !full;
    const dots = Array.from({ length: board.rows }, (_, r) => `<i${r < height ? ` style="background:${board.fill[c][r]}"` : ''}></i>`).join('');
    const tap = can ? bind(() => {
      document.querySelectorAll(`.wcol[data-c="${c}"]`).forEach(col => col.classList.add('dropping'));
      buzz(25);
      send({ ...board.act, c });
    }) : 'disabled';
    return `<button type="button" class="wcol" data-c="${c}" ${tap} aria-label="Column ${c + 1}${full ? ', full' : ''}"><span class="wdisc"></span><span class="wslots">${dots}</span></button>`;
  }).join('');
  return `<div class="wcolumns${board.live ? ' live' : ''}" style="--c:${board.color};--n:${board.heights.length}">${columns}</div>`;
}

/* ---------- the wheel of Zindagi: 1 to 10, odd is red and even is black ---------- */

const NUMBERS = 10;
const WEDGE = 360 / NUMBERS;
export const WHEEL_MS = 2060;
const RIM = ['--p-red', '--p-orange', '--p-yellow', '--p-olive', '--p-green', '--p-teal', '--p-sky', '--p-blue', '--p-purple', '--p-pink'];
const wheels = {};
const picked = {};

const onWheel = (radius, degrees) => {
  const angle = (degrees - 90) * Math.PI / 180;
  return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
};

function ringPart(inner, outer, k) {
  const [from, to] = [(k - 0.5) * WEDGE, (k + 0.5) * WEDGE];
  return `M${onWheel(outer, from)}A${outer} ${outer} 0 0 1 ${onWheel(outer, to)}L${onWheel(inner, to)}A${inner} ${inner} 0 0 0 ${onWheel(inner, from)}Z`;
}

/* Turns on from where it was, four times round, to the new number. */
function wheelTurn({ key, n, spins }) {
  const rest = -(n - 1) * WEDGE;
  const before = wheels[key];
  if (!before || before.spins > spins) wheels[key] = { spins, from: rest, to: rest };
  else if (before.spins !== spins) {
    wheels[key] = { spins, from: before.to, to: Math.floor(before.to / 360) * 360 - 1440 + rest, rate: currentTempo() };
    startedAt['wheel' + key] = performance.now();
    buzz([12, 60, 12, 80, 12, 120, 12, 200, 24]);
  }
  const { rate = 1 } = wheels[key];
  const elapsed = sinceStart('wheel' + key, WHEEL_MS / rate);
  return { ...wheels[key], elapsed: elapsed < 0 ? elapsed : Math.round(elapsed * rate) };
}

export function wheelSvg(board, wedge = () => '') {
  const { from, to, elapsed } = wheelTurn(board);
  const moving = elapsed >= 0 ? ` class="turning" style="--from:${from}deg;--to:${to}deg;animation-delay:-${elapsed}ms"` : ` style="transform:rotate(${to}deg)"`;
  const parts = Array.from({ length: NUMBERS }, (_, k) => {
    const [x, y] = onWheel(76, k * WEDGE).split(' ');
    return `<g ${wedge(k + 1)}><path d="${ringPart(56, 96, k)}" fill="var(${RIM[k]})"/><path d="${ringPart(24, 56, k)}" fill="${k % 2 ? 'var(--piece-ink)' : 'var(--p-red)'}"/>
      <text transform="translate(${x} ${y}) rotate(${k * WEDGE})" y="9" text-anchor="middle">${k + 1}</text></g>`;
  }).join('');
  return `<svg class="wwheel" viewBox="-108 -114 216 222" aria-hidden="true"><circle r="104" fill="var(--piece-paper)" stroke="var(--piece-ink)" stroke-width="5"/><g${moving}>${parts}<circle r="24" fill="var(--piece-paper)" stroke="var(--piece-ink)" stroke-width="4"/><circle r="7" fill="var(--gold)" stroke="var(--piece-ink)" stroke-width="3"/></g>
    <path d="M-13-111h26l-13 25Z" fill="var(--gold)" stroke="var(--piece-ink)" stroke-width="4" stroke-linejoin="round"/></svg>`;
}

function wheelHtml(board, bind, send) {
  if (board.bets) return betsHtml(board, bind, send);
  picked[board.key] = [];
  const tap = board.live ? bind(() => send(board.act)) : 'disabled';
  return `<button type="button" class="wspin${board.live ? ' live' : ''}" ${tap} aria-label="${board.live ? 'Spin the wheel' : `The wheel shows ${board.n}`}">${wheelSvg(board)}</button>`;
}

/* Tap again to change your mind. The last number sends them all. */
function betsHtml(board, bind, send) {
  picked[board.key] = picked[board.key] || [];
  const numbers = Array.from({ length: NUMBERS }, (_, k) => k + 1).map(n => {
    const tap = bind(button => {
      const before = picked[board.key];
      const now = before.includes(n) ? before.filter(other => other !== n) : [...before, n];
      picked[board.key] = now;
      button.setAttribute('aria-pressed', String(now.includes(n)));
      if (now.length === board.bets) send({ ...board.act, picks: now });
    });
    return `<button type="button" class="wbet" data-bet="${n}" style="--c:var(${RIM[n - 1]})" aria-pressed="${picked[board.key].includes(n)}" ${tap}>${n}</button>`;
  }).join('');
  return `<div class="wbets">${numbers}</div>`;
}

function offersHtml(board, bind, send) {
  const cards = board.cards.map(({ art, title, lines, act }) => `<button type="button" class="woffer" ${bind(() => send(act))}>${pictureHtml(art)}<b>${esc(title)}</b>${lines.map(line => `<small>${esc(line)}</small>`).join('')}</button>`).join('');
  return `<div class="woffers${board.cards.length > 2 ? ' many' : ''}" style="--n:${board.cards.length}">${cards}</div>`;
}

function carHtml(board) {
  const number = board.number ? `<span class="wnumber" title="Your number"><small>Your number</small><b>${board.number}</b></span>` : '';
  return `<div class="wcar">${carSvg(board)}${number}</div>`;
}
