import { createKit } from '../kit/kit.js';
import { createPieces, shake } from '../shared/pieces.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { engine, jumpsFrom } from './engine.js';

const SIDE = 7;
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
      <li>Try to end with a single marble. The very best end is in the centre.</li>
      <li>Undo as often as you like.</li>
    </ul>${contestRules(['10 for each marble you take off, 100 for ending with one, 50 more if it is in the centre, and more the faster you are.'])}`
  };
  let kit = null;
  let pieces = null;
  let box = null;
  let memory = null;
  let picked = -1;
  let redraw = () => {};

  const myBoard = () => ctx.table.game.boards[kit.viewer()];

  function jump(from, to) {
    picked = -1;
    ctx.table.act({ a: 'jump', from, to });
  }

  function tap(event) {
    if (kit.viewer() < 0) return;
    const hole = event.target.closest('[data-hole]');
    const marble = event.target.closest('[data-key]');
    const board = myBoard();
    const i = hole ? Number(hole.dataset.hole) : marble ? memory.ids.indexOf(Number(marble.dataset.key)) : -1;
    if (i < 0) return;
    if (picked >= 0 && jumpsFrom(board, picked).includes(i)) {
      jump(picked, i);
      return;
    }
    if (!marble) return;
    const jumps = jumpsFrom(board, i);
    if (!jumps.length) {
      picked = -1;
      shake(marble);
    } else if (jumps.length === 1 && picked !== i) {
      jump(i, jumps[0]);
      return;
    } else {
      picked = picked === i ? -1 : i;
      kit.sounds.play('piece', 0.4);
    }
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
      box.addEventListener('click', tap);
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
