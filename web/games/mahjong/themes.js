import { kindOf, tileName } from './tiles.js';

/* What is drawn on the tiles. The pictures of a theme are in the order of its names, six in a row. tools/mahjong_theme.py prints them. */

const inOrder = names => names.split(', ');

const FACES = 2;

export const THEMES = [
  { id: 1, file: 'classic', title: 'Classic' },
  { id: FACES, file: 'faces', title: 'Faces', names: inOrder('Tiger, Lion, Elephant, Peacock, Parrot, Owl, Cat, Dog, Rabbit, Cow, Monkey, Panda, Fox, Frog, Bear, Clownfish, Turtle, Rooster, Nani, Dada, Meera, Kabir, Cricketer, Astronaut, Pirate, Raja, Rani, Wizard, Ninja, Chef, Detective, Robot, Alien, DJ, Superhero, Ghost') }
];

/* Games with a theme that is gone, Pirates or Stone Age, go on with the faces. */
export const themeOf = id => THEMES.find(theme => theme.id === id) || THEMES[id > FACES ? 1 : 0];

/* Where a tile's picture is, and what it is called. */
export function faceOf(theme, tile) {
  if (!theme.names) return { column: tile % 7, row: Math.floor(tile / 7), name: tileName(tile) };
  const kind = kindOf(tile);
  return { column: kind % 6, row: Math.floor(kind / 6), name: theme.names[kind] };
}
