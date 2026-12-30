import { GAMES } from '../../web/app/registry.js';
import { Refusal } from './accounts.js';

/* What a device says about its own games: only known words and small numbers get in. */

export const PUZZLES = new Set(['mahjong', 'solitaire', 'marbles', 'sudoku', 'queens', 'crossword']);

const MOST_AT_ONCE = 30;
const DAY_S = 24 * 3600;
const isCount = (value, least, most) => Number.isInteger(value) && value >= least && value <= most;
const isText = (value, sign) => typeof value === 'string' && sign.test(value);

function readPlay(said) {
  const { key, game, seconds, players, level = 0, place = 0, result = null, variant = '', points = null, ago = 0 } = said || {};
  const fine = Object.hasOwn(GAMES, game) && isText(key, /^[\w .:-]{1,60}$/) && isCount(seconds, 0, DAY_S) && isCount(players, 1, 12)
    && isCount(level, 0, 3) && isCount(place, 0, players) && [null, -1, 0, 1].includes(result) && isCount(ago, 0, 60 * DAY_S);
  if (!fine) return null;
  const isPuzzle = PUZZLES.has(game) && players === 1;
  const scored = isPuzzle && isCount(points, 0, 9999) && isText(variant, /^[\w ,.&'-]{1,40}$/);
  if (points !== null && !scored) return null;
  return { key, game, seconds, players, level, place, result, ago, variant: scored ? variant : '', points };
}

export function readPlays({ plays }) {
  if (!Array.isArray(plays) || plays.length > MOST_AT_ONCE) throw new Refusal('That made no sense.');
  return plays.map(readPlay).filter(Boolean);
}
