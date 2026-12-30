/*
 * The 42 tiles of a real Mahjong set, in the order of tiles.webp:
 * 9 characters, 9 bamboos, 9 circles, 4 winds, 3 dragons, 4 flowers, 4 seasons.
 * No screen here: the server uses it too.
 */

export const FLOWERS = 34;
export const SEASONS = 38;
export const TILES = 42;

const SUITS = ['character', 'bamboo', 'circle'];
const HONOURS = ['East wind', 'South wind', 'West wind', 'North wind', 'Red dragon', 'Green dragon', 'White dragon'];
const BLOOMS = ['Plum blossom', 'Orchid', 'Chrysanthemum', 'Bamboo flower', 'Spring', 'Summer', 'Autumn', 'Winter'];

/* A game has one picture for its flowers and one for its seasons, so a pair always looks the same. */
export const kindOf = tile => (tile < FLOWERS ? tile : tile < SEASONS ? FLOWERS : FLOWERS + 1);
export const KINDS = FLOWERS + 2;

/* The four tiles of a kind, as two pairs. */
export function pairsOf(kind, tools) {
  const bloom = kind === FLOWERS ? FLOWERS : SEASONS;
  const tile = kind < FLOWERS ? kind : bloom + tools.below(4);
  return [[tile, tile], [tile, tile]];
}

/* Games started before 4.4.0 have different flowers and seasons: shows them as one picture. */
export function alike(tiles) {
  const kinds = [FLOWERS, FLOWERS + 1];
  const mixed = kinds.filter(kind => new Set(tiles.filter(tile => tile && kindOf(tile.f) === kind).map(tile => tile.f)).size > 1);
  if (!mixed.length) return tiles;
  return tiles.map(tile => (tile && mixed.includes(kindOf(tile.f)) ? { ...tile, f: kindOf(tile.f) === FLOWERS ? FLOWERS : SEASONS } : tile));
}

export function tileName(tile) {
  if (tile >= FLOWERS) return BLOOMS[tile - FLOWERS];
  if (tile >= 27) return HONOURS[tile - 27];
  const n = tile % 9 + 1;
  return `${n} ${SUITS[Math.floor(tile / 9)]}${n > 1 ? 's' : ''}`;
}

/* Where a tile's picture is on tiles.webp, and what it is called. */
export const faceOf = tile => ({ column: tile % 7, row: Math.floor(tile / 7), name: tileName(tile) });
