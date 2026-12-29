import { blank, cardName, fullDeck, stdFace, watching } from '../shared/deck.js';
import { moment } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { chips, compareScores, payOut } from '../shared/pots.js';
import { handsIn, isLastHand, seatAfter, tellWinner } from '../shared/stakes.js';
import { PURE_RUN, RUN, TRIO, betsFor, handName, scoreHand, stakeAfter, strength } from './rules.js';

/* Teen Patti without a screen. */

const REVEAL_MS = 9000;
const PILE = 16;

const nameOf = (G, pi) => G.players[pi].name;
const inHand = (G, pi) => !G.out[pi] && !G.packed[pi];
const canBet = (G, pi) => inHand(G, pi) && G.chips[pi] > 0;
const seatsIn = G => G.players.map((_, pi) => pi).filter(pi => inHand(G, pi));
const bootOf = G => (G.rules && G.rules.boot) || 10;
const startChips = G => (G.rules && G.rules.chips) || 1000;
export const potOf = G => G.paid.reduce((sum, amount) => sum + amount, 0);
export { handsIn };

/* ---------- a hand ---------- */

function startHand(G, tools) {
  const none = value => G.players.map(() => value);
  const deck = tools.shuffle(fullDeck());
  G.round += 1;
  G.packed = none(false);
  G.seen = none(false);
  G.paid = none(0);
  G.hands = G.out.map(out => (out ? [] : deck.splice(0, 3)));
  G.stake = bootOf(G);
  G.pile = [];
  G.shown = [];
  G.won = null;
  G.peek = null;
  G.side = null;
  G.phase = 'bet';
  seatsIn(G).forEach(pi => pay(G, pi, bootOf(G)));
  G.turn = seatAfter(G, G.dealer, canBet);
  if (G.turn < 0) {
    reveal(G, -1, tools);
    return;
  }
  G.msg = `Everyone puts in ${bootOf(G)}. ${nameOf(G, G.turn)} starts.`;
  tools.step({ sound: 'card' });
  if (handsIn(G) && G.round === handsIn(G)) tools.step({ big: 'LAST HAND!', mood: 'good', text: 'Make it count', color: colourOf(G, G.turn), ids: [] });
}

function pay(G, pi, amount) {
  const given = Math.min(amount, G.chips[pi]);
  G.chips[pi] -= given;
  G.paid[pi] += given;
  G.betCount += 1;
  G.pile = [...G.pile, { id: `chip${G.betCount}`, amount: given }].slice(-PILE);
  return given;
}

function look(G, pi, tools) {
  if (G.seen[pi]) return false;
  tools.known(G.hands[pi][0]);
  G.seen[pi] = true;
  G.msg = `${nameOf(G, pi)} looked at the cards.`;
  tools.step({ sound: 'card' });
  return true;
}

function bet(G, pi, raise, tools) {
  const { least, most } = betsFor(G.stake, G.seen[pi]);
  const asked = raise ? most : least;
  const given = pay(G, pi, asked);
  tools.step({ sound: 'chip' });
  if (given === asked) G.stake = stakeAfter(asked, G.seen[pi]);
  G.msg = `${nameOf(G, pi)} ${raise ? 'raised with' : 'bet'} ${chips(given)}${G.seen[pi] ? '' : ' blind'}.`;
  if (raise && !G.seen[pi] && G.chips[pi]) moment(G, pi, 'Blind raise!', 'good');
  if (!G.chips[pi]) {
    moment(G, pi, 'All in!');
    tools.step({ big: 'ALL IN!', text: `${nameOf(G, pi)} has everything in the pot`, color: colourOf(G, pi), ids: [G.players[pi].id] });
  }
  moveOn(G, pi, tools);
  return true;
}

function pack(G, pi, tools) {
  G.packed[pi] = true;
  G.msg = `${nameOf(G, pi)} packed.`;
  tools.step({ sound: 'card' });
  moveOn(G, pi, tools);
  return true;
}

function moveOn(G, pi, tools) {
  const left = seatsIn(G);
  if (left.length === 1) {
    winUnseen(G, left[0], tools);
    return;
  }
  const next = seatAfter(G, pi, canBet);
  if (next < 0 || next === pi) {
    reveal(G, -1, tools);
    return;
  }
  G.phase = 'bet';
  G.turn = next;
}

