import { ART } from './art.js';

/* Their paper is 72 wide, with an empty edge. */
const VIEW = '5 5 62 62';

export const hasPicture = name => name in ART;

export function pictureHtml(name) {
  return `<i class="zpic" aria-hidden="true"><svg viewBox="${VIEW}">${ART[name]}</svg></i>`;
}

/* The drawings a board needs, once: pictureSvg shows them as often as it likes. */
export function pictureDefs(names) {
  return `<defs>${[...new Set(names)].map(name => `<symbol id="z-${name}" viewBox="${VIEW}" overflow="visible">${ART[name]}</symbol>`).join('')}</defs>`;
}

/* Inside a drawing: centred on x and y. */
export function pictureSvg(name, x, y, size) {
  return `<use href="#z-${name}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"/>`;
}
