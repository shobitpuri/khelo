import { REDUCED } from './util.js';

const TURN_MS = 620;
const EASE = 'cubic-bezier(.77,0,.175,1)';

/* The board is already drawn the new way: start from the old way and turn. */
export function turnBoard(board, upright, degrees, wait = 0) {
  if (REDUCED || !degrees) return;
  const timing = { duration: TURN_MS, delay: wait, easing: EASE, fill: 'backwards' };
  board.animate({ rotate: [`${-degrees}deg`, '0deg'], scale: [1, 0.74, 1] }, timing);
  for (const el of upright) el.animate({ rotate: [`${degrees}deg`, '0deg'] }, timing);
}
