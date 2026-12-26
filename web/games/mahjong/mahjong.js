import { createKit } from '../kit/kit.js';
import { createPieces, shake } from '../shared/pieces.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { engine } from './engine.js';
import { faceHtml, faceName } from './faces.js';
import { isFree } from './rules.js';

/* How far each layer is lifted, in tiles. */
const LIFT = 0.13;

export function mount(root, ctx) {
  const GAME = {
    title: 'Mahjong Tiles',
    sides: true,
    people: true,
    min: 1,
    max: 8,
    defaultCpus: 0,
    options: engine.options,
    rules: `<ul>
      <li>Tap two tiles with the same picture to take them away. Clear the whole table.</li>
      <li>A tile is free when nothing lies on it, and its left or right side is open.</li>
      <li>Every deal can be cleared, but not every way of playing it. No pairs left? Mix the tiles.</li>
    </ul>${contestRules(['10 for each pair, 100 for clearing the table, and more the faster you are.', 'A hint costs 5, mixing costs 20.'])}`
  };
  let kit = null;
  let pieces = null;
  let box = null;
  let picked = null;

  function tap(event) {
    const el = event.target.closest('[data-key]');
    if (!el || kit.viewer() < 0) return;
    const i = Number(el.dataset.key);
    const { tiles } = ctx.table.game.boards[kit.viewer()];
    if (!isFree(tiles, i)) {
      shake(el);
      return;
    }
    if (picked !== null && picked !== i && tiles[picked] && tiles[picked].f === tiles[i].f) {
      const first = picked;
      picked = null;
      ctx.table.act({ a: 'pair', i: first, j: i });
      return;
    }
    picked = picked === i ? null : i;
    kit.sounds.play('piece', 0.5);
    redraw();
  }

  let redraw = () => {};

  function drawBoard(stage, board) {
    if (stage.firstElementChild !== box || !box) {
      stage.innerHTML = '<div class="mjboard"></div>';
      box = stage.firstElementChild;
      pieces = createPieces(box);
      picked = null;
      box.addEventListener('click', tap);
    }
    redraw = () => drawBoard(stage, board);
    const { tiles } = board;
    const lying = tiles.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile);
    if (picked !== null && !tiles[picked]) picked = null;
    box.dataset.size = tiles.length;
    const rows = { 72: 7, 108: 8, 144: 9 }[tiles.length];
    box.style.setProperty('--rows', rows);
    pieces.show(lying.map(({ tile, i }) => ({
      key: i,
      x: `${((tile.x - tile.z * LIFT + 0.4) / 8.4) * 100}%`,
      y: `${((tile.y - tile.z * LIFT + 0.4) / (rows + 0.45)) * 100}%`,
      z: tile.z * 200 + Math.round(tile.y * 10) + Math.round(tile.x),
      html: `<span>${faceHtml(tile.f)}</span>`,
      name: faceName(tile.f),
      kind: ['mj', isFree(tiles, i) ? 'free' : '', picked === i ? 'sel' : '', board.hint.includes(i) ? 'hint' : ''].join(' ')
    })));
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'mahjong-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
