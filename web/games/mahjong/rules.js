/* Mahjong tiles: where they lie, which are free, and a deal that can always be cleared. */

const TRIES = 60;

/* Each layer lists how many tiles lie in each row, centred. */
export const LAYOUTS = {
  72: [
    [[6, 6, 6, 6, 6, 6, 6], [4, 4, 4, 4, 4], [2, 2, 2, 2, 2]],
    [[4, 6, 8, 8, 8, 6, 4], [2, 4, 6, 4, 2], [2, 6, 2]]
  ],
  108: [
    [[6, 8, 8, 8, 8, 8, 8, 6], [6, 6, 6, 6, 6, 6], [4, 4, 4]],
    [[4, 6, 8, 8, 8, 8, 6, 4], [2, 4, 6, 6, 6, 6, 4, 2], [2, 4, 4, 2], [4, 4]]
  ],
  144: [
    [[8, 8, 8, 8, 8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6], [4, 4, 4, 4, 4], [2, 2, 2, 2, 2]],
    [[4, 6, 8, 8, 8, 8, 8, 6, 4], [2, 4, 6, 6, 6, 6, 6, 4, 2], [2, 4, 6, 6, 6, 4, 2], [4, 4, 4]]
  ]
};

export function spotsOf(layers) {
  const tall = layers[0].length;
  return layers.flatMap((rows, z) => rows.flatMap((count, row) => Array.from({ length: count }, (_, k) => ({ x: (8 - count) / 2 + k, y: (tall - rows.length) / 2 + row, z }))));
}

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
  return free.flatMap((i, k) => free.slice(k + 1).filter(j => tiles[i].f === tiles[j].f).map(j => [i, j]));
}

/* Takes tiles off in pairs and gives each pair a face, so putting them back can always be undone. */
function layPairs(spots, faces, tools) {
  const left = spots.map(spot => ({ ...spot }));
  const laid = spots.map(spot => ({ ...spot }));
  for (const face of faces) {
    const free = tools.shuffle(left.map((_, i) => i).filter(i => isFree(left, i)));
    if (free.length < 2) return null;
    for (const i of free.slice(0, 2)) {
      laid[i].f = face;
      left[i] = null;
    }
  }
  return laid;
}

export function deal(count, tools) {
  const spots = spotsOf(LAYOUTS[count][tools.below(LAYOUTS[count].length)]);
  const kinds = tools.shuffle(Array.from({ length: 36 }, (_, k) => k)).slice(0, count / 4);
  for (;;) {
    const laid = layPairs(spots, tools.shuffle([...kinds, ...kinds]), tools);
    if (laid) return laid;
  }
}

const flat = count => Array.from({ length: count }, (_, k) => ({ x: 1 + k % 6, y: 1 + Math.floor(k / 6), z: 0 }));

/* The tiles that are left, in a new order. When they lie on top of each other, they are spread out. */
export function mix(tiles, tools) {
  const kept = tiles.map((_, i) => i).filter(i => tiles[i]);
  const faces = kept.map(i => tiles[i].f).sort((a, b) => a - b).filter((_, k) => k % 2 === 0);
  const spots = kept.map(i => ({ x: tiles[i].x, y: tiles[i].y, z: tiles[i].z }));
  let laid = null;
  for (let tries = 0; tries < TRIES && !laid; tries++) laid = layPairs(spots, tools.shuffle([...faces]), tools);
  while (!laid) laid = layPairs(flat(kept.length), tools.shuffle([...faces]), tools);
  const next = tiles.map(() => null);
  kept.forEach((i, k) => { next[i] = laid[k]; });
  return next;
}
