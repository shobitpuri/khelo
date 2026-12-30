import { SUIT_NAME, blank, cardName, fullDeck, rankOf, sortBySuit, stdFace, suitOf, watching } from '../shared/deck.js';
import { finish, moment, ordinal } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';

/* Bhabhi without a screen. The folder has its first name: saves and rooms know it by that. */

const THINK_MS = 800;
const TRICK_STAYS_MS = 1600;
const BROWN = 'var(--p-brown)';

const nameOf = (G, pi) => G.players[pi].name;
const power = id => (rankOf(id) === 1 ? 14 : rankOf(id));
export const ledSuit = G => (G.trick.length ? suitOf(G.trick[0].id) : null);

/* ---------- rules ---------- */

const sortHand = hand => sortBySuit(hand, power);

function seatsFrom(hands, leader) {
  const n = hands.length;
  return Array.from({ length: n }, (_, k) => (leader + k) % n).filter(pi => hands[pi].length);
}

function legalCards(G, pi) {
  const hand = G.hands[pi];
  const opening = !G.trick.length && !G.out.length && !G.lastTrick && hand.includes('S1');
  if (opening) return ['S1'];
  const follow = hand.filter(id => suitOf(id) === ledSuit(G));
  return follow.length ? follow : hand.slice();
}

export function highestOfSuit(G) {
  const suit = ledSuit(G);
  return G.trick.filter(card => suitOf(card.id) === suit).sort((a, b) => power(b.id) - power(a.id))[0];
}

function markOut(G, pi, tools) {
  if (G.out.includes(pi)) return;
  G.out.push(pi);
  const { id, name } = G.players[pi];
  tools.step({ big: 'SAFE!', mood: 'good', text: `${name} is out of cards (${ordinal(G.out.length)})`, color: colourOf(G, pi), ids: [id] });
  moment(G, pi, 'Safe!');
}

function cutTrick(G, pi, tools) {
  const name = nameOf(G, pi);
  const picker = highestOfSuit(G).pi;
  const count = G.trick.length;
  G.msg = `${name} can't follow suit and cuts! ${nameOf(G, picker)} picks up ${count} cards.`;
  tools.step({ big: 'CUT!', mood: 'bad', text: `${name} cuts. ${nameOf(G, picker)} picks up ${count} cards`, color: colourOf(G, pi), ids: [G.players[pi].id, G.players[picker].id] });
  moment(G, picker, `+${count}`);
  G.pending = { kind: 'cut', who: picker };
}

function playCard(G, pi, id, tools) {
  if (G.pending || G.turn !== pi || !legalCards(G, pi).includes(id)) return false;
  G.hands[pi] = G.hands[pi].filter(card => card !== id);
  sortHand(G.hands[pi]);
  const cut = G.trick.length > 0 && suitOf(id) !== ledSuit(G);
  G.trick.push({ pi, id, cut });
  tools.step({ sound: 'card' });
  if (cut) cutTrick(G, pi, tools);
  if (!G.hands[pi].length) markOut(G, pi, tools);
  if (cut) return true;
  if (G.trick.length < G.order.length) {
    G.turn = G.order[G.trick.length];
    G.msg = `${nameOf(G, pi)} played ${cardName(id)}. ${nameOf(G, G.turn)}'s turn.`;
    return true;
  }
  const top = highestOfSuit(G).pi;
  G.msg = `Everyone followed suit. The cards are thrown away and ${nameOf(G, top)} played highest.`;
  G.pending = { kind: 'clean', who: top };
  return true;
}

function resolveTrick(G, tools) {
  const { kind, who } = G.pending;
  const cards = G.trick.map(card => card.id);
  G.lastTrick = { cards, kind, who };
  if (kind === 'cut') {
    G.hands[who].push(...cards);
    sortHand(G.hands[who]);
    G.out = G.out.filter(pi => pi !== who);
  }
  G.trick = [];
  G.pending = null;
  const left = G.players.map((_, seat) => seat).filter(seat => G.hands[seat].length);
  if (left.length <= 1) {
    endGame(G, left.length ? left[0] : who, tools);
    return;
  }
  [G.turn] = seatsFrom(G.hands, who);
  G.order = seatsFrom(G.hands, G.turn);
  G.msg = kind === 'cut' ? `${nameOf(G, who)} picked up the cards and leads.` : `${nameOf(G, G.turn)} leads.`;
}

