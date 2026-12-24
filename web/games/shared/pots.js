/* Splits what everyone paid into a main pot and side pots. */
export function splitPots(paid, folded) {
  const levels = [...new Set(paid.filter((amount, seat) => amount > 0 && !folded[seat]))].sort((a, b) => a - b);
  const pots = [];
  let below = 0;
  for (const level of levels) {
    const amount = paid.reduce((sum, own) => sum + Math.max(0, Math.min(own, level) - below), 0);
    const seats = paid.flatMap((own, seat) => (own >= level && !folded[seat] ? [seat] : []));
    pots.push({ amount, seats });
    below = level;
  }
  const extra = paid.reduce((sum, own) => sum + Math.max(0, own - below), 0);
  if (pots.length) pots[pots.length - 1].amount += extra;
  return pots;
}

export function compareScores(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] || 0) - (b[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

/* order lists the seats from the dealer's left: odd chips go there first */
export function payOut(paid, folded, scores, order) {
  const won = paid.map(() => 0);
  for (const { amount, seats } of splitPots(paid, folded)) {
    const best = seats.reduce((top, seat) => (compareScores(scores[seat], scores[top]) > 0 ? seat : top));
    const winners = order.filter(seat => seats.includes(seat) && !compareScores(scores[seat], scores[best]));
    const share = Math.floor(amount / winners.length);
    winners.forEach((seat, i) => { won[seat] += share + (i < amount % winners.length ? 1 : 0); });
  }
  return won;
}

export const chips = amount => amount.toLocaleString('en-IN');
