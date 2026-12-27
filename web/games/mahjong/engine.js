import { createContest } from '../shared/contest.js';
import { LAYOUTS, layoutOf, sizeOf, spotsOf } from './layouts.js';
import { deal, isFree, mix, pairsIn } from './rules.js';
import { THEMES } from './themes.js';
import { alike, kindOf } from './tiles.js';

/* Mahjong Tiles without a screen: match free tiles in pairs until none are left. */

const PAIR = 10;
const HINT = 5;
const MIX = 20;
const SECONDS_EACH = 4.2;
const SURPRISE = 99;
const USUAL_COUNT = 100;
/* The tables of 8 tiles wide from before there were layouts. */
const ROWS_BEFORE = { 72: 7, 108: 8, 144: 9 };

const countOf = layout => spotsOf(layout.shapes[0]).length;
const chosen = rules => LAYOUTS.find(({ id }) => id === rules.layout);
const picture = id => `games/mahjong/layouts/${id}.svg`;
export const tableOf = board => board.table || { wide: 8, tall: ROWS_BEFORE[board.tiles.length] || 9, high: 4 };
const leftIn = board => board.tiles.filter(Boolean).length;
const matched = board => (board.tiles.length - leftIn(board)) / 2;

function pair(board, i, j, tools) {
  const [one, other] = [board.tiles[i], board.tiles[j]];
  if (!one || !other || i === j) return false;
  if (!isFree(board.tiles, i) || !isFree(board.tiles, j)) return false;
  if (kindOf(one.f) !== kindOf(other.f)) return false;
  board.tiles[i] = null;
  board.tiles[j] = null;
  board.hint = [];
  tools.step({ sound: 'good' });
  return true;
}

function hint(board) {
  const [first] = pairsIn(board.tiles);
  if (!first || board.hint.length) return false;
  board.hint = first;
  board.hints += 1;
  return true;
}

function shuffle(board, tools) {
  tools.race();
  board.tiles = mix(board.tiles, tableOf(board), tools);
  board.hint = [];
  board.mixes += 1;
  tools.step({ sound: 'card' });
  return true;
}

export const engine = createContest({
  start: 'Tap two tiles that match.',
  options: [
    { key: 'theme', label: 'Tiles', choices: THEMES.map(({ id, title, file, note }) => [title, id, { picture: `games/mahjong/themes/${file}-label.webp`, note }]), value: 1 },
    { key: 'layout', label: 'Layout', choices: [...LAYOUTS.map(layout => [layout.name, layout.id, { picture: picture(layout.id), note: `${countOf(layout)} tiles` }]), ['Surprise', SURPRISE, { picture: picture('surprise'), note: 'Any of them' }]], value: 1 },
    { key: 'minutes', label: 'Time limit', sub: 'For each table', choices: [['No limit', 0], ['10 min', 10], ['15 min', 15]], value: 0 }
  ],
  seconds: rules => Math.round((chosen(rules) ? countOf(chosen(rules)) : USUAL_COUNT) * SECONDS_EACH),
  limit: rules => ([10, 15].includes(rules.minutes) ? rules.minutes : 0),
  deal(rules, tools) {
    const layout = rules.layout === SURPRISE ? LAYOUTS[tools.below(LAYOUTS.length)] : layoutOf(rules.layout);
    const tiles = deal(layout.id, tools);
    return { tiles, theme: rules.theme, table: sizeOf(tiles), hint: [], hints: 0, mixes: 0 };
  },

  act(board, { a, i, j }, tools) {
    if (a === 'pair') return pair(board, i, j, tools);
    if (a === 'hint') return hint(board);
    return a === 'mix' && shuffle(board, tools);
  },

  done: board => leftIn(board) === 0,
  points: board => matched(board) * PAIR - board.hints * HINT - board.mixes * MIX,
  progress: board => ({ text: `${leftIn(board)} tiles left`, part: matched(board) * 2 / board.tiles.length }),
  hide: board => ({ ...board, tiles: alike(board.tiles) }),
  prompt: board => (pairsIn(board.tiles).length ? 'Find two free tiles that match' : 'No pairs left. Mix the tiles'),
  buttons(board) {
    const stuck = !pairsIn(board.tiles).length;
    return [{ label: 'Hint', alt: true, off: stuck || board.hint.length > 0, act: { a: 'hint' } }, { label: 'Mix', alt: !stuck, act: { a: 'mix' } }];
  },
  ending: (board, cleared, time) => (cleared ? `All ${board.tiles.length} tiles cleared in ${time}.` : `${leftIn(board)} tiles were left.`),
  best: G => ({ key: chosen(G.rules) ? chosen(G.rules).name : 'Surprise', value: G.totals[0], text: `${G.totals[0]} points` })
});
