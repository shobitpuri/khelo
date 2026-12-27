import { layoutOf, spotsOf } from './layouts.js';
import { KINDS, kindOf, pairsOf } from './tiles.js';

/* Mahjong tiles: where they lie, which are free, and a deal that can always be cleared. */

const TRIES = 60;

const covers = (above, tile) => above.z > tile.z && Math.abs(above.x - tile.x) < 1 && Math.abs(above.y - tile.y) < 1;
const beside = (other, tile, side) => other.z === tile.z && other.y === tile.y && other.x === tile.x + side;

export function isFree(tiles, i) {
  const tile = tiles[i];
  if (!tile) return false;
  if (tiles.some(other => other && covers(other, tile))) return false;
  return !tiles.some(other => other && beside(other, tile, -1)) || !tiles.some(other => other && beside(other, tile, 1));
}

export function pairsIn(tiles) {
  const free = tiles.map((_, i) => i).filter(i => isFree(tiles, i));
  return free.flatMap((i, k) => free.slice(k + 1).filter(j => kindOf(tiles[i].f) === kindOf(tiles[j].f)).map(j => [i, j]));
}

/* Takes tiles off in pairs and gives each pair its faces, so putting them back can always be undone. */
function layPairs(spots, pairs, tools) {
  const left = spots.map(spot => ({ ...spot }));
  const laid = spots.map(spot => ({ ...spot }));
  for (const pair of pairs) {
    const free = tools.shuffle(left.map((_, i) => i).filter(i => isFree(left, i)));
    if (free.length < 2) return null;
    free.slice(0, 2).forEach((i, k) => {
      laid[i].f = pair[k];
      left[i] = null;
    });
  }
  return laid;
}

export function deal(layout, tools) {
  const { shapes } = layoutOf(layout);
  const spots = spotsOf(shapes[tools.below(shapes.length)]);
  const kinds = tools.shuffle(Array.from({ length: KINDS }, (_, k) => k)).slice(0, spots.length / 4);
  const pairs = kinds.flatMap(kind => pairsOf(kind, tools));
  for (;;) {
    const laid = layPairs(spots, tools.shuffle([...pairs]), tools);
    if (laid) return laid;
  }
}

/* In rows on the table, when nothing else can be cleared any more. */
function spread(count, { wide, tall }) {
  const columns = Math.min(count, Math.floor(wide));
  const top = Math.max(0, (tall - Math.ceil(count / columns)) / 2);
  return Array.from({ length: count }, (_, k) => ({ x: (wide - columns) / 2 + k % columns, y: top + Math.floor(k / columns), z: 0 }));
}

/* The tiles that are left, in a new order. When they lie on top of each other, they are spread out. */
export function mix(tiles, size, tools) {
  const kept = tiles.map((_, i) => i).filter(i => tiles[i]);
  const faces = kept.map(i => tiles[i].f).sort((a, b) => a - b);
  const pairs = faces.filter((_, k) => k % 2 === 0).map((face, k) => [face, faces[k * 2 + 1]]);
  const spots = kept.map(i => ({ x: tiles[i].x, y: tiles[i].y, z: tiles[i].z }));
  let laid = null;
  for (let tries = 0; tries < TRIES && !laid; tries++) laid = layPairs(spots, tools.shuffle([...pairs]), tools);
  while (!laid) laid = layPairs(spread(kept.length, size), tools.shuffle([...pairs]), tools);
  const next = tiles.map(() => null);
  kept.forEach((i, k) => { next[i] = laid[k]; });
  return next;
}
