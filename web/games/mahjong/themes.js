import { kindOf, tileName } from './tiles.js';

/* What is drawn on the tiles. The pictures of a theme are in the order of its names, six in a row. */

const inOrder = names => names.split(', ');

export const THEMES = [
  { id: 1, file: 'classic', title: 'Classic', note: 'Chinese set' },
  { id: 2, file: 'jungle', title: 'Jungle', note: '36 pictures', names: inOrder('Parrot, Tiger, Elephant, Gorilla, Monkey, Orangutan, Snake, Crocodile, Butterfly, Frog, Sloth, Peacock, Flamingo, Hippopotamus, Giraffe, Zebra, Lion, Palm tree, Hibiscus, Banana, Coconut, Pineapple, Mango, Ladybird, Spider, Bat, Honeybee, Leaves, Mushroom, Otter, Turtle, Snail, Beetle, Lotus, Kiwi, Owl') },
  { id: 3, file: 'pirates', title: 'Pirates', note: '36 pictures', names: inOrder('Pirate flag, Skull and bones, Anchor, Coin, Crossed swords, Bomb, Desert island, Compass, World map, Gem, Crown, Key, Scroll, Octopus, Shark, Whale, Crab, Tropical fish, Shell, Dagger, Sailboat, Wave, Ring, Blowfish, Lifebuoy, Hourglass, Telescope, Crescent moon, Candle, Knot, Hook, Money bag, Coral, Dolphin, Wheel, Parrot') },
  { id: 4, file: 'stoneage', title: 'Stone Age', note: '36 pictures', names: inOrder('Mammoth, T. rex, Sauropod, Bone, Meat on bone, Fire, Hut, Axe, Bow and arrow, Rock, Log, Volcano, Mountain, Footprints, Paw prints, Feather, Bison, Boar, Deer, Wolf, Bear, Ram, Dodo, Egg, Chestnut, Grapes, Corn, Sun, Full moon, Storm, Snowflake, Fir tree, Fallen leaf, Stone head, Skull, Eagle') }
];

export const themeOf = id => THEMES.find(theme => theme.id === id) || THEMES[0];

/* Where a tile's picture is, and what it is called. */
export function faceOf(theme, tile) {
  if (!theme.names) return { column: tile % 7, row: Math.floor(tile / 7), name: tileName(tile) };
  const kind = kindOf(tile);
  return { column: kind % 6, row: Math.floor(kind / 6), name: theme.names[kind] };
}
