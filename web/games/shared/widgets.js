import './match.js';
import { REMOTE_KINDS, remoteHtml } from './remote.js';
import { secretHtml } from './secret.js';
import { esc } from './util.js';

const drafts = {};
const sendTimers = {};
let focusedField = '';
let autofocused = '';

export const WIDGET_KINDS = ['grid', 'dots', 'keys', 'form', 'text', 'role', 'secret', 'picks', ...REMOTE_KINDS];

/* A button's picture made of squares: x is done, o is still needed, a dot is there but not needed. */
const SQUARE = { x: 'done', o: 'need', '.': 'other', ' ': '' };
const SHAPE_WIDE = 9;

export function shapeHtml(shape) {
  const squares = [...shape].map(sign => `<i class="${SQUARE[sign]}"></i>`).join('');
  return `<span class="shape" style="--across:${Math.min(SHAPE_WIDE, shape.length)}" aria-hidden="true">${squares}</span>`;
}

export function widgetHtml(board, bind, send) {
  return timerHtml(board.timer) + bodyHtml(board, bind, send);
}

function timerHtml(timer) {
  if (!timer) return '';
  return `<khelo-match class="wtimer" left="${timer.left}" total="${timer.total}"></khelo-match>`;
}

function bodyHtml(board, bind, send) {
  if (board.kind === 'grid') return gridHtml(board, bind, send);
  if (board.kind === 'dots') return dotsHtml(board, bind, send);
  if (board.kind === 'keys') return keysHtml(board, bind, send);
  if (board.kind === 'form') return formHtml(board, bind, send);
  if (board.kind === 'text') return textHtml(board, bind, send);
  if (board.kind === 'role') return roleHtml(board);
  if (board.kind === 'secret') return secretHtml(board);
  if (board.kind === 'picks') return picksHtml(board, bind, send);
  if (board.kind === 'stack') return board.parts.map(part => bodyHtml(part, bind, send)).join('');
  if (REMOTE_KINDS.includes(board.kind)) return remoteHtml(board, bind, send);
  return '';
}

function gridHtml(board, bind, send) {
  const cells = board.cells.map(cell => {
    const tap = board.live && cell.act ? bind(() => send(cell.act)) : 'disabled';
    const style = cell.color ? ` style="--c:${cell.color}"` : '';
    return `<button type="button" class="wcell${cell.win ? ' win' : ''}${cell.faded ? ' faded' : ''}"${style} ${tap} aria-label="${esc(cell.name || cell.label || 'Empty square')}">${esc(cell.label || '')}</button>`;
  }).join('');
  return `<div class="wgrid" style="--cols:${board.cols}">${cells}</div>`;
}

const PENCIL_MS = 260;
const SHADE_MS = 620;
let pencil = { drawn: '', at: -1e9, boxes: new Set(), next: new Set() };

function followPencil(board) {
  const drawn = JSON.stringify(board.last);
  const owned = board.boxes.flatMap((owner, i) => (owner < 0 ? [] : [i]));
  if (drawn === pencil.drawn) return;
  const before = pencil.next;
  const next = new Set(owned);
  pencil = { drawn, at: board.last && pencil.drawn ? performance.now() : -1e9, boxes: new Set(owned.filter(i => !before.has(i))), next };
}

const wobble = seed => Math.sin(seed * 12.9898) * 0.5;

function pencilPath(seed, x1, y1, x2, y2) {
  const across = y1 === y2;
  const bend = [1, 2].map(k => {
    const off = wobble(seed + k * 7);
    const at = k / 3;
    return `${(x1 + (x2 - x1) * at + (across ? 0 : off)).toFixed(2)} ${(y1 + (y2 - y1) * at + (across ? off : 0)).toFixed(2)}`;
  });
  return `M${x1} ${y1}C${bend[0]} ${bend[1]} ${x2} ${y2}`;
}

