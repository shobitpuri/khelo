import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { cardName, stdFace } from '../shared/deck.js';
import { createPieces, shake } from '../shared/pieces.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { engine, fitsPile, homeFor } from './engine.js';
import { SPOTS, layCards, measure, placeOf, spotAt } from './layout.js';

const DRAG_FROM = 7;

export function mount(root, ctx) {
  const GAME = {
    title: 'Solitaire',
    sides: true,
    people: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Bring all four suits home, from Ace to King.</li>
      <li>On the table, build down in turns of red and black: a red 6 goes on a black 7. You can move several cards at once.</li>
      <li>Only a King goes to an empty pile.</li>
      <li>Tap the pack for new cards. When it runs out, it starts again.</li>
      <li>Tap a card and it goes where it fits, or drag it there yourself.</li>
    </ul>${contestRules(['10 for each card home, 5 for each card you turn over, 100 for finishing, and more the faster you are.'])}`
  };
  let kit = null;
  let pieces = null;
  let box = null;
  let size = null;
  let lying = [];
  let drag = null;
  let redraw = () => {};
  const watcher = new ResizeObserver(() => redraw());

  const myBoard = () => {
    const G = ctx.table.game;
    return G && !G.over && kit.viewer() >= 0 ? G.boards[kit.viewer()] : null;
  };

  /* ---------- where a card could go ---------- */

  function countFrom(board, { spot, index }) {
    return spot.startsWith('pile') ? board.piles[spot[4]].up.length - index : 1;
  }

  function canLift(board, card) {
    if (!card.open) return false;
    if (card.spot === 'waste') return card.index === board.waste.length - 1;
    return card.spot.startsWith('pile') || card.index === board.homes[card.spot[4]].length - 1;
  }

  function bestPlace(board, card) {
    if (countFrom(board, card) === 1 && !card.spot.startsWith('home') && homeFor(board, card.slot) >= 0) return 'home';
    const fits = board.piles.map((pile, n) => n).filter(n => card.spot !== `pile${n}` && fitsPile(board, card.slot, board.piles[n]));
    const [target] = [...fits.filter(n => board.piles[n].up.length), ...fits];
    if (target === undefined) return '';
    const aimless = !board.piles[target].up.length && card.spot.startsWith('pile') && !card.index && !board.piles[card.spot[4]].down.length;
    return aimless ? '' : `pile${target}`;
  }

  function tapCard(board, card) {
    const to = canLift(board, card) ? bestPlace(board, card) : '';
    if (to) ctx.table.act({ a: 'move', from: card.spot, to, count: countFrom(board, card) });
    else shake(pieces.at(card.slot));
  }

  /* ---------- dragging ---------- */

  function grab(event) {
    const board = myBoard();
    if (!board || drag) return;
    const el = event.target.closest('[data-key]');
    if (event.target.closest('[data-spot=stock]') || (el && lying.find(({ slot }) => slot === Number(el.dataset.key)).spot === 'stock')) {
      ctx.table.act({ a: 'draw' });
      return;
    }
    if (!el) return;
    const card = lying.find(({ slot }) => slot === Number(el.dataset.key));
    const cards = lying.filter(({ spot, open, index }) => open && spot === card.spot && index >= card.index);
    drag = { card, cards: card.spot.startsWith('pile') ? cards : [card], x: event.clientX, y: event.clientY, moved: false, id: event.pointerId };
    box.setPointerCapture(event.pointerId);
  }

  function pull(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_FROM) return;
    const board = myBoard();
    if (!board || !canLift(board, drag.card)) return;
    drag.moved = true;
    drag.cards.forEach(({ slot, x, y }, k) => {
      const el = pieces.at(slot);
      el.classList.add('held');
      el.style.zIndex = 500 + k;
      el.style.left = `${x + dx}px`;
      el.style.top = `${y + dy}px`;
    });
  }

  function drop(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const { card, cards, moved, x, y } = drag;
    drag = null;
    const board = myBoard();
    cards.forEach(({ slot }) => pieces.at(slot) && pieces.at(slot).classList.remove('held'));
    if (!board) return;
    if (!moved) {
      if (event.type === 'pointerup') tapCard(board, card);
      return;
    }
    const spot = event.type === 'pointerup' ? spotAt(size, card.x + event.clientX - x, card.y + event.clientY - y) : '';
    const to = spot.startsWith('home') ? 'home' : spot;
    const went = to && to !== card.spot && ctx.table.act({ a: 'move', from: card.spot, to, count: countFrom(board, card) });
    if (!went) redraw();
  }

  /* ---------- drawing ---------- */

  function build(stage) {
    stage.innerHTML = `<div class="sotable">${SPOTS.map(spot => `<i data-spot="${spot}">${spot === 'stock' ? '\u21BB' : spot.startsWith('home') ? 'A' : ''}</i>`).join('')}</div>`;
    box = stage.firstElementChild;
    pieces = createPieces(box);
    box.addEventListener('pointerdown', grab);
    box.addEventListener('pointermove', pull);
    box.addEventListener('pointerup', drop);
    box.addEventListener('pointercancel', drop);
    watcher.disconnect();
    watcher.observe(box);
  }

  function drawBoard(stage, board) {
    if (stage.firstElementChild !== box || !box) build(stage);
    redraw = () => {
      if (box.isConnected && !drag) drawBoard(stage, board);
    };
    if (!box.clientWidth) return;
    size = measure(box.clientWidth, box.clientHeight);
    box.style.setProperty('--cw', `${size.card}px`);
    box.querySelectorAll('[data-spot]').forEach(el => {
      const { x, y } = placeOf(size, el.dataset.spot);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    });
    lying = layCards(size, board);
    pieces.show(lying.map(({ slot, x, y, z, open }) => ({
      key: slot,
      x: `${x}px`,
      y: `${y}px`,
      z: z + 1,
      html: `<span class="turn">${cardHtml(open && board.faces[slot] ? stdFace(board.faces[slot]) : null)}</span>`,
      name: open && board.faces[slot] ? cardName(board.faces[slot]) : 'A card face down',
      kind: `so${open ? ' open' : ''}`
    })));
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'solitaire-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
