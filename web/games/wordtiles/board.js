import { WORDS } from './words.js';
export const VALUES = { a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3, n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10, '?': 0 };
export const COUNTS = { a: 9, b: 2, c: 2, d: 4, e: 12, f: 2, g: 3, h: 2, i: 9, j: 1, k: 1, l: 4, m: 2, n: 6, o: 8, p: 2, q: 1, r: 6, s: 4, t: 6, u: 4, v: 2, w: 2, x: 1, y: 2, z: 1, '?': 2 };
export const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
export const SIZE = 15;
export const CENTER = 112;

/* ---------- bonus squares ---------- */

export const PREMIUM = Array(SIZE * SIZE).fill('');
export function mirror(r, c) {
  const e = SIZE - 1;
  return [[r, c], [c, r], [r, e - c], [e - c, r], [e - r, c], [c, e - r], [e - r, e - c], [e - c, e - r]];
}
export const LAYOUT = {
  tw: [[0, 3]],
  dw: [[1, 5], [4, 4], [2, 2]],
  tl: [[1, 1], [5, 5], [3, 6]],
  dl: [[0, 7], [2, 4], [4, 6], [6, 6]]
};
for (const kind in LAYOUT) {
  for (const [r, c] of LAYOUT[kind]) {
    for (const [rr, cc] of mirror(r, c)) PREMIUM[rr * SIZE + cc] = kind;
  }
}
PREMIUM[CENTER] = 'dw';

/* ---------- reading words off the board ---------- */

export function readWord(get, sq, dr, dc) {
  let r = Math.floor(sq / SIZE);
  let c = sq % SIZE;
  while (r - dr >= 0 && c - dc >= 0 && get((r - dr) * SIZE + (c - dc))) {
    r -= dr;
    c -= dc;
  }
  const squares = [];
  while (r < SIZE && c < SIZE && get(r * SIZE + c)) {
    squares.push(r * SIZE + c);
    r += dr;
    c += dc;
  }
  return squares;
}

export function analyse(board, placed, firstMove) {
  if (!placed.length) return { ok: false, reason: '' };
  const fresh = new Map(placed.map(t => [t.sq, t]));
  const get = sq => fresh.get(sq) || board[sq];
  const rows = new Set(placed.map(t => Math.floor(t.sq / SIZE)));
  const cols = new Set(placed.map(t => t.sq % SIZE));
  if (rows.size > 1 && cols.size > 1) return { ok: false, reason: 'Put your tiles in one row or one column.' };
  let dir;
  if (placed.length === 1) {
    const sq = placed[0].sq;
    dir = readWord(get, sq, 0, 1).length > 1 ? [0, 1] : [1, 0];
  } else {
    dir = rows.size === 1 ? [0, 1] : [1, 0];
  }
  const main = readWord(get, placed[0].sq, dir[0], dir[1]);
  if (!placed.every(t => main.includes(t.sq))) return { ok: false, reason: 'Leave no gaps between your tiles.' };
  const groups = [main];
  for (const t of placed) {
    const cross = readWord(get, t.sq, dir[1], dir[0]);
    if (cross.length > 1) groups.push(cross);
  }
  const words = groups.filter(g => g.length > 1);
  if (firstMove) {
    if (!fresh.has(CENTER)) return { ok: false, reason: 'The first word must cover the star.' };
    if (placed.length < 2) return { ok: false, reason: 'The first word needs at least two letters.' };
  } else if (!words.some(g => g.some(sq => board[sq]))) {
    return { ok: false, reason: 'Join your word onto tiles already on the board.' };
  }
  if (!words.length) return { ok: false, reason: 'Make a word of at least two letters.' };
  const result = [];
  let total = 0;
  for (const g of words) {
    const text = g.map(sq => get(sq).l).join('');
    if (!WORDS.has(text)) return { ok: false, reason: `${text.toUpperCase()} is not in the word list.` };
    let sum = 0;
    let factor = 1;
    for (const sq of g) {
      const tile = get(sq);
      let value = tile.b ? 0 : VALUES[tile.l];
      if (fresh.has(sq)) {
        const p = PREMIUM[sq];
        if (p === 'dl') value *= 2;
        if (p === 'tl') value *= 3;
        if (p === 'dw') factor *= 2;
        if (p === 'tw') factor *= 3;
      }
      sum += value;
    }
    result.push({ word: text, score: sum * factor });
    total += sum * factor;
  }
  const bingo = placed.length === 7;
  if (bingo) total += 50;
  return { ok: true, words: result, score: total, bingo };
}
