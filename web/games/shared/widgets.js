import { REMOTE_KINDS, remoteHtml } from './remote.js';
import { esc } from './util.js';

const drafts = {};
const sendTimers = {};
let focusedField = '';
let autofocused = '';

export const WIDGET_KINDS = ['grid', 'dots', 'keys', 'form', 'text', 'role', ...REMOTE_KINDS];

export function widgetHtml(board, bind, send) {
  return timerHtml(board.timer) + bodyHtml(board, bind, send);
}

function timerHtml(timer) {
  if (!timer) return '';
  return `<div class="wtimer"><i style="--from:${(timer.left / timer.total).toFixed(3)};animation-duration:${timer.left}s"></i></div>`;
}

function bodyHtml(board, bind, send) {
  if (board.kind === 'grid') return gridHtml(board, bind, send);
  if (board.kind === 'dots') return dotsHtml(board, bind, send);
  if (board.kind === 'keys') return keysHtml(board, bind, send);
  if (board.kind === 'form') return formHtml(board, bind, send);
  if (board.kind === 'text') return textHtml(board, bind, send);
  if (board.kind === 'role') return roleHtml(board);
  if (REMOTE_KINDS.includes(board.kind)) return remoteHtml(board, bind, send);
  return '';
}

function gridHtml(board, bind, send) {
  const cells = board.cells.map(cell => {
    const tap = board.live && cell.act ? bind(() => send(cell.act)) : 'disabled';
    const style = cell.color ? ` style="--c:${cell.color}"` : '';
    return `<button type="button" class="wcell${cell.win ? ' win' : ''}"${style} ${tap} aria-label="${esc(cell.name || cell.label || 'Empty square')}">${esc(cell.label || '')}</button>`;
  }).join('');
  return `<div class="wgrid" style="--cols:${board.cols}">${cells}</div>`;
}

export function dotsSvg(board, tapAttr) {
  const gap = 10;
  const width = board.cols * gap;
  const height = board.rows * gap;
  const parts = [];
  board.boxes.forEach((owner, i) => {
    if (owner < 0) return;
    const x = (i % board.cols) * gap;
    const y = Math.floor(i / board.cols) * gap;
    parts.push(`<rect class="dbox" x="${x + 0.9}" y="${y + 0.9}" width="${gap - 1.8}" height="${gap - 1.8}" rx="1.4" fill="${board.colors[owner]}"/>`);
    if (board.initials) parts.push(`<text class="dinit" x="${x + gap / 2}" y="${y + gap / 2 + 1.4}">${esc(board.initials[owner])}</text>`);
  });
  const edge = (kind, i, x1, y1, x2, y2) => {
    const owner = board[kind][i];
    const last = board.last && board.last.d === kind && board.last.i === i;
    if (owner >= 0) return `<line class="dline${last ? ' last' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${board.colors[owner]}"/>`;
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

export function forgetDrafts(prefix) {
  for (const key of Object.keys(drafts)) {
    if (key.startsWith(prefix)) delete drafts[key];
  }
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
