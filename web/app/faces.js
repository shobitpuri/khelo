import { PORTRAITS } from './portraits.js';
import { GAMES } from './registry.js';

/* What an account can wear: the animals and characters, and then the labels of the games. The server checks them too. */

export const FACES = [...PORTRAITS, ...Object.keys(GAMES)];

/* Some pictures from before have another name now. */
const BEFORE = { turtle: 'turtle', goat: 'cow', camel: 'monkey', whale: 'fish', pigeon: 'parrot', crane: 'robot', lotus: 'peacock', sunflower: 'lion', tulip: 'rabbit', cricket: 'cricketer', kite: 'fox', guitar: 'dj', rocket: 'astronaut', mask: 'ghost', moon: 'owl' };

export const faceOf = face => (FACES.includes(face) ? face : BEFORE[face] || FACES[0]);
