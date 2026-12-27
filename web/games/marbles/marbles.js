import { createKit } from '../kit/kit.js';
import { createPieces, shake } from '../shared/pieces.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { engine, jumpsFrom } from './engine.js';

const SIDE = 7;
const DRAG_FROM = 7;
const COLOURS = ['var(--p-red)', 'var(--p-blue)', 'var(--p-green)', 'var(--p-yellow)', 'var(--p-purple)', 'var(--p-orange)'];
const spot = i => ({ x: `${((i % SIDE + 0.5) / SIDE) * 100}%`, y: `${((Math.floor(i / SIDE) + 0.5) / SIDE) * 100}%` });

/* Which marble is where: the engine only knows holes. */
function follow(before, board) {
  const start = board.holes.map((hole, i) => (hole === 1 ? i : null));
  if (!before) return start;
  const { ids, past, taken } = before;
  const now = [...ids];
  if (board.past.length === past.length + 1) {
    const [from, to] = board.past[board.past.length - 1];
    taken.push(now[(from + to) / 2]);
    [now[to], now[from], now[(from + to) / 2]] = [now[from], null, null];
  } else if (board.past.length === past.length - 1) {
    const [from, to] = past[past.length - 1];
    [now[from], now[to], now[(from + to) / 2]] = [now[to], null, taken.pop() ?? (from + to) / 2];
  }
  return now.every((id, i) => (id !== null) === (board.holes[i] === 1)) ? now : start;
}

export function mount(root, ctx) {
  const GAME = {
    title: 'Marble Solitaire',
    sides: true,
    people: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Jump one marble over its neighbour into the empty hole behind it. The marble you jumped comes off.</li>
      <li>Jump sideways, up or down, never slanting.</li>
      <li>Tap a marble and the holes it can reach light up. Tap a hole, or drag the marble there.</li>
      <li>Try to end with a single marble. The very best end is in the centre.</li>
      <li>Undo as often as you like.</li>
    </ul>${contestRules(['10 for each marble you take off, 100 for ending with one, 50 more if it is in the centre, and more the faster you are.'])}`
  };
  let kit = null;
  let pieces = null;
  let box = null;
  let memory = null;
  let picked = -1;
  let drag = null;
  let redraw = () => {};

  const myBoard = () => ctx.table.game.boards[kit.viewer()];

  function jump(from, to) {
    picked = -1;
    ctx.table.act({ a: 'jump', from, to });
  }

  const reach = i => jumpsFrom(myBoard(), i);
  const holeOf = event => {
    const el = event.target.closest('[data-hole]');
    return el ? Number(el.dataset.hole) : -1;
  };

  function grab(event) {
    if (kit.viewer() < 0 || ctx.table.game.over || drag) return;
    const hole = holeOf(event);
    if (picked >= 0 && reach(picked).includes(hole)) {
      jump(picked, hole);
      return;
    }
    const el = event.target.closest('[data-key]');
    if (!el) return;
    const i = memory.ids.indexOf(Number(el.dataset.key));
    if (!reach(i).length) {
      picked = -1;
      shake(el);
      redraw();
      return;
    }
    drag = { el, i, x: event.clientX, y: event.clientY, again: picked === i, moved: false, id: event.pointerId };
    picked = i;
    kit.sounds.play('piece', 0.4);
    redraw();
    box.setPointerCapture(event.pointerId);
  }

  function pull(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_FROM) return;
    drag.moved = true;
    drag.el.classList.add('held');
    drag.el.style.left = `calc(${spot(drag.i).x} + ${dx}px)`;
    drag.el.style.top = `calc(${spot(drag.i).y} + ${dy}px)`;
  }

  /* The hole a dragged marble is over. */
  function under(event) {
    const board = box.getBoundingClientRect();
    const column = Math.floor(((event.clientX - board.left) / board.width) * SIDE);
    const row = Math.floor(((event.clientY - board.top) / board.height) * SIDE);
    return row * SIDE + column;
  }

  function drop(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const { el, i, again, moved } = drag;
    drag = null;
    el.classList.remove('held');
    if (moved && event.type === 'pointerup' && reach(i).includes(under(event))) {
      jump(i, under(event));
      return;
    }
    if (!moved && again) picked = -1;
    redraw();
  }

  function drawBoard(stage, board) {
    if (stage.firstElementChild !== box || !box) {
      const holes = board.holes.map((hole, i) => (hole === null ? '' : `<i data-hole="${i}" style="left:${spot(i).x};top:${spot(i).y}"></i>`)).join('');
      stage.innerHTML = `<div class="mbboard">${holes}</div>`;
      box = stage.firstElementChild;
      pieces = createPieces(box);
      memory = null;
      picked = -1;
      drag = null;
      box.addEventListener('pointerdown', grab);
      box.addEventListener('pointermove', pull);
      box.addEventListener('pointerup', drop);
      box.addEventListener('pointercancel', drop);
    }
    redraw = () => drawBoard(stage, board);
    if (!memory || memory.past !== board.past) memory = { ids: follow(memory, board), past: board.past, taken: memory ? memory.taken : [] };
    if (picked >= 0 && board.holes[picked] !== 1) picked = -1;
    const targets = picked >= 0 ? jumpsFrom(board, picked) : [];
    box.querySelectorAll('[data-hole]').forEach(el => el.classList.toggle('to', targets.includes(Number(el.dataset.hole))));
    pieces.show(memory.ids.flatMap((id, i) => (id === null ? [] : [{ ...spot(i), key: id, z: 2, html: `<span style="--c:${COLOURS[id * 5 % COLOURS.length]}"></span>`, name: `Marble ${i + 1}`, kind: `mb${picked === i ? ' sel' : ''}${jumpsFrom(board, i).length ? ' can' : ''}` }])));
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'marbles-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