/* ---------- side show and show ---------- */

function sideTarget(G, pi) {
  const left = seatsIn(G);
  if (left.length < 3 || !left.every(seat => G.seen[seat])) return -1;
  const before = seatAfter(G, pi, inHand, -1);
  return G.chips[before] > 0 ? before : -1;
}

function askSideShow(G, pi, tools) {
  const target = sideTarget(G, pi);
  const { least } = betsFor(G.stake, true);
  if (target < 0 || G.chips[pi] <= least) return false;
  pay(G, pi, least);
  tools.step({ sound: 'chip' });
  G.phase = 'side';
  G.side = { from: pi, to: target };
  G.turn = target;
  G.msg = `${nameOf(G, pi)} asks ${nameOf(G, target)} for a side show.`;
  tools.step({ big: 'SIDE SHOW!', mood: 'good', text: `${nameOf(G, pi)} challenges ${nameOf(G, target)}`, color: colourOf(G, pi), ids: [pi, target].map(seat => G.players[seat].id) });
  return true;
}

function answerSideShow(G, pi, yes, tools) {
  if (G.phase !== 'side' || G.side.to !== pi) return false;
  const { from, to } = G.side;
  if (yes) tools.known(G.hands[from][0]);
  G.side = null;
  G.phase = 'bet';
  if (yes) compare(G, from, to);
  else {
    G.msg = `${nameOf(G, to)} refused the side show.`;
    moment(G, to, 'No way!', 'bad');
  }
  moveOn(G, from, tools);
  return true;
}

function compare(G, from, to) {
  const loser = compareScores(scoreHand(G.hands[from]), scoreHand(G.hands[to])) > 0 ? to : from;
  G.peek = { seats: [from, to], hands: { [from]: G.hands[from], [to]: G.hands[to] } };
  G.packed[loser] = true;
  G.msg = `${nameOf(G, loser)} lost the side show and packed.`;
  moment(G, loser, 'Packed!', 'bad');
}

function showCost(G, pi) {
  const left = seatsIn(G);
  if (left.length !== 2) return 0;
  const other = left.find(seat => seat !== pi);
  if (!G.seen[pi]) return G.stake;
  return G.seen[other] || !G.chips[other] ? G.stake * 2 : 0;
}

function callShow(G, pi, tools) {
  const cost = showCost(G, pi);
  if (!cost) return false;
  pay(G, pi, cost);
  tools.step({ sound: 'chip' });
  tools.step({ big: 'SHOW!', mood: 'good', text: `${nameOf(G, pi)} wants to see the cards`, color: colourOf(G, pi), ids: [G.players[pi].id] });
  reveal(G, pi, tools);
  return true;
}

/* ---------- the end of a hand ---------- */

function winUnseen(G, pi, tools) {
  G.won = G.players.map((_, seat) => (seat === pi ? potOf(G) : 0));
  G.chips[pi] += potOf(G);
  G.msg = `Everyone else packed. ${nameOf(G, pi)} takes ${chips(potOf(G))}.`;
  endHand(G, pi, tools);
}

/* On a tie, whoever paid for the show loses. */
function scoreFor(hand, paidForIt) {
  if (!hand.length) return [0];
  const padded = [...scoreHand(hand), 0, 0, 0].slice(0, 4);
  return [...padded, paidForIt ? 0 : 1];
}

function reveal(G, payer, tools) {
  const left = seatsIn(G);
  left.forEach(pi => tools.known(G.hands[pi][0]));
  const n = G.players.length;
  const packed = G.players.map((_, pi) => !inHand(G, pi));
  const scores = G.hands.map((hand, pi) => (packed[pi] ? [0] : scoreFor(hand, pi === payer)));
  const order = Array.from({ length: n }, (_, k) => (G.dealer + 1 + k) % n);
  G.shown = left;
  G.won = payOut(G.paid, packed, scores, order);
  G.won.forEach((amount, pi) => { G.chips[pi] += amount; });
  const best = left.reduce((top, pi) => (compareScores(scores[pi], scores[top]) > 0 ? pi : top));
  G.msg = `${nameOf(G, best)} wins with ${wordy(handName(scoreHand(G.hands[best])))}.`;
  tellHand(G, best, scoreHand(G.hands[best]), tools);
  endHand(G, best, tools);
}

