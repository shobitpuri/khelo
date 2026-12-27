/*
 * The shapes a table can have, drawn from above: one picture for each layer, x is a tile.
 * right and down shift a layer by part of a tile. No screen here: the server uses it too.
 */

const layer = (rows, right = 0, down = 0) => ({ rows, right, down });
const block = (wide, tall) => Array.from({ length: tall }, () => 'x'.repeat(wide));
const inMiddle = (wide, counts) => counts.map((count, row) => ({ rows: [...Array(row).fill(''), 'x'.repeat(count)], right: (wide - count) / 2, down: 0 }));

/* Layers of centred rows, each layer in the middle of the one below. */
function heap(...layers) {
  const wide = Math.max(...layers[0]);
  const tall = layers[0].length;
  return layers.map(counts => inMiddle(wide, counts).map(row => ({ ...row, down: (tall - counts.length) / 2 })));
}

const TURTLE = [
  [layer([
    '.xxxxxxxxxxxx', '...xxxxxxxx', '..xxxxxxxxxx', '.xxxxxxxxxxxx', '.xxxxxxxxxxxx', '..xxxxxxxxxx', '...xxxxxxxx', '.xxxxxxxxxxxx'
  ]), layer(['x............xx'], 0, 3.5)],
  layer(block(6, 6), 4, 1),
  layer(block(4, 4), 5, 2),
  layer(block(2, 2), 6, 3),
  layer(['x'], 6.5, 3.5)
];

const BUTTERFLY = [
  layer(['xxx.x.xxx', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '.xxxxxxx.', '.xxxxxxx.', '.xx...xx.']),
  layer(['.x.....x.', '.xx.x.xx.', '.xx.x.xx.', '....x....', '....x....', '..x.x.x..', '....x....']),
  layer(['.........', '.x.....x.', '.x..x..x.', '....x....', '....x....'])
];

