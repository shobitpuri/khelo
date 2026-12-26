import { createKit } from '../kit/kit.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { engine } from './engine.js';
import { sees } from './rules.js';

const PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13 7l4 4"/></svg>';
const RUBBER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 19L3.5 14.5 13 5l6.500 6.500-7.500 7.500z"/><path d="M8.500 9.500L15 16M8 19h12"/></svg>';
const BULB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8zM10 21h4"/></svg>';

export function mount(root, ctx) {
  const GAME = {
    title: 'Sudoku',
    sides: true,
    people: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Fill the grid so that every row, every column and every box of nine holds 1 to 9 once.</li>
      <li>Tap a square, then a number. A wrong number turns red straight away.</li>
      <li>Notes writes small numbers, to remember what could go there. Help fills a square for you, for no points.</li>
    </ul>${contestRules(['10 for each right number, 5 off for each wrong one, 100 for finishing, and more the faster you are.'])}`
  };
  let kit = null;
  let box = null;
  let picked = -1;
  let writing = false;
  let redraw = () => {};

  const myBoard = () => {
    const G = ctx.table.game;
    return G && !G.over && kit.viewer() >= 0 ? G.boards[kit.viewer()] : null;
  };
  const isFixed = (board, i) => board.cells[i] > 0 && !board.wrong[i];

  function pick(i) {
    picked = i;
    redraw();
  }

  function enter(n) {
    const board = myBoard();
    if (!board || picked < 0 || isFixed(board, picked)) return;
    ctx.table.act({ a: writing ? 'note' : 'put', i: picked, n });
  }

  const TOOLS = {
    notes() {
      writing = !writing;
      redraw();
    },
    clear: () => picked >= 0 && ctx.table.act({ a: 'clear', i: picked }),
    help: () => picked >= 0 && ctx.table.act({ a: 'help', i: picked })
  };

  function tap(event) {
    const button = event.target.closest('button');
    if (!button || kit.viewer() < 0) return;
    const { cell, n, tool } = button.dataset;
    if (cell) pick(Number(cell));
    if (n) enter(Number(n));
    if (tool) TOOLS[tool]();
  }

  const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 };

  function onKey(event) {
    if (!ctx.active() || !box || !box.isConnected || !myBoard()) return;
    if (/^[1-9]$/.test(event.key)) enter(Number(event.key));
    if (event.key === 'Backspace' || event.key === 'Delete') TOOLS.clear();
    if (event.key.toLowerCase() === 'n') TOOLS.notes();
    if (!STEPS[event.key]) return;
    event.preventDefault();
    pick(picked < 0 ? 40 : (picked + STEPS[event.key] + 81) % 81);
  }

  function cellHtml(board, i) {
    if (board.cells[i]) return String(board.cells[i]);
    if (!board.notes[i].length) return '';
    return `<span class="sunotes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<i>${board.notes[i].includes(n) ? n : ''}</i>`).join('')}</span>`;
  }

  function build(stage) {
    const cells = Array.from({ length: 81 }, (_, i) => `<button type="button" data-cell="${i}"></button>`).join('');
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('');
    const tools = `<button type="button" data-tool="notes">${PENCIL}<small>Notes</small></button><button type="button" data-tool="clear">${RUBBER}<small>Clear</small></button><button type="button" data-tool="help">${BULB}<small>Help</small></button>`;
    stage.innerHTML = `<div class="suwrap"><div class="sugrid">${cells}</div><div class="supad"><div class="sukeys">${keys}</div><div class="sutools">${tools}</div></div></div>`;
    box = stage.firstElementChild;
    picked = -1;
    writing = false;
    box.addEventListener('click', tap);
  }

  function drawBoard(stage, board) {
    if (stage.firstElementChild !== box || !box) build(stage);
    redraw = () => drawBoard(stage, board);
    const digit = picked >= 0 ? board.cells[picked] : 0;
    box.querySelectorAll('[data-cell]').forEach((el, i) => {
      const classes = [
        board.given[i] ? 'given' : '',
        board.wrong[i] ? 'wrong' : '',
        i === picked ? 'sel' : '',
        picked >= 0 && sees(i, picked) ? 'near' : '',
        digit && board.cells[i] === digit ? 'same' : ''
      ];
      const html = cellHtml(board, i);
      if (el.innerHTML !== html) el.innerHTML = html;
      el.className = classes.filter(Boolean).join(' ');
      el.setAttribute('aria-label', `Row ${Math.floor(i / 9) + 1}, column ${i % 9 + 1}: ${board.cells[i] || 'empty'}`);
    });
    box.querySelectorAll('[data-n]').forEach(el => {
      const n = Number(el.dataset.n);
      el.disabled = board.cells.filter((cell, i) => cell === n && !board.wrong[i]).length === 9;
    });
    box.querySelector('[data-tool=notes]').setAttribute('aria-pressed', String(writing));
    box.classList.toggle('writing', writing);
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'sudoku-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  document.addEventListener('keydown', onKey);
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
