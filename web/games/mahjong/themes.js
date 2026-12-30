import { kindOf, tileName } from './tiles.js';

/* What is drawn on the tiles. The pictures of a theme are in the order of its names, six in a row. tools/mahjong_themes.py prints them. */

const inOrder = names => names.split(', ');

export const THEMES = [
  { id: 1, file: 'classic', title: 'Classic' },
  { id: 2, file: 'jungle', title: 'Jungle', names: inOrder('Tiger, Elephant, Gorilla, Lion, Parrot, Toucan, Flamingo, Owl, Hummingbird, Rattlesnake, Chameleon, Gecko, Frog, Sloth, Turtle, Snail, Spider, Scorpion, Beetle, Bee, Dragonfly, Ant, Porcupine, Nest, Palm tree, Monstera leaf, Bananas, Pineapple, Mushrooms, Flytrap, Vines, Bamboo, Flower, Lotus, Sunflower, Fern') },
  { id: 3, file: 'pirates', title: 'Pirates', names: inOrder('Captain, Galleon, Pirate flag, Treasure map, Treasure chest, Compass, Spyglass, Cannon, Crossed sabres, Hook, Parrot, Anchor, Ship\'s wheel, Octopus, Kraken, Shark, Whale, Crab, Seahorse, Mermaid, Island, Gold coins, Crown, Lantern, Barrel, Bottle, Pistols, Wooden leg, Sea serpent, Turtle, Hourglass, Key, Pirate hat, Sextant, Wave, Starfish') },
  { id: 4, file: 'stoneage', title: 'Stone Age', names: inOrder('Mammoth, Sabre-toothed cat, T. rex skull, Triceratops, Diplodocus, Pterodactyl, Velociraptor, Volcano, Campfire, Hunter, Hut, Stone axe, Spear, Club, Arrowhead, Ammonite, Trilobite, Bison, Deer, Boar, Bear, Wolf, Eggs, Meat, Bones, Stone head, Dolmen, Totem, Mask, Necklace, Torch, Drum, Pot, Stone wheel, Paw, Bow and arrow') }
];

export const themeOf = id => THEMES.find(theme => theme.id === id) || THEMES[0];

/* Where a tile's picture is, and what it is called. */
export function faceOf(theme, tile) {
  if (!theme.names) return { column: tile % 7, row: Math.floor(tile / 7), name: tileName(tile) };
  const kind = kindOf(tile);
  return { column: kind % 6, row: Math.floor(kind / 6), name: theme.names[kind] };
}
