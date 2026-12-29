import { HOUSES, careerOf } from './texts.js';

/* CPU players for Zindagi. Easy ones follow their heart, hard ones follow the money. */

const anyOf = list => list[Math.floor(Math.random() * list.length)];
const best = (list, worth) => [...list].sort((a, b) => worth(b) - worth(a))[0];

const gain = id => (HOUSES[id].odd + HOUSES[id].even) / 2 - HOUSES[id].price;
const richness = (G, seat) => G.cash[seat] - G.loans[seat] * 60000;

/* What the hard ones know: a degree and children pay off, and who is behind has to dare. */
const GOOD_ROADS = { start: 'college', night: 'straight', family: 'home' };
const ROADS = { start: ['college', 'work'], night: ['evenings', 'straight'], family: ['home', 'free'], risk: ['peaks', 'valley'] };

const isBehind = (G, seat) => G.players.some((_, other) => richness(G, other) > richness(G, seat));

function pickRoad(G, seat) {
  if (G.level === 1 || G.level === 2 && Math.random() < 0.4) return anyOf(ROADS[G.fork]);
  if (G.fork === 'night' && !careerOf(G.career[seat]).degree) return 'evenings';
  if (G.fork === 'risk') return isBehind(G, seat) ? 'peaks' : 'valley';
  return GOOD_ROADS[G.fork];
}

function pickCareer(G, seat) {
  const offers = G.fork === 'night' ? [...G.offer, G.career[seat]] : G.offer;
  return G.level === 1 ? anyOf(offers) : best(offers, id => careerOf(id).salary);
}

function atHouse(G, seat) {
  if (!G.offer.length) {
    const canPay = G.cash[seat] >= 150000;
    return { a: G.canBuy && canPay ? 'look' : 'pass' };
  }
  const payable = G.offer.filter(id => HOUSES[id].price <= G.cash[seat] || G.level === 1 && HOUSES[id].price <= G.cash[seat] * 1.3);
  if (!payable.length) return { a: 'pass' };
  const id = G.level === 1 ? anyOf(payable) : best(payable, gain);
  return { a: 'buy', id };
}

function twoNumbers() {
  const first = 1 + Math.floor(Math.random() * 10);
  return [first, 1 + (first + Math.floor(Math.random() * 9)) % 10];
}

function pickRival(G, seat) {
  const rivals = G.players.map((_, k) => k).filter(k => k !== seat);
  return G.level === 1 ? anyOf(rivals) : best(rivals, rival => richness(G, rival));
}

export function think(G, seat) {
  if (G.phase === 'spin') return { a: 'spin' };
  if (G.phase === 'fork') return { a: 'road', road: pickRoad(G, seat) };
  if (G.phase === 'career') return { a: 'career', id: pickCareer(G, seat) };
  if (G.phase === 'house') return atHouse(G, seat);
  if (G.phase === 'rival') return { a: 'duel', rival: pickRival(G, seat) };
  return { a: 'bet', picks: twoNumbers() };
}