const KITE = [
  [layer(['....x....', '...xxx...', '..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....']), layer(['x'], 4.5, 9), layer(['x'], 3.5, 10), layer(['x'], 4.5, 11)],
  layer(['....x....', '...xxx...', '..xxxxx..', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'], 0, 1),
  layer(['....x....', '...xxx...', '..xxxxx..', '...xxx...', '....x....'], 0, 2),
  layer(['....x....', '...xxx...', '....x....'], 0, 3),
  layer(['....x....'], 0, 4)
];

const DIYA = [
  layer(['....x....', '...xxx...', '...xxx...', '....x....', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...']),
  layer(['....x....', '....x....', '.........', '.xxxxxxx.', '.xxxxxxx.', '..xxxxx..', '...xxx...'], 0, 1),
  layer(['..xxxxx..', '..xxxxx..', '...xxx...'], 0, 4),
  layer(['...xxx...', '...xxx...'], 0, 4)
];

const RANGOLI = [
  layer(['....x....', '.xx.x.xx.', '.xxxxxxx.', '..xxxxx..', 'xxxxxxxxx', '..xxxxx..', '.xxxxxxx.', '.xx.x.xx.', '....x....']),
  layer(['.x..x..x.', '..x.x.x..', '...xxx...', '.xxxxxxx.', '...xxx...', '..x.x.x..', '.x..x..x.'], 0, 1),
  layer(['....x....', '...xxx...', '....x....'], 0, 3),
  layer(['....x....'], 0, 4)
];

const FORT = [
  layer(['xxxxxxxx', 'x......x', 'x.xxxx.x', 'x.xxxx.x', 'x.xxxx.x', 'x.xxxx.x', 'x......x', 'xxxxxxxx']),
  layer(['xxxxxxxx', 'x......x', 'x.xxxx.x', 'x.xxxx.x', 'x.xxxx.x', 'x.xxxx.x', 'x......x', 'xxxxxxxx']),
  layer(['x......x', '........', '........', '...xx...', '...xx...', '........', '........', 'x......x']),
  layer(['x......x', '........', '........', '........', '........', '........', '........', 'x......x'])
];

const RING = ['xxxxxxxx', ...Array(7).fill('x......x'), 'xxxxxxxx'];
const STEPWELL = [
  layer(['xxxxxxxx', 'xxxxxxxx', 'xx....xx', 'xx....xx', 'xx....xx', 'xx....xx', 'xx....xx', 'xxxxxxxx', 'xxxxxxxx']),
  layer(RING),
  layer(RING)
];

const HOURGLASS = [
  heap([8, 6, 4, 2, 2, 4, 6, 8]).flat(),
  layer(['.xxxxxx.', '..xxxx..', '...xx...', '........', '........', '...xx...', '..xxxx..', '.xxxxxx.']),
  layer(['..xxxx..', '...xx...', '........', '........', '........', '........', '...xx...', '..xxxx..']),
  layer(['...xx...', '........', '........', '........', '........', '........', '........', '...xx...'])
];

const HEART = [
  layer(['.xxx.xxx.', 'xxxxxxxxx', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....']),
  layer(['..x...x..', '.xxxxxxx.', '.xxxxxxx.', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....']),
  layer(['..x...x..', '..xxxxx..', '...xxx...', '....x....'], 0, 1)
];

const FISH = [
  layer(['....xx...', 'x..xxxxx.', 'xx.xxxxxx', '.xxxxxxxx', 'xx.xxxxxx', 'x..xxxxx.', '....xx...']),
  layer(['....xxx..', '...xxxxx.', '..xxxxxx.', '...xxxxx.', '....xxx..'], 0, 1),
  layer(['....xxx..', '....xxxx.', '....xxx..'], 0, 2)
];

const TOWER = ['xx.xx.xx', 'xx.xx.xx', '........', 'xx.xx.xx', 'xx.xx.xx', '........', 'xx.xx.xx', 'xx.xx.xx'];
const TOWERS = [layer(TOWER), layer(TOWER), layer(TOWER)];

/* 1 to 3 are the tables Khelo began with, each in two shapes. */
export const LAYOUTS = [
  { id: 1, name: 'Small', shapes: [heap([6, 6, 6, 6, 6, 6, 6], [4, 4, 4, 4, 4], [2, 2, 2, 2, 2]), heap([4, 6, 8, 8, 8, 6, 4], [2, 4, 6, 4, 2], [2, 6, 2])] },
  { id: 2, name: 'Medium', shapes: [heap([6, 8, 8, 8, 8, 8, 8, 6], [6, 6, 6, 6, 6, 6], [4, 4, 4]), heap([4, 6, 8, 8, 8, 8, 6, 4], [2, 4, 6, 6, 6, 6, 4, 2], [2, 4, 4, 2], [4, 4])] },
  { id: 3, name: 'Big', shapes: [heap([8, 8, 8, 8, 8, 8, 8, 8, 8], [6, 6, 6, 6, 6, 6, 6], [4, 4, 4, 4, 4], [2, 2, 2, 2, 2]), heap([4, 6, 8, 8, 8, 8, 8, 6, 4], [2, 4, 6, 6, 6, 6, 6, 4, 2], [2, 4, 6, 6, 6, 4, 2], [4, 4, 4])] },
  { id: 4, name: 'Turtle', shapes: [TURTLE] },
  { id: 5, name: 'Pyramid', shapes: [heap(Array(8).fill(8), Array(6).fill(6), Array(4).fill(4), [2, 2])] },
  { id: 6, name: 'Butterfly', shapes: [BUTTERFLY] },
  { id: 7, name: 'Kite', shapes: [KITE] },
  { id: 8, name: 'Diya', shapes: [DIYA] },
  { id: 9, name: 'Rangoli', shapes: [RANGOLI] },
  { id: 10, name: 'Fort', shapes: [FORT] },
  { id: 11, name: 'Stepwell', shapes: [STEPWELL] },
  { id: 12, name: 'Hourglass', shapes: [HOURGLASS] },
  { id: 13, name: 'Heart', shapes: [HEART] },
  { id: 14, name: 'Fish', shapes: [FISH] },
  { id: 15, name: 'Towers', shapes: [TOWERS] }
];

const spotsIn = ({ rows, right, down }, z) => rows.flatMap((row, y) => [...row].flatMap((mark, x) => (mark === 'x' ? [{ x: x + right, y: y + down, z }] : [])));

export const spotsOf = shape => shape.flatMap((level, z) => [level].flat().flatMap(part => spotsIn(part, z)));

export const layoutOf = id => LAYOUTS.find(layout => layout.id === id) || LAYOUTS[0];

/* How big a table is, in tiles. */
export function sizeOf(spots) {
  const most = side => Math.max(...spots.map(spot => spot[side])) + 1;
  return { wide: most('x'), tall: most('y'), high: most('z') };
}
