import { CLUES } from './clues.js';

/* Lays crossing words on a grid, and numbers them. */

const TRIES = 30;
const MOST_TRIES = 200;
export const KINDS = { 1: { size: 9, words: 8, level: 1 }, 2: { size: 11, words: 12, level: 2 }, 3: { size: 12, words: 16, level: 3 } };

const squaresOf = ({ row, column, across, word }) => [...word].map((_, k) => [row + (across ? 0 : k), column + (across ? k : 0)]);

/* How many letters a word would share there, or -1 when it doesn't fit. */
function crossings(grid, size, place) {
  const squares = squaresOf(place);
  const [firstRow, firstColumn] = squares[0];
  const [lastRow, lastColumn] = squares[squares.length - 1];
  if (firstRow < 0 || firstColumn < 0 || lastRow >= size || lastColumn >= size) return -1;
  const at = (row, column) => (grid[row] && grid[row][column]) || '';
  const [down, right] = place.across ? [0, 1] : [1, 0];
  if (at(firstRow - down, firstColumn - right) || at(lastRow + down, lastColumn + right)) return -1;
  let shared = 0;
  let before = '';
  for (const [k, [row, column]] of squares.entries()) {
    const there = at(row, column);
    if (there && there !== place.word[k]) return -1;
    /* Two letters in a row that are already there: another word on the same line. */
    if (there && before) return -1;
    before = there;
    if (there) shared += 1;
    else if (at(row - right, column - down) || at(row + right, column + down)) return -1;
  }
  return shared;
}

function bestPlace(grid, size, placed, word, tools) {
  const places = placed.flatMap(other => squaresOf(other).flatMap(([row, column], k) => [...word].flatMap((letter, at) => (letter === other.word[k] ? [{ word, across: !other.across, row: row - (other.across ? at : 0), column: column - (other.across ? 0 : at) }] : []))));
  let best = null;
  for (const place of tools.shuffle(places)) {
    const shared = crossings(grid, size, place);
    if (shared > (best ? best.shared : 0)) best = { ...place, shared };
  }
  return best;
}

function layWords(size, count, pool, tools) {
  const grid = Array.from({ length: size }, () => Array(size).fill(''));
  const placed = [];
  const write = place => {
    squaresOf(place).forEach(([row, column], k) => { grid[row][column] = place.word[k]; });
    placed.push(place);
  };
  const words = tools.shuffle([...pool]);
  const first = words.find(({ word }) => word.length >= Math.min(6, size - 3)) || words[0];
  write({ word: first.word, clue: first.clue, across: true, row: Math.floor(size / 2), column: Math.floor((size - first.word.length) / 2), shared: 0 });
  for (const { word, clue } of words) {
    if (placed.length === count) break;
    if (word === first.word) continue;
    const place = bestPlace(grid, size, placed, word, tools);
    if (place) write({ ...place, clue });
  }
  return placed;
}

export function newCrossword(kind, tools) {
  const { size, words: count, level } = KINDS[kind];
  const pool = CLUES.filter(clue => clue.level <= level && clue.level >= level - 1 && clue.word.length <= size - 1);
  let best = null;
  const isShort = () => best.placed.length < count;
  for (let tries = 0; tries < TRIES || (isShort() && tries < MOST_TRIES); tries++) {
    const placed = layWords(size, count, pool, tools);
    const score = placed.length * 10 + placed.reduce((sum, { shared }) => sum + shared, 0);
    if (!best || score > best.score) best = { placed, score };
  }
  return numbered(best.placed);
}

/* Cuts away empty edges and numbers the words, row by row. */
function numbered(placed) {
  const all = placed.flatMap(squaresOf);
  const top = Math.min(...all.map(([row]) => row));
  const left = Math.min(...all.map(([, column]) => column));
  const rows = Math.max(...all.map(([row]) => row)) - top + 1;
  const columns = Math.max(...all.map(([, column]) => column)) - left + 1;
  const answer = Array(rows * columns).fill('');
  const words = placed.map(place => {
    const squares = squaresOf(place).map(([row, column]) => (row - top) * columns + column - left);
    squares.forEach((i, k) => { answer[i] = place.word[k]; });
    return { across: place.across, clue: place.clue, squares };
  });
  const starts = [...new Set(words.map(({ squares }) => squares[0]))].sort((a, b) => a - b);
  words.forEach(word => { word.n = starts.indexOf(word.squares[0]) + 1; });
  words.sort((a, b) => b.across - a.across || a.n - b.n);
  return { rows, columns, answer, words };
}
