/*
 * Where every corner of the folded paper is. Nothing stretches: the tips decide the rest.
 *
 * The centre O is the origin. A quarter has a tip (length √2), shares a ridge point (length 1) with each neighbour,
 * and its coloured flap ends in a point outside. A pose is how far the tips lean: [right, down] in radians.
 */

const LONG = Math.SQRT2;
const CENTRE = [0, 0, 0];
const QUARTERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

export const SHUT = [0, 0];
export const ACROSS = [0.56, 0];
export const UPRIGHT = [0, 0.56];
export const FLAT = [Math.PI / 2 * Math.SQRT1_2, Math.PI / 2 * Math.SQRT1_2];

export const minus = (a, b) => a.map((n, i) => n - b[i]);
export const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
export const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
export const size = a => Math.hypot(...a);

function tipOf([right, down]) {
  const lean = Math.min(Math.hypot(right, down), Math.PI / 2);
  const turn = Math.atan2(down, right);
  const reach = LONG * Math.sin(lean);
  const out = Math.min(1, reach * Math.cos(turn));
  const sideways = Math.min(1, reach * Math.sin(turn));
  return [out, sideways, Math.sqrt(Math.max(0, 2 - out * out - sideways * sideways))];
}

/* How far a ridge leans, when the tips beside it are this far out and this high. */
const ridgeLean = (out, up) => Math.atan2(out, up) + Math.acos(Math.min(1, 1 / Math.hypot(out, up)));

/* The other side of the plane through three points. */
function mirrored(point, [a, b, c]) {
  const normal = cross(minus(b, a), minus(c, a));
  const away = 2 * dot(minus(point, a), normal) / dot(normal, normal);
  return point.map((n, i) => n - away * normal[i]);
}

export function foldPaper(pose) {
  const [out, down, up] = tipOf(pose);
  const right = ridgeLean(out, up);
  const front = ridgeLean(down, up);
  return QUARTERS.map(([x, y]) => {
    const tip = [x * out, y * down, up];
    const side = [x * Math.sin(right), 0, Math.cos(right)];
    const end = [0, y * Math.sin(front), Math.cos(front)];
    return { x, y, tip, side, end, point: mirrored(CENTRE, [tip, side, end]) };
  });
}

/* A number flap swings up around its outer edge, only when the paper lies flat. */
export function swung([x, y], angle) {
  const reach = 1 - Math.cos(angle);
  return [x * reach, y * reach, Math.sin(angle)];
}

/* The numbers go round like on a clock face: 1 and 8 share the right flap. */
export const HALVES = [[0, 'side'], [0, 'end'], [1, 'end'], [1, 'side'], [2, 'side'], [2, 'end'], [3, 'end'], [3, 'side']];
export const flapOf = number => Math.floor((number % 8) / 2);
export const FLAPS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/* Opened across you see the numbers of the front and the back flap, opened upright the other four. */
export const numbersSeen = way => [1, 2, 3, 4, 5, 6, 7, 8].filter(number => (way === 1) === (HALVES[number - 1][1] === 'end'));