function shadingPath(x, y, size) {
  const rows = 6;
  const step = size / rows;
  let path = `M${x + 0.8} ${y + step}`;
  for (let k = 1; k < rows * 2; k++) {
    const along = Math.min(k * step, size - 0.4);
    const back = Math.max(k * step - size, 0.4);
    path += k % 2 ? `L${(x + along).toFixed(2)} ${(y + back).toFixed(2)}` : `L${(x + back).toFixed(2)} ${(y + along).toFixed(2)}`;
  }
  return path;
}

export function dotsSvg(board, tapAttr) {
  followPencil(board);
  const gap = 10;
  const width = board.cols * gap;
  const height = board.rows * gap;
  const since = Math.round(performance.now() - pencil.at);
  const parts = [];
  board.boxes.forEach((owner, i) => {
    if (owner < 0) return;
    const x = (i % board.cols) * gap;
    const y = Math.floor(i / board.cols) * gap;
    const fresh = pencil.boxes.has(i) && since < PENCIL_MS + SHADE_MS;
    const delay = `style="animation-delay:${PENCIL_MS - since}ms"`;
    parts.push(`<path class="dshade${fresh ? ' fresh' : ''}" ${fresh ? delay : ''} d="${shadingPath(x + 1, y + 1, gap - 2)}" pathLength="1" stroke="${board.colors[owner]}"/>`);
    if (board.initials) parts.push(`<text class="dinit${fresh ? ' fresh' : ''}" ${fresh ? delay : ''} x="${x + gap / 2}" y="${y + gap / 2 + 1.4}">${esc(board.initials[owner])}</text>`);
  });
  const edge = (kind, i, x1, y1, x2, y2) => {
    const owner = board[kind][i];
    if (owner >= 0) {
      const last = board.last && board.last.d === kind && board.last.i === i;
      const fresh = last && since < PENCIL_MS;
      const seed = i + (kind === 'h' ? 0 : 100);
      return `<path class="dline${last ? ' last' : ''}${fresh ? ' fresh' : ''}"${fresh ? ` style="animation-delay:${-since}ms"` : ''} d="${pencilPath(seed, x1, y1, x2, y2)}" pathLength="1" stroke="${board.colors[owner]}"/>`;
    }
    const tap = tapAttr ? tapAttr({ a: 'line', d: kind, i }) : '';
    return `<line class="dopen" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>${tap ? `<line class="dhit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${tap}/>` : ''}`;
  };
  for (let r = 0; r <= board.rows; r++) {
    for (let c = 0; c < board.cols; c++) parts.push(edge('h', r * board.cols + c, c * gap, r * gap, (c + 1) * gap, r * gap));
  }
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c <= board.cols; c++) parts.push(edge('v', r * (board.cols + 1) + c, c * gap, r * gap, c * gap, (r + 1) * gap));
  }
  for (let r = 0; r <= board.rows; r++) {
    for (let c = 0; c <= board.cols; c++) parts.push(`<circle class="ddot" cx="${c * gap}" cy="${r * gap}" r="1.1"/>`);
  }
  return `<svg class="wdots" viewBox="-3 -3 ${width + 6} ${height + 6}">${parts.join('')}</svg>`;
}

function dotsHtml(board, bind, send) {
  const tap = board.live ? act => bind(() => send(act)) : null;
  return dotsSvg(board, tap);
}

function wordHtml(word) {
  return `<div class="wword">${[...word].map(ch => (ch === ' ' ? '<i class="gap"></i>' : `<i>${ch === '_' ? '' : esc(ch)}</i>`)).join('')}</div>`;
}

function keysHtml(board, bind, send) {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const word = board.word ? wordHtml(board.word) : '';
  const solve = board.solve ? textHtml({ ...board.solve, live: board.live }, bind, send) : '';
  return `${word}<div class="wkeys">${rows.map(row => `<div>${[...row].map(letter => {
    const state = board.used[letter] || '';
    const tap = board.live && !state ? bind(() => send({ ...board.act, letter })) : 'disabled';
    return `<button type="button" class="wkey ${state}" ${tap}>${letter.toUpperCase()}</button>`;
  }).join('')}</div>`).join('')}</div>${solve}`;
}

