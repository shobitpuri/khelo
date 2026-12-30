import { INK, PAPER } from '../shared/players.js';
import { LADDERS, ROW_TINTS, SNAKES, SNAKE_COLORS, cellXY } from './board.js';

function snakePoints(head, tail) {
  const [x1, y1] = cellXY(head);
  const [x2, y2] = cellXY(tail);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length;
  const ny = dx / length;
  const waves = Math.max(1, Math.round(length / 2.2));
  const points = [];
  const count = 48;
  for (let i = 0; i <= count; i++) {
    const s = i / count;
    const swing = Math.sin(s * waves * Math.PI * 2) * 0.34 * (1 - s * 0.35);
    points.push([x1 + dx * s + nx * swing, y1 + dy * s + ny * swing]);
  }
  return points;
}

export const SNAKE_PATHS = {};
for (const head in SNAKES) SNAKE_PATHS[head] = snakePoints(+head, SNAKES[head]);

function drawSnake(head, index) {
  const points = SNAKE_PATHS[head];
  const [body, spots] = SNAKE_COLORS[index % SNAKE_COLORS.length];
  const left = [];
  const right = [];
  points.forEach((p, i) => {
    const a = points[Math.max(i - 1, 0)];
    const b = points[Math.min(i + 1, points.length - 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    const width = 0.19 * (1 - i / points.length) + 0.04;
    left.push([p[0] - ty / tl * width, p[1] + tx / tl * width]);
    right.push([p[0] + ty / tl * width, p[1] - tx / tl * width]);
  });
  const outline = [...left, ...right.reverse()].map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(' ');
  const dots = points.filter((p, i) => i > 3 && i % 4 === 0 && i < points.length - 3)
    .map((p, i) => `<circle cx="${p[0].toFixed(3)}" cy="${p[1].toFixed(3)}" r="${(0.075 * (1 - i / 14) + 0.025).toFixed(3)}" fill="${spots}"/>`).join('');
  const [hx, hy] = points[0];
  const ux = points[0][0] - points[2][0];
  const uy = points[0][1] - points[2][1];
  const ul = Math.hypot(ux, uy) || 1;
  const dx = ux / ul;
  const dy = uy / ul;
  const eye = (side) => {
    const ex = hx + dx * 0.07 - dy * 0.11 * side;
    const ey = hy + dy * 0.07 + dx * 0.11 * side;
    return `<circle cx="${ex.toFixed(3)}" cy="${ey.toFixed(3)}" r=".075" fill="#fff"/><circle cx="${(ex + dx * 0.02).toFixed(3)}" cy="${(ey + dy * 0.02).toFixed(3)}" r=".04" fill="#1a1a1a"/>`;
  };
  const tip = [hx + dx * 0.4, hy + dy * 0.4];
  const tongue = `<path d="M${(hx + dx * 0.25).toFixed(3)} ${(hy + dy * 0.25).toFixed(3)}L${tip[0].toFixed(3)} ${tip[1].toFixed(3)}M${tip[0].toFixed(3)} ${tip[1].toFixed(3)}l${(dx * 0.08 - dy * 0.06).toFixed(3)} ${(dy * 0.08 + dx * 0.06).toFixed(3)}M${tip[0].toFixed(3)} ${tip[1].toFixed(3)}l${(dx * 0.08 + dy * 0.06).toFixed(3)} ${(dy * 0.08 - dx * 0.06).toFixed(3)}" stroke="${INK}" stroke-width=".05" stroke-linecap="round" fill="none"/>`;
  return `<g><polygon points="${outline}" fill="${body}" stroke="${INK}" stroke-width=".05" stroke-linejoin="round"/>${dots}${tongue}
    <ellipse cx="${hx.toFixed(3)}" cy="${hy.toFixed(3)}" rx=".27" ry=".27" fill="${body}" stroke="${INK}" stroke-width=".05"/>${eye(1)}${eye(-1)}</g>`;
}

function drawLadder(bottom, top) {
  const [x1, y1] = cellXY(bottom);
  const [x2, y2] = cellXY(top);
  const length = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  const nx = -uy * 0.2;
  const ny = ux * 0.2;
  const ax = x1 - ux * 0.18;
  const ay = y1 - uy * 0.18;
  const bx = x2 + ux * 0.18;
  const by = y2 + uy * 0.18;
  const rails = `M${ax + nx} ${ay + ny}L${bx + nx} ${by + ny}M${ax - nx} ${ay - ny}L${bx - nx} ${by - ny}`;
  const rungCount = Math.floor((length + 0.36) / 0.36);
  let rungs = '';
  for (let i = 1; i < rungCount; i++) {
    const s = i / rungCount;
    const cx = ax + (bx - ax) * s;
    const cy = ay + (by - ay) * s;
    rungs += `M${(cx + nx).toFixed(3)} ${(cy + ny).toFixed(3)}L${(cx - nx).toFixed(3)} ${(cy - ny).toFixed(3)}`;
  }
  return `<g stroke-linecap="round"><path d="${rails}${rungs}" stroke="${INK}" stroke-width=".17"/><path d="${rails}${rungs}" stroke="var(--card)" stroke-width=".08"/></g>`;
}

/* What lies on the board, 10 by 10. */
export function boardArt() {
  const parts = [];
  for (let n = 1; n <= 100; n++) {
    const [x, y] = cellXY(n);
    const row = Math.floor((n - 1) / 10);
    const col = Math.floor(x);
    const fill = n === 100 ? 'var(--gold)' : (row + col) % 2 ? ROW_TINTS[row % ROW_TINTS.length] : PAPER;
    parts.push(`<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" fill="${fill}"/>`);
  }
  for (const bottom in LADDERS) parts.push(drawLadder(+bottom, LADDERS[bottom]));
  Object.keys(SNAKES).forEach((head, i) => parts.push(drawSnake(head, i)));
  const [fx, fy] = cellXY(100);
  parts.push(`<path d="M${fx - 0.26} ${fy + 0.22}l-.04-.34.17.13.13-.22.13.22.17-.13-.04.34z" fill="${PAPER}" stroke="${INK}" stroke-width=".04"/>`);
  for (let n = 1; n <= 100; n++) {
    const [x, y] = cellXY(n);
    parts.push(`<text x="${x - 0.42}" y="${y - 0.2}" font-size=".26" font-weight="700" stroke="${PAPER}" stroke-width=".09" stroke-linejoin="round" paint-order="stroke" fill="${INK}" font-family="var(--text)">${n}</text>`);
  }
  return parts.join('');
}
