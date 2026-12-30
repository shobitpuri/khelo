import { createKit } from '../kit/kit.js';
import { createPieces, shake } from '../shared/pieces.js';
import { contestRules, contestSeat, createSolo } from '../shared/solo.js';
import { engine, tableOf } from './engine.js';
import { isFree } from './rules.js';
import { faceOf, themeOf } from './themes.js';
import { kindOf } from './tiles.js';

/* A tile is drawn seen from its lower left. All in widths or heights of its picture. */
const ACROSS = 0.83;
const DOWN = 0.885;
const LIFT_X = 0.11;
const LIFT_Y = 0.085;
/* More than the lowest tile of the tallest layout takes off. */
const ABOVE_TABLE = 200;

const ready = {};

/* The tiles are there before the table is. */
function loadPicture(file) {
  if (!ready[file]) {
    const picture = new Image();
    picture.src = new URL(file === 'classic' ? './tiles.webp' : `./themes/${file}.webp`, import.meta.url).href;
    ready[file] = picture.decode().catch(() => { delete ready[file]; });
  }
  return ready[file];
}

export const preload = () => loadPicture('classic');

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
      <li>Tap two tiles that are the same to take them away. Clear the whole table.</li>
      <li>Choose the pictures and the shape of the table under Game options.</li>
      <li>A tile is free when nothing lies on it, and its left or right side is open.</li>
      <li>Every deal can be cleared, but not every way of playing it. No pairs left? Mix the tiles.</li>
    </ul>${contestRules(['10 for each pair, 100 for clearing the table, and more the faster you are.', 'A hint costs 5, mixing costs 20.'], 'Play without a time limit, or choose 10 or 15 minutes under Game options.', 'with the time limit you chose')}
    <h3>The tiles</h3><ul><li>A full set, drawn by <a href="https://commons.wikimedia.org/wiki/User:Cangjie6" target="_blank" rel="noopener">Cangjie6</a>. The circles are remade from drawings by Jerry Crimson Mann, vectorised by Dewclouds. Made smaller and laid on one picture for Khelo. <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</li>
      <li>Jungle, Pirates and Stone Age: drawings by Lorc, Delapouite, Skoll, Caro Asercion and DarkZaitzev from <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>. Coloured and printed on blank tiles of the same set.</li></ul>`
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
    if (picked !== null && picked !== i && tiles[picked] && kindOf(tiles[picked].f) === kindOf(tiles[i].f)) {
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

  const faceHtml = ({ column, row }) => `<span style="--x:${column};--y:${row}"></span>`;

  /* A theme's pictures may still be on their way: the table waits for them. */
  function dress(file) {
    if (box.dataset.theme === file) return;
    const mine = box;
    box.dataset.theme = file;
    box.classList.add('waiting');
    loadPicture(file).then(() => mine.classList.remove('waiting'));
  }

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
    const theme = themeOf(board.theme);
    dress(theme.file);
    const lying = tiles.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile);
    if (picked !== null && !tiles[picked]) picked = null;
    const table = tableOf(board);
    const layers = table.high - 1;
    const wide = table.wide * ACROSS + 1 - ACROSS + layers * LIFT_X;
    const tall = table.tall * DOWN + 1 - DOWN + layers * LIFT_Y;
    box.style.setProperty('--wide', wide);
    box.style.setProperty('--tall', tall);
    pieces.show(lying.map(({ tile, i }) => ({
      key: i,
      x: `${((tile.x * ACROSS + (layers - tile.z) * LIFT_X) / wide) * 100}%`,
      y: `${((tile.y * DOWN + tile.z * LIFT_Y) / tall) * 100}%`,
      z: ABOVE_TABLE + tile.z * 200 - Math.round(tile.y * 10) + Math.round(tile.x),
      html: faceHtml(faceOf(theme, tile.f)),
      name: faceOf(theme, tile.f).name,
      kind: ['mj', isFree(tiles, i) ? 'free' : '', picked === i ? 'sel' : '', board.hint.includes(i) ? 'hint' : ''].join(' ')
    })));
  }

  kit = createKit(root, ctx, { GAME, STORE_KEY: 'mahjong-v1', engine, drawCenter: createSolo({ table: ctx.table, kit: () => kit, drawBoard }), seatInfo: contestSeat });
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
