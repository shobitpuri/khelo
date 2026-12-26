/* Where every card of a solitaire table lies, in pixels. No drawing here. */

const TALL = 1.4;
const COLUMNS = 7;

export const SPOTS = ['stock', 'waste', 'home0', 'home1', 'home2', 'home3', 'pile0', 'pile1', 'pile2', 'pile3', 'pile4', 'pile5', 'pile6'];

export function measure(width, height) {
  const wide = width / (COLUMNS + (COLUMNS - 1) * 0.12);
  const card = Math.max(20, Math.min(wide, height / TALL / 4.1));
  const gap = Math.min(card * 0.3, (width - card * COLUMNS) / (COLUMNS - 1));
  const left = (width - card * COLUMNS - gap * (COLUMNS - 1)) / 2;
  return { card, tall: card * TALL, gap, left, height };
}

const column = ({ card, gap, left }, n) => left + n * (card + gap);

export function placeOf(size, spot) {
  if (spot === 'stock') return { x: column(size, 0), y: 0 };
  if (spot === 'waste') return { x: column(size, 1), y: 0 };
  const n = Number(spot[4]);
  if (spot.startsWith('home')) return { x: column(size, 3 + n), y: 0 };
  return { x: column(size, n), y: size.tall * 1.16 };
}

/* A long pile closes up so that it stays on the table. */
function stepsFor(size, { down, up }) {
  const room = size.height - size.tall * 2.2;
  const wanted = { down: size.tall * 0.14, up: size.tall * 0.3 };
  const needed = down.length * wanted.down + Math.max(0, up.length - 1) * wanted.up;
  const squeeze = needed > room ? room / needed : 1;
  return { down: wanted.down * squeeze, up: wanted.up * squeeze };
}

export function layCards(size, board) {
  const cards = [];
  const lay = (slot, spot, index, x, y, open) => cards.push({ slot, spot, index, x, y, open, z: cards.length });
  const stock = placeOf(size, 'stock');
  board.stock.forEach((slot, k) => lay(slot, 'stock', k, stock.x + Math.floor(k / 9) * 1.5, stock.y - Math.floor(k / 9) * 1.5, false));
  const waste = placeOf(size, 'waste');
  const fanned = Math.min(board.draw, board.waste.length);
  board.waste.forEach((slot, k) => {
    const place = Math.max(0, k - (board.waste.length - fanned));
    lay(slot, 'waste', k, waste.x + place * size.card * 0.24, waste.y, true);
  });
  board.homes.forEach((home, n) => {
    const { x, y } = placeOf(size, `home${n}`);
    home.forEach((slot, k) => lay(slot, `home${n}`, k, x, y, true));
  });
  board.piles.forEach((pile, n) => {
    const { x, y } = placeOf(size, `pile${n}`);
    const step = stepsFor(size, pile);
    pile.down.forEach((slot, k) => lay(slot, `pile${n}`, k, x, y + k * step.down, false));
    pile.up.forEach((slot, k) => lay(slot, `pile${n}`, k, x, y + pile.down.length * step.down + k * step.up, true));
  });
  return cards;
}

/* The pile a dragged card is nearest to. */
export function spotAt(size, x, y) {
  const centre = { x: x + size.card / 2, y: y + size.tall / 2 };
  const top = centre.y < size.tall * 1.1;
  const near = SPOTS.filter(spot => (top ? spot.startsWith('home') : spot.startsWith('pile')))
    .map(spot => ({ spot, away: Math.abs(placeOf(size, spot).x + size.card / 2 - centre.x) }))
    .sort((a, b) => a.away - b.away)[0];
  return near && near.away < size.card ? near.spot : '';
}