function fieldValue(key, fallback) {
  return key in drafts ? drafts[key] : fallback || '';
}

function inputHtml(field, live) {
  const value = fieldValue(field.key, field.value);
  const send = field.send ? ` data-send="${esc(JSON.stringify(field.send))}"` : '';
  const enter = field.enter ? ` data-enter="${esc(field.enter)}"` : '';
  const focus = field.focus ? ' data-autofocus' : '';
  return `<input class="winput" data-field="${esc(field.key)}"${send}${enter}${focus} value="${esc(value)}" placeholder="${esc(field.placeholder || '')}" maxlength="${field.max || 24}" autocomplete="off" autocapitalize="words" spellcheck="false" ${live ? '' : 'disabled'}>`;
}

function formHtml(board, bind, send) {
  const rows = board.fields.map(field => `<label class="wfield"><span>${esc(field.label)}${field.hint ? `<small>${esc(field.hint)}</small>` : ''}</span>${inputHtml(field, board.live)}</label>`).join('');
  const usable = board.live && !(board.button && board.button.off);
  const button = board.button ? `<button type="button" class="wbtn" ${usable ? bind(() => send(board.button.act)) : 'disabled'}>${esc(board.button.label)}</button>` : '';
  return `<div class="wform">${rows}${button}</div>`;
}

function textHtml(board, bind, send) {
  const submit = () => {
    const text = fieldValue(board.key, '').trim();
    if (!text) return;
    delete drafts[board.key];
    send({ ...board.act, text });
  };
  const field = { key: board.key, placeholder: board.placeholder, max: board.max, enter: board.key, focus: board.live };
  return `<div class="wtext">${inputHtml(field, board.live)}<button type="button" class="wbtn" data-submit="${esc(board.key)}" ${board.live ? bind(submit) : 'disabled'}>${esc(board.label)}</button></div>`;
}

function roleHtml(board) {
  return `<div class="wrole" style="--c:${board.color}"><small>${esc(board.title)}</small><b>${esc(board.name)}</b><span>${esc(board.sub || '')}</span></div>`;
}

/* One of several names or words. */
function picksHtml(board, bind, send) {
  const cells = board.cells.map(({ label, color, act }) => `<button type="button" class="wpick${color ? ' named' : ''}"${color ? ` style="--c:${color}"` : ''} ${board.live ? bind(() => send(act)) : 'disabled'}><b>${esc(label)}</b></button>`);
  return `<div class="wpicks" style="--n:${cells.length}">${cells.join('')}</div>`;
}

export function keepFocus(container) {
  const active = container.getRootNode().activeElement;
  focusedField = active && active.dataset && active.dataset.field ? active.dataset.field : '';
}

export function restoreFocus(container) {
  const selector = focusedField ? `[data-field="${CSS.escape(focusedField)}"]` : '[data-autofocus]';
  const input = container.querySelector(selector);
  if (!input || input.disabled) return;
  if (!focusedField && input.dataset.field === autofocused) return;
  autofocused = input.dataset.field;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

export function watchInputs(container, send) {
  container.addEventListener('input', e => {
    const input = e.target.closest('[data-field]');
    if (!input) return;
    const key = input.dataset.field;
    drafts[key] = input.value;
    if (!input.dataset.send) return;
    clearTimeout(sendTimers[key]);
    const action = JSON.parse(input.dataset.send);
    sendTimers[key] = setTimeout(() => send({ ...action, value: input.value }), 350);
  });
  container.addEventListener('keydown', e => {
    const input = e.target.closest('[data-enter]');
    if (!input || e.key !== 'Enter') return;
    e.preventDefault();
    const button = container.querySelector(`[data-submit="${CSS.escape(input.dataset.enter)}"]`);
    if (button) button.click();
  });
}
