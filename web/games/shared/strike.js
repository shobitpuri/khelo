const REACH = 0.34;

export function strikeHtml(from, to, width, height) {
  const [dx, dy] = [Math.sign(to[0] - from[0]) * REACH, Math.sign(to[1] - from[1]) * REACH];
  const [x2, y2] = [to[0] + dx, to[1] + dy];
  const ends = `x1="${from[0] - dx}" y1="${from[1] - dy}" x2="${x2}" y2="${y2}"`;
  return `<svg class="strike" viewBox="0 0 ${width} ${height}" aria-hidden="true"><line class="edge" pathLength="1" ${ends}/><line class="wood" pathLength="1" ${ends}/><circle cx="${x2}" cy="${y2}" r=".1"/></svg>`;
}
