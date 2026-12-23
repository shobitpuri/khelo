import { FACE, PIPS } from './dice.js';
import { createSound } from './sound.js';
import { esc } from './util.js';

export const REMOTE_KINDS = ['dice', 'tokens', 'journey', 'wallet', 'columns', 'stack'];

const sound = createSound(() => true);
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

function rattle() {
  [0, 0.07, 0.15, 0.26, 0.4, 0.58].forEach((delay, k) => sound.tone(260 + k * 40, 0.05, 'square', 0.05, delay));
  sound.tone(660, 0.12, 'triangle', 0.08, 0.72);
}

export function remoteHtml(board, bind, send) {
  if (board.kind === 'dice') return diceHtml(board, bind, send);
  if (board.kind === 'tokens') return tokensHtml(board, bind, send);
  if (board.kind === 'journey') return journeyHtml(board);
  if (board.kind === 'wallet') return walletHtml(board);
  if (board.kind === 'columns') return columnsHtml(board, bind, send);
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
    if (board.mine !== false) {
      rattle();
      buzz([18, 40, 18, 40, 30]);
    }
  }
  const elapsed = sinceStart('dice' + key, 1000);
  let state = waiting[key] ? 'spin' : '';
  if (elapsed >= 0) state = 'tumble';
  const tap = () => {
    if (waiting[key]) return;
    waiting[key] = true;
    sound.wakeAudio();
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
