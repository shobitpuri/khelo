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

/* Any flower matches any flower, and any season any season. */
export const kindOf = tile => (tile < FLOWERS ? tile : tile < SEASONS ? FLOWERS : FLOWERS + 1);
export const KINDS = FLOWERS + 2;

/* The four tiles of a kind, as two pairs. */
export function pairsOf(kind) {
  if (kind < FLOWERS) return [[kind, kind], [kind, kind]];
  const first = kind === FLOWERS ? FLOWERS : SEASONS;
  return [[first, first + 1], [first + 2, first + 3]];
}

export function tileName(tile) {
  if (tile >= FLOWERS) return BLOOMS[tile - FLOWERS];
  if (tile >= 27) return HONOURS[tile - 27];
  const n = tile % 9 + 1;
  return `${n} ${SUITS[Math.floor(tile / 9)]}${n > 1 ? 's' : ''}`;
}
