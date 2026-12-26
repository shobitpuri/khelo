/* Player colours and CPU names. No screen here: the server uses it too. */

export const PALETTE = [
  { c: '#e03a3e', d: '#a8262a', on: '#fff', label: 'Red' },
  { c: '#1e9e57', d: '#13703c', on: '#fff', label: 'Green' },
  { c: '#f5b800', d: '#b88a00', on: '#2b1d00', label: 'Yellow' },
  { c: '#2563e0', d: '#1745a8', on: '#fff', label: 'Blue' },
  { c: '#8b45c7', d: '#622f8f', on: '#fff', label: 'Purple' },
  { c: '#f0781e', d: '#b25510', on: '#fff', label: 'Orange' },
  { c: '#0b7285', d: '#06505e', on: '#fff', label: 'Teal' },
  { c: '#d6467f', d: '#9c2f5a', on: '#fff', label: 'Pink' },
  { c: '#5c940d', d: '#406808', on: '#fff', label: 'Olive' },
  { c: '#8d5a3b', d: '#634027', on: '#fff', label: 'Brown' },
  { c: '#3fa7dd', d: '#2878a3', on: '#fff', label: 'Sky' },
  { c: '#495057', d: '#2f3438', on: '#fff', label: 'Grey' }
];

const FAMILY = ['Nani', 'Chachu', 'Bittu', 'Pinky', 'Dadu', 'Bua', 'Guddu', 'Mausi', 'Raju', 'Munni', 'Mamu', 'Chiku'];

export const cpuName = seat => FAMILY[seat % FAMILY.length];

export const colourOf = (G, seat) => G.players[seat].color || PALETTE[seat % PALETTE.length].c;
