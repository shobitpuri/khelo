import { createKit } from '../kit/kit.js';
import { PIECE_VIEW, pieceArt } from '../shared/chesspieces.js';
import { shake } from '../shared/pieces.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { CROSS, CROWN, EMPTY, badQueens, engine, queensOn } from './engine.js';
import { clash } from './rules.js';

const CROSS_SVG = '<svg class="qncross" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const NAMES = ['empty', 'crossed out', 'queen'];
const STEPS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

export function mount(root, ctx) {
  const GAME = {
    title: 'Queens',
    sides: true,
    people: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Put one queen in every row, every column and every colour.</li>
      <li>Two queens never touch, not even at a corner.</li>
      <li>Tap a square once for a cross, where no queen can be, and again for a queen. Slide over squares to cross out many.</li>
      <li>Every board has exactly one answer, and you never have to guess.</li>
    </ul>${contestRules(['10 for each queen that is in nobody\u2019s way, 100 for finishing, and more the faster you are.', 'Help places a queen for you, and costs 10.'])}`
  };
  let kit = null;
  let box = null;
  let stroke = null;

  const myBoard = () => {
    const G = ctx.table.game;
    return G && !G.over && kit.viewer() >= 0 ? G.boards[kit.viewer()] : null;
  };
  const squareAt = (x, y) => {
    const at = box.getBoundingClientRect();
    const { size } = myBoard();
    const column = Math.floor(((x - at.left) / at.width) * size);
    const row = Math.floor(((y - at.top) / at.height) * size);
    return row >= 0 && column >= 0 && row < size && column < size ? row * size + column : -1;
  };

  function next(i) {
    const board = myBoard();
    if (!board) return;
    if (board.fixed.includes(i)) shake(box.children[i]);
    else ctx.table.act({ a: 'set', i, mark: (board.marks[i] + 1) % 3 });
  }

  function press(event) {
    if (!myBoard() || stroke) return;
    const from = squareAt(event.clientX, event.clientY);
    if (from < 0) return;
    stroke = { id: event.pointerId, from, over: new Set([from]) };
    box.setPointerCapture(event.pointerId);
  }

  function slide(event) {
    if (!stroke || event.pointerId !== stroke.id || !myBoard()) return;
    const i = squareAt(event.clientX, event.clientY);
    if (i < 0 || stroke.over.has(i)) return;
    stroke.over.add(i);
    for (const square of stroke.over) if (myBoard().marks[square] === EMPTY) box.children[square].classList.add('drawn');
  }

  function lift(event) {
    if (!stroke || event.pointerId !== stroke.id) return;
    const { from, over } = stroke;
    stroke = null;
    box.querySelectorAll('.drawn').forEach(el => el.classList.remove('drawn'));
    if (event.type !== 'pointerup' || !myBoard()) return;
    if (over.size === 1) next(from);
    else ctx.table.act({ a: 'cross', squares: [...over] });
  }

  function onKey(event) {
    const at = [...box.children].indexOf(event.target);
    const { size } = myBoard() || {};
    if (at < 0 || !size) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      next(at);
    }
    if (!STEPS[event.key]) return;
    event.preventDefault();
    const [down, right] = STEPS[event.key];
    const row = (Math.floor(at / size) + down + size) % size;
    box.children[row * size + (at + right + size) % size].focus();
  }

  /* Thick lines between colours. */
  function borders({ areas, size }, i) {
    const differs = (j, inside) => (inside && areas[j] !== areas[i] ? ' ' : '');
    const column = i % size;
    return [differs(i - size, i >= size) && 'top', differs(i + 1, column < size - 1) && 'right', differs(i + size, i < size * (size - 1)) && 'bottom', differs(i - 1, column > 0) && 'left'].filter(Boolean).join(' ');
  }

  function build(stage, board) {
    stage.innerHTML = `<div class="qnboard" style="--size:${board.size}">${board.areas.map((area, i) => `<button type="button" class="${borders(board, i)}" style="--area:var(--area-${area + 1})"><span></span></button>`).join('')}</div>`;
    box = stage.firstElementChild;
    stroke = null;
    box.addEventListener('pointerdown', press);
    box.addEventListener('pointermove', slide);
    box.addEventListener('pointerup', lift);
    box.addEventListener('pointercancel', lift);
    box.addEventListener('keydown', onKey);
  }

  function drawBoard(stage, board) {
    if (stage.firstElementChild !== box || !box) build(stage, board);
    const queens = queensOn(board);
    const bad = badQueens(board);
    board.marks.forEach((mark, i) => {
      const el = box.children[i];
      const ruled = board.crosses && mark === EMPTY && queens.some(queen => clash(i, queen, board.areas, board.size));
      const shown = ruled ? CROSS : mark;
      const html = shown === CROWN ? `<svg viewBox="${PIECE_VIEW}" aria-hidden="true">${pieceArt('q')}</svg>` : shown === CROSS ? CROSS_SVG : '';
      if (el.dataset.shown !== String(shown)) {
        el.dataset.shown = shown;
        el.firstElementChild.innerHTML = html;
      }
      el.classList.toggle('queen', mark === CROWN);
      el.classList.toggle('ruled', ruled);
      el.classList.toggle('bad', bad.includes(i));
      el.classList.toggle('fixed', board.fixed.includes(i));
      el.setAttribute('aria-label', `Row ${Math.floor(i / board.size) + 1}, column ${i % board.size + 1}, colour ${board.areas[i] + 1}: ${NAMES[mark]}`);
    });
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'queens-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
