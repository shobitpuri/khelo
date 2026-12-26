/* Which cards on the floor add up. Sets of cards are kept as bits. */

const has = (mask, k) => mask & (1 << k);
const pickFrom = (list, mask) => list.filter((_, k) => has(mask, k));

function bitCount(mask) {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count += 1;
  return count;
}

export function subsets(list) {
  return Array.from({ length: (1 << list.length) - 1 }, (_, k) => pickFrom(list, k + 1));
}

/* The most cards that split into groups worth exactly this value. */
export function bestPartition(list, valueOf, value) {
  const memo = new Map();
  const total = mask => pickFrom(list, mask).reduce((sum, item) => sum + valueOf(item), 0);
  const exact = new Set(Array.from({ length: 1 << list.length }, (_, mask) => mask).filter(mask => mask && total(mask) === value));

  function solve(left) {
    if (memo.has(left)) return memo.get(left);
    let best = { count: 0, mask: 0 };
    for (let part = left; part; part = (part - 1) & left) {
      if (!exact.has(part)) continue;
      const rest = solve(left & ~part);
      const count = rest.count + bitCount(part);
      if (count > best.count) best = { count, mask: part | rest.mask };
    }
    memo.set(left, best);
    return best;
  }

  return pickFrom(list, solve((1 << list.length) - 1).mask);
}
