import { SUITS, blank, cardName, fullDeck, rankOf, stdFace, suitOf, watching } from '../shared/deck.js';
import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { bestPartition, subsets } from './sums.js';

/* Seep without a screen. */

const THINK_MS = 1000;
const HAND = 12;
const LEAST = 9;
const MOST = 13;
const LOOSE_CARDS = 10;
const SWEEP = 50;

const nameOf = (G, pi) => G.players[pi].name;
const sum = numbers => numbers.reduce((total, n) => total + n, 0);
const itemCards = item => (item.kind === 'card' ? [item.id] : item.cards);

/* ---------- cards and teams ---------- */

function pointsOf(id) {
  if (suitOf(id) === 'S') return rankOf(id);
  if (rankOf(id) === 1) return 1;
  return id === 'D10' ? 6 : 0;
}

const pointsIn = cards => sum(cards.map(pointsOf));

function sortHand(hand) {
  hand.sort((a, b) => rankOf(a) - rankOf(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)));
}

const inTeams = G => G.players.length === 4;
export const teamOf = (G, pi) => (inTeams(G) ? pi % 2 : pi);
export const teamCount = () => 2;
export const teamScore = (G, team) => pointsIn(G.taken[team]) + G.seeps[team] * SWEEP;

export function teamName(G, team) {
  return inTeams(G) ? `${nameOf(G, team)} & ${nameOf(G, team + 2)}` : nameOf(G, team);
}

/* ---------- deal and bid ---------- */

function freshDeck(tools) {
  let deck;
  do {
    deck = tools.shuffle(fullDeck());
  } while (!deck.slice(0, 4).some(id => rankOf(id) >= LEAST));
  return deck;
}

function placeBid(G, pi, value, tools) {
  if (G.phase !== 'bid' || pi !== 0 || value < LEAST || !G.hands[0].some(id => rankOf(id) === value)) return false;
  tools.known(G.deck[0]);
  const { name } = G.players[0];
  G.bid = value;
  G.floor = G.deck.splice(0, 4).map(id => ({ kind: 'card', id }));
  G.phase = 'play';
  G.msg = `${name} bids ${value}. Their first move must use ${value}.`;
  tools.step({ big: `BID ${value}`, text: `${name} bids ${value}`, color: colourOf(G, 0), ids: [] });
  tools.step({ sound: 'good' });
  return true;
}

function dealRest(G, tools) {
  tools.known(G.deck[0]);
  G.hands.forEach((hand, pi) => {
    const wanted = pi === 0 ? HAND - 1 : HAND;
    while (hand.length < wanted && G.deck.length) hand.push(G.deck.pop());
    sortHand(hand);
  });
}

/* ---------- which moves a card has ---------- */

const holds = (G, pi, value, except) => G.hands[pi].some(id => id !== except && rankOf(id) === value);

function captureWith(card, loose, houses) {
  const value = rankOf(card);
  const take = [...houses.filter(house => house.value === value), ...bestPartition(loose, item => rankOf(item.id), value)];
  if (!take.length) return [];
  return [{ type: 'capture', card, take, label: `Capture ${take.flatMap(itemCards).length} with ${cardName(card)}` }];
}

function buildsWith(G, pi, card, loose, houses) {
  const value = rankOf(card);
  const groups = new Map();
  for (const group of subsets(loose)) {
    const total = value + sum(group.map(item => rankOf(item.id)));
    if (total < LEAST || total > MOST || !holds(G, pi, total, card)) continue;
    if (!groups.has(total) || groups.get(total).length < group.length) groups.set(total, group);
  }
  const joins = value >= LEAST && houses.some(house => house.value === value) && holds(G, pi, value, card);
  if (joins) groups.set(value, groups.get(value) || []);
  return [...groups].map(([target, take]) => {
    const there = houses.some(house => house.value === target);
    return { type: 'build', card, take, target, label: there ? `Add to the house of ${target}` : `Build a house of ${target}` };
  });
}

function raisesWith(G, pi, card, houses) {
  return houses.flatMap(house => {
    const target = house.value + rankOf(card);
    if (house.fixed || target > MOST || !holds(G, pi, target, card)) return [];
    if (houses.some(other => other.value === target)) return [];
    return [{ type: 'raise', card, take: [house], target, label: `Raise the house of ${house.value} to ${target}` }];
  });
}

function fitsBid(G, move) {
  const value = move.target === undefined ? rankOf(move.card) : move.target;
  return value === G.bid;
}

