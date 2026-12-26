/* Player colours and CPU names. No screen here: the server uses it too. */

export const PALETTE = [
  { c: 'var(--p-red)', d: '#a8262a', on: '#fff', label: 'Red' },
  { c: 'var(--p-green)', d: '#13703c', on: '#fff', label: 'Green' },
  { c: 'var(--p-yellow)', d: '#b88a00', on: '#2b1d00', label: 'Yellow' },
  { c: 'var(--p-blue)', d: '#1745a8', on: '#fff', label: 'Blue' },
  { c: 'var(--p-purple)', d: '#622f8f', on: '#fff', label: 'Purple' },
  { c: 'var(--p-orange)', d: '#b25510', on: '#fff', label: 'Orange' },
  { c: 'var(--p-teal)', d: '#06505e', on: '#fff', label: 'Teal' },
  { c: 'var(--p-pink)', d: '#9c2f5a', on: '#fff', label: 'Pink' },
  { c: 'var(--p-olive)', d: '#406808', on: '#fff', label: 'Olive' },
  { c: 'var(--p-brown)', d: '#634027', on: '#fff', label: 'Brown' },
  { c: 'var(--p-sky)', d: '#2878a3', on: '#fff', label: 'Sky' },
  { c: 'var(--p-grey)', d: '#2f3438', on: '#fff', label: 'Grey' }
];

const FAMILY = ['Nani', 'Chachu', 'Bittu', 'Pinky', 'Dadu', 'Bua', 'Guddu', 'Mausi', 'Raju', 'Munni', 'Mamu', 'Chiku'];

export const cpuName = seat => FAMILY[seat % FAMILY.length];

export const colourOf = (G, seat) => G.players[seat].color || PALETTE[seat % PALETTE.length].c;
