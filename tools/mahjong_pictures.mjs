/* Draws a small picture of every Mahjong layout. Run it after changing web/games/mahjong/layouts.js. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { LAYOUTS, sizeOf, spotsOf } from '../web/games/mahjong/layouts.js';

const BOX = 120;
const EDGE = 5;
const TALL = 1.2;
const LIFT = { x: 0.13, y: 0.16 };
const FOLDER = new URL('../web/games/mahjong/layouts/', import.meta.url);

const n = value => String(Math.round(value * 10) / 10);

/* Seen from the lower left, like the tiles on the table. */
export function pictureOf(spots) {
  const { wide, tall, high } = sizeOf(spots);
  const unit = Math.min((BOX - 2 * EDGE) / (wide + high * LIFT.x), (BOX - 2 * EDGE) / (tall * TALL + high * LIFT.y));
  const left = (BOX - (wide + high * LIFT.x) * unit) / 2;
  const top = (BOX - (tall * TALL + high * LIFT.y) * unit) / 2;
  const inOrder = [...spots].sort((a, b) => a.z - b.z || b.y - a.y || a.x - b.x);
  const tiles = inOrder.map(({ x, y, z }) => {
    const [px, py] = [left + (x + (high - 1 - z) * LIFT.x) * unit, top + (y * TALL + (z + 1) * LIFT.y) * unit];
    const [w, h, dx, dy] = [unit, TALL * unit, LIFT.x * unit, LIFT.y * unit];
    return `<path class="s" d="M${n(px)} ${n(py)}l${n(dx)}-${n(dy)}h${n(w)}v${n(h)}l-${n(dx)} ${n(dy)}Z"/><path d="M${n(px)} ${n(py)}h${n(w)}v${n(h)}h-${n(w)}Z"/>`;
  });
  const line = n(Math.max(0.6, unit * 0.09));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}"><style>path{fill:#fffdf5;stroke:#1c1336;stroke-width:${line};stroke-linejoin:round}.s{fill:#1f7a35}</style>${tiles.join('')}</svg>\n`;
}

const SURPRISE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><g stroke="#1c1336" stroke-width="4" stroke-linejoin="round"><path d="M36 22l8-9h44v76l-8 9Z" fill="#1f7a35"/><path d="M32 22h48v76H32Z" fill="#fffdf5"/></g><path d="M45 49q0-13 11-13t11 11q0 7-6 11-5 3-5 9M56 79v.1" fill="none" stroke="#cf2a1a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>\n';

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  mkdirSync(FOLDER, { recursive: true });
  LAYOUTS.forEach(({ id, shapes }) => writeFileSync(new URL(`${id}.svg`, FOLDER), pictureOf(spotsOf(shapes.at(-1)))));
  writeFileSync(new URL('surprise.svg', FOLDER), SURPRISE);
  console.log(`${LAYOUTS.length + 1} pictures`);
}