/* Three of a kind and runs are rare. */
function tellHand(G, pi, score, tools) {
  if (![TRIO, PURE_RUN, RUN].includes(score[0])) return;
  tools.step({ big: `${handName(score).toUpperCase()}!`, mood: 'good', text: `${nameOf(G, pi)} takes the pot`, color: colourOf(G, pi), ids: [G.players[pi].id] });
}

function wordy(text) {
  const article = /^(Pair|Run|Pure|Colour)/.test(text) ? 'a ' : '';
  return article + text[0].toLowerCase() + text.slice(1);
}

function endHand(G, winner, tools) {
  G.phase = 'reveal';
  tools.step({ sound: 'good' });
  moment(G, winner, `+${chips(G.won[winner])}`, 'good');
  G.out = G.chips.map(amount => amount === 0);
  G.last = isLastHand(G);
}

function nextHand(G, tools) {
  if (G.phase !== 'reveal') return false;
  if (G.last) {
    tellWinner(G, tools);
    return true;
  }
  G.dealer = seatAfter(G, G.dealer, (_, pi) => !G.out[pi]);
  startHand(G, tools);
  return true;
}

/* ---------- CPU players ---------- */

const below = n => Math.floor(Math.random() * n);

function think(G, pi) {
  const rivals = Math.max(1, seatsIn(G).length - 1);
  const odds = strength(G.hands[pi], rivals);
  if (G.phase === 'side') return { a: 'answer', yes: odds > 0.3 && below(100) < 75 };
  if (G.seen[pi]) return thinkSeen(G, pi, odds, rivals);
  const turns = G.paid[pi] / bootOf(G);
  if (turns >= 2 + below(3) || G.stake > bootOf(G) * 4) return { a: 'look' };
  return { a: below(100) < 18 ? 'raise' : 'bet' };
}

function thinkSeen(G, pi, odds, rivals) {
  const { least } = betsFor(G.stake, true);
  const guess = G.level === 1 ? (odds + Math.random()) / 2 : odds;
  const risk = least / (least + potOf(G)) + Math.min(0.25, G.paid[pi] / (startChips(G) * 2));
  const bluff = below(100) < [0, 4, 6, 10][G.level];
  if (guess < risk && !bluff) return { a: 'pack' };
  if (rivals === 1 && showCost(G, pi) && G.paid[pi] > bootOf(G) * 6 && (guess < 0.8 || below(100) < 35)) return { a: 'show' };
  if (sideTarget(G, pi) >= 0 && guess > 0.3 && below(100) < 25 && G.chips[pi] > least) return { a: 'side' };
  return { a: (guess > 0.72 || bluff) && below(100) < 55 ? 'raise' : 'bet' };
}

/* ---------- what a player sees ---------- */

const tableOf = G => [{ title: `Pot ${chips(potOf(G))}`, cards: [] }];

function actionsFor(G, pi) {
  const { least, most } = betsFor(G.stake, G.seen[pi]);
  const own = G.chips[pi];
  const cost = showCost(G, pi);
  const buttons = [{ label: 'Pack', alt: true, act: { a: 'pack' } }];
  if (!G.seen[pi]) buttons.push({ label: 'See cards', alt: true, act: { a: 'look' } });
  buttons.push({ label: own <= least ? `All in ${chips(own)}` : `Bet ${chips(least)}`, act: { a: 'bet' } });
  if (own > least) buttons.push({ label: own <= most ? `All in ${chips(own)}` : `Raise ${chips(most)}`, act: { a: 'raise' } });
  if (cost) buttons.push({ label: `Show ${chips(Math.min(cost, own))}`, act: { a: 'show' } });
  if (sideTarget(G, pi) >= 0 && own > least) buttons.push({ label: `Side show ${chips(least)}`, act: { a: 'side' } });
  return buttons;
}