function movesFor(G, pi, card) {
  const loose = G.floor.filter(item => item.kind === 'card').slice(0, LOOSE_CARDS);
  const houses = G.floor.filter(item => item.kind === 'house');
  const others = [...captureWith(card, loose, houses), ...buildsWith(G, pi, card, loose, houses), ...raisesWith(G, pi, card, houses)];
  const moves = [...others, { type: 'throw', card, take: [], label: `Throw ${cardName(card)} on the floor` }];
  const legal = G.plays === 0 ? moves.filter(move => fitsBid(G, move)) : moves;
  const ownsHouse = houses.some(house => house.owner === pi);
  const kept = ownsHouse ? legal.filter(move => move.type !== 'throw') : legal;
  return kept.length ? kept : legal;
}

/* ---------- playing a card ---------- */

function capture(G, pi, move, tools) {
  const { id, name } = G.players[pi];
  const team = teamOf(G, pi);
  const cards = [move.card, ...move.take.flatMap(itemCards)];
  const points = pointsIn(cards);
  const lastPlay = !G.deck.length && G.hands.every(hand => !hand.length);
  G.taken[team].push(...cards);
  G.lastCapture = team;
  G.msg = `${name} captured ${cards.length} cards with ${cardName(move.card)}${points ? ` (${points} points)` : ''}.`;
  tools.step({ sound: 'good' });
  if (G.floor.length || lastPlay) return;
  G.seeps[team] += 1;
  tools.step({ big: 'SEEP!', mood: 'good', text: `${name} swept the floor: 50 points`, color: colourOf(G, pi), ids: [id] });
  moment(G, pi, 'Seep!');
  G.msg += ' SEEP! 50 points.';
}

function build(G, pi, { type, card, take, target }, tools) {
  const name = nameOf(G, pi);
  const cards = [card, ...take.flatMap(itemCards)];
  const house = G.floor.find(item => item.kind === 'house' && item.value === target);
  if (house) {
    house.cards.push(...cards);
    house.fixed = true;
    house.owner = pi;
    G.msg = `${name} added to the house of ${target}. It's now fixed.`;
  } else {
    G.floor.push({ kind: 'house', value: target, cards, owner: pi, fixed: false });
    G.msg = `${name} ${type === 'raise' ? 'raised a house' : 'built a house'} of ${target}.`;
    tools.step({ big: `HOUSE OF ${target}`, mood: 'good', text: `${name} ${type === 'raise' ? 'raised' : 'built'} a house`, color: colourOf(G, pi), ids: [] });
  }
  tools.step({ sound: 'card' });
}

function throwCard(G, pi, { card }, tools) {
  G.floor.push({ kind: 'card', id: card });
  G.msg = `${nameOf(G, pi)} threw ${cardName(card)} on the floor.`;
  tools.step({ sound: 'card' });
}

function playMove(G, pi, { card, index }, tools) {
  if (G.phase !== 'play' || !G.hands[pi].includes(card)) return false;
  const moves = movesFor(G, pi, card);
  if (!Number.isInteger(index) || !moves[index]) return false;
  const move = moves[index];
  G.hands[pi] = G.hands[pi].filter(id => id !== card);
  G.floor = G.floor.filter(item => !move.take.includes(item));
  if (move.type === 'capture') capture(G, pi, move, tools);
  else if (move.type === 'throw') throwCard(G, pi, move, tools);
  else build(G, pi, move, tools);
  G.plays += 1;
  if (G.plays === 1) dealRest(G, tools);
  goOn(G, pi, tools);
  return true;
}

function goOn(G, pi, tools) {
  const empty = G.hands.every(hand => !hand.length);
  if (empty && !G.deck.length) {
    endDeal(G, tools);
    return;
  }
  if (empty) {
    tools.known(G.deck[0]);
    G.hands = G.hands.map(() => G.deck.splice(0, HAND));
    G.hands.forEach(sortHand);
    G.msg += ' Fresh cards are dealt.';
  }
  G.turn = (pi + 1) % G.players.length;
}

function endDeal(G, tools) {
  if (G.lastCapture >= 0) G.taken[G.lastCapture].push(...G.floor.flatMap(itemCards));
  G.floor = [];
  const scores = G.taken.map((_, team) => teamScore(G, team));
  const most = Math.max(...scores);
  const best = scores.indexOf(most);
  const tie = scores.every(score => score === most);
  const seats = G.players.map((_, pi) => pi);
  const winners = seats.filter(pi => teamOf(G, pi) === best);
  G.msg = tie ? `It's a tie on ${most} points.` : `${teamName(G, best)} win with ${most} points to ${Math.min(...scores)}.`;
  if (!tie) tools.step({ big: 'WINNER!', text: `${teamName(G, best)}: ${most} points`, color: colourOf(G, winners[0]), ids: winners.map(pi => G.players[pi].id), win: true });
  const title = inTeams(G) ? `${teamName(G, best)} win!` : winsText(nameOf(G, best));
  const seepText = count => (count ? `, ${count} seep` : '');
  finish(G, seats.sort((a, b) => scores[teamOf(G, b)] - scores[teamOf(G, a)]), tie ? 'It\u2019s a tie!' : title, pi => `${scores[teamOf(G, pi)]} points${seepText(G.seeps[teamOf(G, pi)])}`);
}

