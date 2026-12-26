export const INK = 'var(--ink)';
export const PAPER = 'var(--paper)';

const PAWN = 'M0-34a13 13 0 0 1 8 23c2 12 6 20 13 28v9h-42v-9c7-8 11-16 13-28a13 13 0 0 1 8-23Z';

export const pawnHtml = `<svg class="pawn" viewBox="-25 -38 50 68" aria-hidden="true"><path d="${PAWN}"/></svg>`;

export function playerRowsHtml(keys, meta, extra = '') {
  return keys.map(key => `<section class="player off" id="panel-${key}" style="grid-area:${key};--c:${meta[key].c}">
    <span class="chip"></span><b class="pname"></b><span class="badge" hidden></span><span class="info">${extra}<span class="sub"></span></span>
  </section>`).join('');
}

export function badgeFor(player, online) {
  if (online.device && player.id === online.me) return 'You';
  return player.cpu ? 'CPU' : '';
}

export function renderPlayerRow(row, player, { online, on, sub }) {
  row.classList.toggle('off', !player);
  row.classList.toggle('on', !!on);
  if (!player) return;
  const badge = row.querySelector('.badge');
  row.querySelector('.pname').textContent = player.name;
  badge.textContent = badgeFor(player, online);
  badge.hidden = !badge.textContent;
  row.querySelector('.sub').textContent = sub;
}

export function stampOn(board, el, text) {
  const stamp = document.createElement('span');
  stamp.className = 'stamped';
  stamp.textContent = text;
  stamp.style.left = `clamp(18%, ${el.style.left}, 82%)`;
  stamp.style.top = `clamp(8%, ${el.style.top}, 92%)`;
  board.appendChild(stamp);
  setTimeout(() => stamp.remove(), 900);
}
