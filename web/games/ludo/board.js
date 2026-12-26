export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const META = {
  red:    { label: 'Red',    c: 'var(--p-red)', d: '#a51f25', soft: 'var(--tint-red)', on: '#ffffff' },
  green:  { label: 'Green',  c: 'var(--p-green)', d: '#0f6b39', soft: 'var(--tint-green)', on: '#ffffff' },
  yellow: { label: 'Yellow', c: 'var(--p-yellow)', d: '#b07f00', soft: 'var(--tint-yellow)', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: 'var(--p-blue)', d: '#163f9c', soft: 'var(--tint-blue)', on: '#ffffff' }
};

export const START = { red: 0, green: 13, yellow: 26, blue: 39 };
export const HOME = 56;
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const STARS = [8, 21, 34, 47];
export const YARD_ORIGIN = { red: [0, 0], green: [0, 9], yellow: [9, 9], blue: [9, 0] };

export const turnsOf = color => COLORS.indexOf(color);

export function rotate(point, times) {
  let [r, c] = point;
  for (let i = 0; i < times; i++) {
    [r, c] = [c, 14 - r];
  }
  return [r, c];
}

export function buildTrack() {
  const track = [];
  const add = (r, c) => track.push([r, c]);
  for (let c = 1; c <= 5; c++) add(6, c);
  for (let r = 5; r >= 0; r--) add(r, 6);
  add(0, 7);
  for (let r = 0; r <= 5; r++) add(r, 8);
  for (let c = 9; c <= 14; c++) add(6, c);
  add(7, 14);
  for (let c = 14; c >= 9; c--) add(8, c);
  for (let r = 9; r <= 14; r++) add(r, 8);
  add(14, 7);
  for (let r = 14; r >= 9; r--) add(r, 6);
  for (let c = 5; c >= 0; c--) add(8, c);
  add(7, 0);
  add(6, 0);
  return track;
}

export const TRACK = buildTrack();
export const HOME_COLUMN = {};
export const YARD = {};
export const FINISH = {};
for (const color of COLORS) {
  const k = turnsOf(color);
  HOME_COLUMN[color] = [1, 2, 3, 4, 5].map(x => rotate([7, x], k));
  YARD[color] = [[1.75, 1.75], [1.75, 3.25], [3.25, 1.75], [3.25, 3.25]].map(p => rotate(p, k));
  FINISH[color] = [[6.45, 5.88], [7.55, 5.88], [7, 5.88], [7, 6.42]].map(p => rotate(p, k));
}