function handFor(G, pi) {
  const open = G.seen[pi] || G.shown.includes(pi);
  return G.hands[pi].map((id, k) => (open ? { ...stdFace(id), name: cardName(id) } : { id: `back${G.round}-${k}`, back: true, name: 'Face down' }));
}

function peekText(G, pi) {
  if (!G.peek || !G.peek.seats.includes(pi)) return '';
  const other = G.peek.seats.find(seat => seat !== pi);
  return `${nameOf(G, other)} had ${wordy(handName(scoreHand(G.peek.hands[other])))}.`;
}

function promptFor(G, pi, turn) {
  if (G.phase === 'reveal') return '';
  if (G.out[pi]) return 'You are out of chips';
  const own = G.seen[pi] ? handName(scoreHand(G.hands[pi])) : 'Playing blind';
  if (turn) return `Your turn \u00b7 ${own}`;
  return peekText(G, pi) || (G.packed[pi] ? 'You packed' : own);
}

function sideAsk(G) {
  return {
    title: `${nameOf(G, G.side.from)} asks for a side show`,
    text: 'Compare in secret. The weaker hand packs.',
    buttons: [{ label: 'Compare', act: { a: 'answer', yes: true } }, { label: 'Refuse', act: { a: 'answer', yes: false } }]
  };
}

function buttonsFor(G, seat, turn) {
  if (G.phase === 'reveal' && !G.over) return [{ label: G.last ? 'See the result' : 'Next hand', act: { a: 'next' } }];
  return turn && G.phase === 'bet' ? actionsFor(G, seat) : [];
}

/* ---------- the engine ---------- */

export const engine = {
  options: [
    { key: 'chips', label: 'Chips each', sub: 'Play money, not real', value: 1000, choices: [['500', 500], ['1,000', 1000], ['5,000', 5000], ['10,000', 10000]] },
    { key: 'boot', label: 'Boot', sub: 'What everyone puts in first', value: 10, choices: [['10', 10], ['20', 20], ['50', 50], ['100', 100]] },
    { key: 'hands', label: 'Hands', sub: 'Most chips at the end wins', value: 10, choices: [['5', 5], ['10', 10], ['20', 20], ['To the end', 0]] }
  ],
  turnOf: G => (G.over ? -1 : Math.max(0, G.turn)),

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, out: players.map(() => false), round: 0, dealer: tools.below(players.length), betCount: 0 };
    G.chips = players.map(() => startChips(G));
    startHand(G, tools);
    return G;
  },

  act(G, seat, { a, yes }, tools) {
    if (G.over) return false;
    if (a === 'next') return nextHand(G, tools);
    if (a === 'answer') return answerSideShow(G, seat, !!yes, tools);
    if (G.phase !== 'bet' || G.turn !== seat) return false;
    if (a === 'look') return look(G, seat, tools);
    if (a === 'bet' || a === 'raise') return bet(G, seat, a === 'raise', tools);
    if (a === 'pack') return pack(G, seat, tools);
    if (a === 'side') return askSideShow(G, seat, tools);
    return a === 'show' && callShow(G, seat, tools);
  },

  next(G) {
    if (G.over) return null;
    if (G.phase === 'reveal') return { kind: 'hand', wait: REVEAL_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 700, vary: 500 } : null;
  },

  advance: (G, due, tools) => nextHand(G, tools),

  think,

  view(G, seat) {
    const visible = owner => G.shown.includes(owner) || (owner === seat && G.seen[owner]);
    const peek = G.peek && G.peek.seats.includes(seat) ? G.peek : null;
    return { ...G, hands: G.hands.map((hand, owner) => (visible(owner) ? hand : blank(hand))), peek };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return watching(G, tableOf(G));
    const turn = !G.over && !busy && G.phase !== 'reveal' && G.turn === seat && !G.players[seat].cpu;
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: `${chips(G.chips[seat])} chips` },
      turn,
      status: G.msg,
      prompt: promptFor(G, seat, turn),
      ask: turn && G.phase === 'side' ? sideAsk(G) : undefined,
      board: { kind: 'cards', table: tableOf(G), hand: { pick: 'none', cards: handFor(G, seat) } },
      buttons: buttonsFor(G, seat, turn)
    };
  }
};
