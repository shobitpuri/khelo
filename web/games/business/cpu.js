import { FINE, GROUPS, SQUARES } from './board.js';
import { canBuild, canMortgage, canSellHouse, canUnmortgage, groupOf, houseCost, ownedBy, ownsGroup, tradeable, unmortgageCost } from './estate.js';

/* How CPU players run their business. No screen here. */

const RESERVE = 2500;
const ASK_AGAIN = 12;

/* ---------- what a city is worth to somebody ---------- */

export function valueTo(G, i, pi) {
  const { t, g, price } = SQUARES[i];
  const mates = SQUARES.map((_, j) => j).filter(j => j !== i && (g ? SQUARES[j].g === g : SQUARES[j].t === t));
  const mine = mates.filter(j => G.owner[j] === pi).length;
  const owners = new Set(mates.map(j => G.owner[j]));
  const blocks = mates.length && owners.size === 1 && !owners.has(-1) && !owners.has(pi);
  let value = price;
  if (mates.length && mine === mates.length) value *= 2;
  else if (mine > 0) value *= 1.4;
  return blocks ? value * 1.5 : value;
}

export const bidLimit = (G, i, pi, random) => Math.round(valueTo(G, i, pi) * (0.75 + random * 0.35) / 100) * 100;

/* Would the CPU player who gets this offer take it? */
export function isFair(G, { from, with: receiver, give, get, giveCash, getCash }) {
  const half = i => (G.mort[i] ? 0.5 : 1);
  const gain = give.reduce((sum, i) => sum + valueTo(G, i, receiver) * half(i), giveCash);
  const loss = get.reduce((sum, i) => {
    const { g, price } = SQUARES[i];
    let value = price * half(i);
    if (g && ownsGroup(G, receiver, g)) value *= 2.5;
    if (valueTo(G, i, from) >= price * 2) value *= 2;
    return sum + value;
  }, getCash);
  return G.players[receiver].cash - getCash >= 500 && gain >= loss * 1.15 + 100;
}

/* ---------- one decision at a time ---------- */

function wantsToBuy(G, pi) {
  const { cash, pos } = G.players[pi];
  const { price } = SQUARES[pos];
  const keen = valueTo(G, pos, pi) > price * 1.3;
  return cash - price >= (keen ? 300 : 2000);
}

function chooseBid(G, pi) {
  const { bid, limits } = G.auction;
  const limit = Math.min(limits[pi] ?? SQUARES[G.auction.sq].price, G.players[pi].cash - 800);
  if (bid + 100 > limit) return { a: 'auctionPass' };
  return { a: limit - bid >= 2000 && bid + 500 <= limit ? 'bid500' : 'bid100' };
}

const cheapest = list => list.sort((a, b) => SQUARES[a].price - SQUARES[b].price)[0];

/* What to give up first when a debt can't be paid. */
function nextToSell(G, pi) {
  const owned = ownedBy(G, pi);
  const inSet = i => !!SQUARES[i].g && ownsGroup(G, pi, SQUARES[i].g);
  const mortgageable = owned.filter(i => canMortgage(G, i));
  const loose = mortgageable.filter(i => !inSet(i));
  if (loose.length) return { a: 'manage', action: 'mortgage', i: cheapest(loose) };
  const [building] = owned.filter(i => canSellHouse(G, i)).sort((a, b) => houseCost(a) - houseCost(b));
  if (building !== undefined) return { a: 'manage', action: 'sellHouse', i: building };
  return mortgageable.length ? { a: 'manage', action: 'mortgage', i: cheapest(mortgageable) } : null;
}

function nextToBuild(G, pi) {
  const { cash } = G.players[pi];
  const options = ownedBy(G, pi).filter(i => canBuild(G, i) && cash - houseCost(i) >= RESERVE);
  if (!options.length) return null;
  const [i] = options.sort((a, b) => G.houses[a] - G.houses[b] || SQUARES[b].price - SQUARES[a].price);
  return { a: 'manage', action: 'build', i };
}

/* The one city still missing from a set, when it is worth asking for. */
function cityToAskFor(G, pi) {
  for (const group of Object.keys(GROUPS)) {
    const missing = groupOf(group).filter(i => G.owner[i] !== pi);
    const [i] = missing;
    const owner = G.owner[i];
    if (missing.length !== 1 || owner < 0 || G.players[owner].out || !tradeable(G, i)) continue;
    const key = pi + ':' + i;
    if (G.offers[key] !== undefined && G.turns - G.offers[key] < ASK_AGAIN) continue;
    const price = Math.round(SQUARES[i].price * 2.4 / 100) * 100;
    if (G.players[pi].cash - price >= 1500) return { key, deal: { from: pi, with: owner, give: [], get: [i], giveCash: price, getCash: 0 } };
  }
  return null;
}

/* ---------- a whole turn: small things first, then the move ---------- */

function payOrGiveUp(G, pi, doFirst) {
  const isShort = () => G.players[pi].cash < G.debt.amount;
  for (let next = nextToSell(G, pi); next && isShort(); next = nextToSell(G, pi)) doFirst(next);
  return { a: isShort() ? 'giveUp' : 'pay' };
}

function improve(G, pi, doFirst) {
  for (const i of ownedBy(G, pi)) {
    if (canUnmortgage(G, i) && G.players[pi].cash - unmortgageCost(i) >= 7000) doFirst({ a: 'manage', action: 'unmortgage', i });
  }
  for (let next = nextToBuild(G, pi); next; next = nextToBuild(G, pi)) doFirst(next);
}

function leaveJail(G, pi) {
  const { free, cash } = G.players[pi];
  if (free.length) return { a: 'card' };
  return { a: cash >= FINE + 5000 ? 'fine' : 'jailRoll' };
}

/* G is a copy: apply() tries each small thing on it, so the next one follows. */
export function decide(G, pi, apply) {
  const first = [];
  const doFirst = action => {
    first.push(action);
    apply(G, pi, action);
  };
  const { phase } = G;
  if (G.trade) return { a: 'tradeAnswer', yes: isFair(G, G.trade) };
  if (phase === 'auction') return chooseBid(G, pi);
  if (phase === 'buy') return { a: wantsToBuy(G, pi) ? 'buy' : 'skip' };
  if (phase === 'debt') {
    const then = payOrGiveUp(G, pi, doFirst);
    return { a: 'plan', first, then };
  }
  improve(G, pi, doFirst);
  if (phase === 'jail') return { a: 'plan', first, then: leaveJail(G, pi) };
  const wish = phase === 'roll' && cityToAskFor(G, pi);
  if (wish) {
    const { key, deal } = wish;
    const partnerIsCpu = G.players[deal.with].cpu;
    first.push({ a: 'asked', key });
    if (!partnerIsCpu || isFair(G, deal)) first.push({ ...deal, a: 'trade' });
    if (!partnerIsCpu) return { a: 'plan', first, then: null };
  }
  return { a: 'plan', first, then: { a: phase === 'roll' || G.again ? 'roll' : 'end' } };
}