function endGame(G, bhabhi, tools) {
  const { id, name } = G.players[bhabhi];
  G.msg = `${name} is the Bhabhi!`;
  moment(G, bhabhi, 'Bhabhi!');
  tools.step({ big: 'BHABHI!', text: `${name} is left holding the cards`, color: BROWN, ids: [id], win: true });
  const safe = G.out.filter(pi => pi !== bhabhi);
  const others = G.players.map((_, pi) => pi).filter(pi => pi !== bhabhi && !safe.includes(pi));
  finish(G, [...safe, ...others, bhabhi], `${name} is the Bhabhi!`, pi => (pi === bhabhi ? `${G.hands[pi].length} cards left` : 'Safe'));
}

/* ---------- CPU players ---------- */

function chooseLead(G, pi, legal) {
  const counts = {};
  G.hands[pi].forEach(id => { counts[suitOf(id)] = (counts[suitOf(id)] || 0) + 1; });
  return legal.sort((a, b) => power(a) - power(b) || counts[suitOf(b)] - counts[suitOf(a)])[0];
}

function chooseCard(G, pi) {
  const legal = legalCards(G, pi);
  if (G.level === 1) return legal[Math.floor(Math.random() * legal.length)];
  if (!G.trick.length) return chooseLead(G, pi, legal);
  const highFirst = legal.sort((a, b) => power(b) - power(a));
  const following = suitOf(legal[0]) === ledSuit(G);
  const last = G.trick.length === G.order.length - 1;
  if (!following || last) return highFirst[0];
  const best = power(highestOfSuit(G).id);
  return highFirst.find(id => power(id) < best) || highFirst[highFirst.length - 1];
}

/* ---------- what a player sees ---------- */

const tableOf = G => [{ title: ledSuit(G) ? `${SUIT_NAME[ledSuit(G)]} led` : 'Waiting for the lead', cards: G.trick.map(card => stdFace(card.id)) }];

function promptFor(G, legal) {
  const suit = ledSuit(G);
  if (!suit) return 'Your lead: play any card';
  if (legal.length && suitOf(legal[0]) === suit) return `Follow suit: play a ${SUIT_NAME[suit].slice(0, -1)}`;
  return `No ${SUIT_NAME[suit]}! Cut with any card`;
}

function cardFor(id, legal) {
  const name = cardName(id);
  const fits = legal.includes(id);
  return { ...stdFace(id), name, off: !fits, moves: fits ? [{ label: `Play ${name}`, act: { a: 'play', id } }] : [] };
}

/* ---------- the engine ---------- */

export const engine = {
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const deck = tools.shuffle(fullDeck());
    const hands = players.map((_, seat) => deck.filter((id, k) => k % players.length === seat));
    hands.forEach(sortHand);
    const turn = hands.findIndex(hand => hand.includes('S1'));
    tools.step({ sound: 'card' });
    return { players, level, rules, turn, over: false, hands, out: [], trick: [], pending: null, lastTrick: null, order: seatsFrom(hands, turn), msg: `${players[turn].name} has the Ace of spades, so that card goes first.` };
  },

  act: (G, seat, { a, id }, tools) => !G.over && a === 'play' && playCard(G, seat, id, tools),

  next(G) {
    if (G.over) return null;
    if (G.pending) return { kind: 'resolve', wait: TRICK_STAYS_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null;
  },

  advance: (G, due, tools) => resolveTrick(G, tools),

  think: (G, pi) => ({ a: 'play', id: chooseCard(G, pi) }),

  view: (G, seat) => ({ ...G, hands: G.hands.map((hand, owner) => (owner === seat ? hand : blank(hand))) }),

  remote(G, seat, busy) {
    if (!G.players[seat]) return watching(G, tableOf(G));
    const turn = !G.over && !G.pending && !busy && G.turn === seat && !G.players[seat].cpu;
    const legal = turn ? legalCards(G, seat) : [];
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: G.out.includes(seat) ? 'Safe!' : `${G.hands[seat].length} cards` },
      turn,
      status: G.msg,
      prompt: turn ? promptFor(G, legal) : '',
      board: { kind: 'cards', table: tableOf(G), hand: { pick: 'one', quick: true, cards: G.hands[seat].map(id => cardFor(id, legal)) } },
      buttons: []
    };
  }
};
