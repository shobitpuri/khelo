import { ACROSS, FLAPS, FLAT, SHUT, UPRIGHT, flapOf } from './paper.js';

/* How the paper is held: shut, opened one way or the other, or flat with a flap up. */

const FLAP_OPEN = 2.55;

export const lean = ([right, down]) => ({ right, down });
export const allFlaps = angle => Object.fromEntries(FLAPS.map((_, k) => [`flap${k}`, angle]));
export const inHand = { tilt: 0.24, zoom: 1.16, panX: 0, panY: 0 };
export const fromAbove = { tilt: 0.12, zoom: 1.2, panX: 0, panY: 0 };

export const shutPose = () => ({ ...lean(SHUT), ...allFlaps(0) });
export const openedPose = way => ({ ...lean(way === 1 ? ACROSS : way === 2 ? UPRIGHT : SHUT), ...allFlaps(0) });

export function liftedPose(n) {
  const [x, y] = FLAPS[flapOf(n)];
  return { ...lean(FLAT), ...allFlaps(0), [`flap${flapOf(n)}`]: FLAP_OPEN, tilt: 0.2, zoom: 0.84, panX: -x * 0.4, panY: -y * 0.42 };
}
