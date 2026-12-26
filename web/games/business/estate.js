import { GROUPS, META, MULT, SQUARES, fmt } from './board.js';

/* Who owns what, what it is worth, and what may be done with it. No screen here. */

const HOTEL = 5;
const TRAVEL_RENT = [0, 250, 500];
const PER_PIP = [0, 40, 100];
const MANAGE_IN = ['roll', 'buy', 'end', 'jail', 'debt'];
const allSquares = SQUARES.map((_, i) => i);

export const isForSale = i => ['city', 'transport', 'utility'].includes(SQUARES[i].t);
export const groupOf = group => allSquares.filter(i => SQUARES[i].g === group);
export const houseCost = i => GROUPS[SQUARES[i].g].house;
export const unmortgageCost = i => Math.round(SQUARES[i].price * 0.55 / 10) * 10;

export const ownedBy = (G, pi) => allSquares.filter(i => G.owner[i] === pi);
export const countOwned = (G, pi, type) => ownedBy(G, pi).filter(i => SQUARES[i].t === type).length;
export const ownsGroup = (G, pi, group) => groupOf(group).every(i => G.owner[i] === pi);
export const alive = G => G.players.filter(player => !player.out);
export const others = G => G.players.filter((player, pi) => !player.out && pi !== G.turn);

export function rentFor(G, i, pips) {
  const { t, g, price } = SQUARES[i];
  const owner = G.owner[i];
  if (G.mort[i]) return 0;
  if (t === 'transport') return TRAVEL_RENT[countOwned(G, owner, 'transport')];
  if (t === 'utility') return pips * PER_PIP[countOwned(G, owner, 'utility')];
  const base = price / 10;
  if (G.houses[i] > 0) return base * MULT[G.houses[i]];
  return ownsGroup(G, owner, g) ? base * 2 : base;
}

export function netWorth(G, pi) {
  const { out, cash } = G.players[pi];
  if (out) return 0;
  const worth = i => (G.mort[i] ? SQUARES[i].price / 2 : SQUARES[i].price) + (G.houses[i] ? G.houses[i] * houseCost(i) : 0);
  return ownedBy(G, pi).reduce((sum, i) => sum + worth(i), cash);
}

/* ---------- building, selling and mortgages ---------- */

export const canManage = (G, pi) => !G.over && !G.trade && pi === G.turn && MANAGE_IN.includes(G.phase);

export const tradeable = (G, i) => !SQUARES[i].g || groupOf(SQUARES[i].g).every(j => !G.houses[j]);

export function canBuild(G, i) {
  const { t, g } = SQUARES[i];
  if (t !== 'city' || G.phase === 'debt') return false;
  const pi = G.owner[i];
  if (!ownsGroup(G, pi, g) || G.houses[i] >= HOTEL) return false;
  const group = groupOf(g);
  if (group.some(j => G.mort[j])) return false;
  const fewest = Math.min(...group.map(j => G.houses[j]));
  return G.houses[i] === fewest && G.players[pi].cash >= houseCost(i);
}

export function canSellHouse(G, i) {
  const { t, g } = SQUARES[i];
  if (t !== 'city' || !G.houses[i]) return false;
  return G.houses[i] === Math.max(...groupOf(g).map(j => G.houses[j]));
}

export const canMortgage = (G, i) => !G.mort[i] && tradeable(G, i);
export const canUnmortgage = (G, i) => G.mort[i] && G.phase !== 'debt' && G.players[G.owner[i]].cash >= unmortgageCost(i);

/* ---------- trades ---------- */

export function listOf(G, squares, cash) {
  const items = squares.map(i => SQUARES[i].name + (G.mort[i] ? ' (mortgaged)' : ''));
  if (cash > 0) items.push(fmt(cash));
  return items.length ? items.join(', ') : 'Nothing';
}

/* Why this deal can't be made, or nothing when it can. */
export function tradeProblem(G, { from, with: partner, give, get, giveCash, getCash }) {
  const mine = G.players[from];
  const them = G.players[partner];
  const isCash = amount => Number.isInteger(amount) && amount >= 0;
  if (!isCash(giveCash) || !isCash(getCash)) return 'Cash amounts must be whole rupees, zero or more.';
  if (giveCash > mine.cash) return `${mine.name} only has ${fmt(mine.cash)}.`;
  if (getCash > them.cash) return `${them.name} only has ${fmt(them.cash)}.`;
  if (!give.length && !get.length && !giveCash && !getCash) return 'Pick something for at least one side to give.';
  if (give.some(i => G.owner[i] !== from) || get.some(i => G.owner[i] !== partner)) return 'One of those properties has changed hands. Start the trade again.';
  return [...give, ...get].every(i => tradeable(G, i)) ? '' : 'Sell the buildings in a set before trading its cities.';
}

/* ---------- what a city card shows ---------- */

export function deedOf(G, i) {
  const seat = G ? G.owner[i] : -1;
  if (seat < 0) return { i, owner: null, mort: false, houses: 0, set: false };
  const { t, g } = SQUARES[i];
  const { name, color } = G.players[seat];
  const set = g ? ownsGroup(G, seat, g) : countOwned(G, seat, t) === 2;
  return { i, owner: { name, color: META[color].c }, mort: !!G.mort[i], houses: G.houses[i] || 0, set };
}