/* ---------- CPU players ---------- */

const pick = list => list[Math.floor(Math.random() * list.length)];

function worth(G, { type, card, take }) {
  const cards = [card, ...take.flatMap(itemCards)];
  const points = pointsIn(cards);
  if (type === 'capture') return 20 + points * 2 + cards.length + (G.floor.length === take.length ? SWEEP : 0);
  if (type !== 'throw') return 12 + points + cards.length;
  return -pointsOf(card) * 2 - rankOf(card) / 4 - (G.floor.length ? 1 : 0);
}

function think(G, pi) {
  if (G.phase === 'bid') {
    const bids = G.hands[0].map(rankOf).filter(value => value >= LEAST);
    return { a: 'bid', value: G.level === 1 ? pick(bids) : Math.max(...bids) };
  }
  const moves = G.hands[pi].flatMap(card => movesFor(G, pi, card).map((move, index) => ({ ...move, index })));
  const { card, index } = G.level === 1 ? pick(moves) : moves.sort((a, b) => worth(G, b) - worth(G, a))[0];
  return { a: 'move', card, index };
}

/* ---------- what a player sees ---------- */

const houseFace = ({ value }) => ({ id: 'house' + value, t: String(value), s: '\u2302', c: '#fff', bg: 'var(--p-brown)', colr: false, name: `House of ${value}` });
const itemFace = item => (item.kind === 'card' ? stdFace(item.id) : houseFace(item));
const tableOf = G => [{ title: G.phase === 'bid' ? 'Floor (after the bid)' : 'Floor', cards: G.floor.map(itemFace) }];

function bidButtons(G) {
  const bids = [...new Set(G.hands[0].map(rankOf))].filter(value => value >= LEAST);
  return bids.sort((a, b) => a - b).map(value => ({ label: `Bid ${value}`, act: { a: 'bid', value } }));
}

function cardFor(G, pi, id, playing) {
  const plain = { ...stdFace(id), name: cardName(id), moves: [] };
  if (!playing) return plain;
  const moves = movesFor(G, pi, id).map(({ label, type }, index) => ({ label, alt: type === 'throw', act: { a: 'move', card: id, index } }));
  return { ...plain, moves, off: !moves.length };
}

function promptFor(G) {
  if (G.phase === 'bid') return 'Bid a value you hold, 9 to 13';
  return G.plays === 0 ? `Your first move must use ${G.bid}. Tap a card` : 'Tap a card to see what it can do';
}

/* ---------- the engine ---------- */

export const engine = {
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const deck = freshDeck(tools);
    const hands = players.map(() => []);
    hands[0] = deck.splice(0, 4);
    sortHand(hands[0]);
    tools.step({ sound: 'card' });
    return { players, level, rules, turn: 0, over: false, deck, hands, floor: [], taken: [[], []], seeps: [0, 0], bid: 0, phase: 'bid', lastCapture: -1, plays: 0, msg: `${players[0].name} bids first: 9 to 13, using a card in hand.` };
  },

  act(G, seat, action, tools) {
    if (G.over || G.turn !== seat) return false;
    if (action.a === 'bid') return placeBid(G, seat, action.value, tools);
    return action.a === 'move' && playMove(G, seat, action, tools);
  },

  next: G => (!G.over && G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null),

  think,

  view: (G, seat) => ({ ...G, deck: blank(G.deck), hands: G.hands.map((hand, owner) => (owner === seat ? hand : blank(hand))) }),

  remote(G, seat, busy) {
    if (!G.players[seat]) return watching(G, tableOf(G));
    const turn = !G.over && !busy && G.turn === seat && !G.players[seat].cpu;
    const bidding = turn && G.phase === 'bid';
    const team = inTeams(G) ? `Team ${teamOf(G, seat) + 1} · ` : '';
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: `${team}${teamScore(G, teamOf(G, seat))} points` },
      turn,
      status: G.msg,
      prompt: turn ? promptFor(G) : '',
      board: { kind: 'cards', table: tableOf(G), hand: { pick: bidding ? 'none' : 'one', cards: G.hands[seat].map(id => cardFor(G, seat, id, turn && !bidding)) } },
      buttons: bidding ? bidButtons(G) : []
    };
  }
};
