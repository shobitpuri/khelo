export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const META = {
  red:    { label: 'Red',    c: '#e03a3e', d: '#a51f25', on: '#ffffff' },
  green:  { label: 'Green',  c: '#1e9e57', d: '#0f6b39', on: '#ffffff' },
  yellow: { label: 'Yellow', c: '#f5b800', d: '#b07f00', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: '#2563e0', d: '#163f9c', on: '#ffffff' }
};

export const LADDERS = { 3: 22, 8: 29, 20: 41, 45: 66, 60: 81, 72: 91, 77: 96 };
export const SNAKES = { 17: 4, 36: 6, 49: 30, 54: 34, 64: 43, 87: 67, 93: 53, 95: 75, 99: 62 };
export const SNAKE_COLORS = [['#2f9e44', '#a9e34b'], ['#7b3fa0', '#e599f7'], ['#c92a2a', '#ffc078'], ['#0b7285', '#99e9f2'], ['#5c940d', '#ffe066']];
export const ROW_TINTS = ['#fde2e1', '#fff1c2', '#d9f2e2', '#dce7fb', '#ffe3cc'];

export function cellXY(n) {
  const square = Math.max(n, 1);
  const row = Math.floor((square - 1) / 10);
  const i = (square - 1) % 10;
  const col = row % 2 ? 9 - i : i;
  return [col + 0.5, 9 - row + 0.5];
}
