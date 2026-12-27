import { createKit } from '../kit/kit.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { esc } from '../shared/util.js';
import { engine, isLocked } from './engine.js';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const STEPS = { ArrowLeft: [true, -1], ArrowRight: [true, 1], ArrowUp: [false, -1], ArrowDown: [false, 1] };
const ARROW = turn => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="rotate:${turn}deg"><path d="M9 5l7 7-7 7"/></svg>`;
const RUBBER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z"/><path d="M12 9.500l5 5M17 9.500l-5 5"/></svg>';
const BULB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8zM10 21h4"/></svg>';

const nameOf = word => `${word.n} ${word.across ? 'across' : 'down'}`;

export function mount(root, ctx) {
  const GAME = {
    title: 'Crossword',
    sides: true,
    people: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Tap a square to see its clue. Tap it again to change between across and down.</li>
      <li>Type the word. A right word turns green straight away and stays.</li>
      <li>Check shows which letters are wrong. The lamp fills in one letter for you.</li>
      <li>Every crossword is new, with clues written for Khelo.</li>
    </ul>${contestRules(['10 for each right word, 100 for finishing, and more the faster you are.', 'Checking costs 5, and so does each letter from the lamp.'])}`
  };
  let kit = null;
  let box = null;
  let at = -1;
  let word = 0;
  let redraw = () => {};

  const myBoard = () => {
    const G = ctx.table.game;
    return G && !G.over && kit.viewer() >= 0 ? G.boards[kit.viewer()] : null;
  };
  const wordsAt = (board, i) => board.words.map((_, k) => k).filter(k => board.words[k].squares.includes(i));

  function go(k, square) {
    word = k;
    at = square;
    redraw();
  }

  /* The first open square of a word. */
  function openWord(board, k) {
    const { squares } = board.words[k];
    go(k, squares.find(i => !board.letters[i]) ?? squares.find(i => !isLocked(board, i)) ?? squares[0]);
  }

  function pick(i) {
    const board = myBoard();
    if (!board) return;
    const here = wordsAt(board, i);
    if (!here.length) return;
    const other = here.find(k => k !== word);
    if (i === at && other !== undefined) go(other, i);
    else go(here.includes(word) ? word : here.find(k => !board.words[k].solved) ?? here[0], i);
  }

  function turnTo(step) {
    const board = myBoard();
    if (!board) return;
    const count = board.words.length;
    const order = Array.from({ length: count }, (_, k) => (word + step * (k + 1) + count * (k + 1)) % count);
    openWord(board, order.find(k => !board.words[k].solved) ?? order[0]);
  }

  function type(letter) {
    const board = myBoard();
    if (!board || at < 0) return;
    const { squares } = board.words[word];
    const place = squares.indexOf(at);
    if (!isLocked(board, at)) ctx.table.act({ a: 'put', i: at, letter });
    const after = squares.slice(place + 1).find(i => !isLocked(board, i));
    if (after !== undefined) at = after;
    redraw();
  }

  function rub() {
    const board = myBoard();
    if (!board || at < 0) return;
    const { squares } = board.words[word];
    if (!board.letters[at] || isLocked(board, at)) at = squares.slice(0, squares.indexOf(at)).reverse().find(i => !isLocked(board, i)) ?? at;
    if (board.letters[at] && !isLocked(board, at)) ctx.table.act({ a: 'put', i: at, letter: '' });
    redraw();
  }

  function help() {
    if (myBoard() && at >= 0) ctx.table.act({ a: 'help', i: at });
  }

  function tap(event) {
    const button = event.target.closest('button');
    if (!button || kit.viewer() < 0) return;
    const { i, letter, word: k, step, tool } = button.dataset;
    if (i) pick(Number(i));
    if (letter) type(letter);
    if (k) openWord(myBoard(), Number(k));
    if (step) turnTo(Number(step));
    if (tool === 'rub') rub();
    if (tool === 'help') help();
  }

  function walk(board, across, step) {
    const move = across ? 1 : board.columns;
    for (let i = at + step * move; i >= 0 && i < board.letters.length; i += step * move) {
      if (across && Math.floor(i / board.columns) !== Math.floor(at / board.columns)) return;
      if (!board.used[i]) continue;
      go(wordsAt(board, i).find(k => board.words[k].across === across) ?? wordsAt(board, i)[0], i);
      return;
    }
  }

  function onKey(event) {
    const board = myBoard();
    if (!ctx.active() || !board || !box || !box.isConnected || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[a-z]$/i.test(event.key)) type(event.key.toUpperCase());
    if (event.key === 'Backspace') rub();
    if (event.key === 'Tab' && root.activeElement && box.contains(root.activeElement)) {
      event.preventDefault();
      turnTo(event.shiftKey ? -1 : 1);
    }
    if (!STEPS[event.key]) return;
    event.preventDefault();
    walk(board, ...STEPS[event.key]);
  }

  function build(stage, board) {
    const number = i => (board.words.find(({ squares }) => squares[0] === i) || {}).n || '';
    const squares = board.used.map((used, i) => (used ? `<button type="button" data-i="${i}"><small>${number(i)}</small><b></b></button>` : '<i></i>')).join('');
    const keys = ROWS.map((row, r) => `<div>${r === 2 ? `<button type="button" class="wide" data-tool="help" aria-label="Fill in a letter">${BULB}</button>` : ''}${[...row].map(letter => `<button type="button" data-letter="${letter}">${letter}</button>`).join('')}${r === 2 ? `<button type="button" class="wide" data-tool="rub" aria-label="Rub out">${RUBBER}</button>` : ''}</div>`).join('');
    const list = across => `<h3>${across ? 'Across' : 'Down'}</h3><ol>${board.words.map((entry, k) => (entry.across === across ? `<li><button type="button" data-word="${k}"><b>${entry.n}</b> ${esc(entry.clue)}</button></li>` : '')).join('')}</ol>`;
    stage.innerHTML = `<div class="cwwrap"><div class="cwgrid" style="--rows:${board.rows};--cols:${board.columns}">${squares}</div>
      <div class="cwclue"><button type="button" data-step="-1" aria-label="The clue before">${ARROW(180)}</button><p aria-live="polite"></p><button type="button" data-step="1" aria-label="The next clue">${ARROW(0)}</button></div>
      <div class="cwlist">${list(true)}${list(false)}</div><div class="cwkeys">${keys}</div></div>`;
    box = stage.firstElementChild;
    box.addEventListener('click', tap);
    word = 0;
    at = board.words[0].squares.find(i => !board.letters[i]) ?? board.words[0].squares[0];
  }

  function drawBoard(stage, board) {
    if (stage.firstElementChild !== box || !box) build(stage, board);
    redraw = () => drawBoard(stage, board);
    const playing = kit.viewer() >= 0;
    const here = board.words[word];
    box.querySelectorAll('[data-i]').forEach(el => {
      const i = Number(el.dataset.i);
      const letter = board.letters[i];
      el.lastElementChild.textContent = letter;
      el.className = [isLocked(board, i) ? 'right' : '', board.wrong[i] ? 'wrong' : '', playing && here.squares.includes(i) ? 'in' : '', playing && i === at ? 'sel' : ''].filter(Boolean).join(' ');
      el.setAttribute('aria-label', `Row ${Math.floor(i / board.columns) + 1}, column ${i % board.columns + 1}: ${letter || 'empty'}`);
    });
    const clue = `<b>${nameOf(here)}</b> ${esc(here.clue)} <small>(${here.squares.length})</small>`;
    const line = box.querySelector('.cwclue p');
    if (line.innerHTML !== clue) line.innerHTML = clue;
    box.querySelectorAll('[data-word]').forEach(el => {
      const k = Number(el.dataset.word);
      el.className = [board.words[k].solved ? 'solved' : '', playing && k === word ? 'now' : ''].filter(Boolean).join(' ');
    });
    const now = box.querySelector('.cwlist .now');
    if (now && box.querySelector('.cwlist').clientHeight) now.scrollIntoView({ block: 'nearest' });
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'crossword-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  document.addEventListener('keydown', onKey);
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
