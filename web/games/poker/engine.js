import { blank, cardName, stdFace, watching } from '../shared/deck.js';
import { moment } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { chips, payOut } from '../shared/pots.js';
import { handsIn, isLastHand, seatAfter, tellWinner } from '../shared/stakes.js';
import { bestFive, equity, fullPack, handName } from './rules.js';

/* Poker without a screen. */

export const LEVEL_UP = 6;
const REVEAL_MS = 10000;
const RUNOUT_MS = 1500;
const PILE = 16;
const STRAIGHT = 5;
const STREETS = { 3: 'Flop', 4: 'Turn', 5: 'River' };

const nameOf = (G, pi) => G.players[pi].name;
const inHand = (G, pi) => !G.out[pi] && !G.folded[pi];
const canAct = (G, pi) => inHand(G, pi) && G.chips[pi] > 0;
const seatsIn = G => G.players.map((_, pi) => pi).filter(pi => inHand(G, pi));
const owed = (G, pi) => G.current - G.bets[pi];
const mustAct = (G, pi) => canAct(G, pi) && (!G.acted[pi] || owed(G, pi) > 0);
export const potOf = G => G.paid.reduce((sum, amount) => sum + amount, 0);
export { handsIn };

export function smallBlind(G) {
  const first = (G.rules && G.rules.blind) || 5;
  return first * 2 ** Math.floor((G.round - 1) / LEVEL_UP);
}

/* ---------- a hand ---------- */

function startHand(G, tools) {
  const none = value => G.players.map(() => value);
  G.round += 1;
  G.deck = tools.shuffle(fullPack());
  G.board = [];
  G.folded = none(false);
  G.paid = none(0);
  G.shown = [];
  G.best = [];
  G.won = null;
  G.pile = [];
  G.hands = G.out.map(out => (out ? [] : G.deck.splice(0, 2)));
  const seated = (_, pi) => !G.out[pi];
  const headsUp = G.out.filter(out => !out).length === 2;
  const small = headsUp ? G.dealer : seatAfter(G, G.dealer, seated);
  const big = seatAfter(G, small, seated);
  G.phase = 'bet';
  startRound(G);
  put(G, small, smallBlind(G));
  put(G, big, smallBlind(G) * 2);
  G.current = smallBlind(G) * 2;
  G.lastRaise = G.current;
  G.msg = `${nameOf(G, small)} and ${nameOf(G, big)} put in the blinds.`;
  tools.step({ sound: 'card' });
  goOn(G, big, tools);
}

function startRound(G) {
  G.bets = G.players.map(() => 0);
  G.acted = G.players.map(() => false);
  G.current = 0;
  G.lastRaise = smallBlind(G) * 2;
}

function put(G, pi, amount) {
  const given = Math.min(amount, G.chips[pi]);
  if (!given) return;
  G.chips[pi] -= given;
  G.paid[pi] += given;
  G.bets[pi] += given;
  G.betCount += 1;
  G.pile = [...G.pile, { id: `chip${G.betCount}`, amount: given }].slice(-PILE);
}

/* ---------- betting ---------- */

const mayRaise = (G, pi) => !G.acted[pi] || owed(G, pi) >= G.lastRaise;
const allInTotal = (G, pi) => G.bets[pi] + G.chips[pi];

function fold(G, pi, tools) {
  G.folded[pi] = true;
  G.msg = `${nameOf(G, pi)} folded.`;
  tools.step({ sound: 'card' });
  goOn(G, pi, tools);
  return true;
}

function call(G, pi, tools) {
  const amount = Math.min(owed(G, pi), G.chips[pi]);
  put(G, pi, amount);
  G.acted[pi] = true;
  tools.step({ sound: amount ? 'chip' : 'piece' });
  G.msg = `${nameOf(G, pi)} ${amount ? `called ${chips(amount)}` : 'checked'}.`;
  tellAllIn(G, pi, tools);
  goOn(G, pi, tools);
  return true;
}

function raiseTo(G, pi, total, tools) {
  const most = allInTotal(G, pi);
  const least = Math.min(most, G.current + G.lastRaise);
  if (!mayRaise(G, pi) || !Number.isInteger(total)) return false;
  if (total < least || total > most || total <= G.current) return false;
  const step = total - G.current;
  const verb = G.current ? 'raised to' : 'bet';
  put(G, pi, total - G.bets[pi]);
  if (step >= G.lastRaise) G.lastRaise = step;
  G.current = total;
  G.acted[pi] = true;
  tools.step({ sound: 'chip' });
  G.msg = `${nameOf(G, pi)} ${verb} ${chips(total)}.`;
  tellAllIn(G, pi, tools);
  goOn(G, pi, tools);
  return true;
}

function tellAllIn(G, pi, tools) {
  if (G.chips[pi]) return;
  moment(G, pi, 'All in!');
  tools.step({ big: 'ALL IN!', text: `${nameOf(G, pi)} has everything in the pot`, color: colourOf(G, pi), ids: [G.players[pi].id] });
}

function goOn(G, pi, tools) {
  const left = seatsIn(G);
  if (left.length === 1) {
    winUnseen(G, left[0], tools);
    return;
  }
  const next = seatAfter(G, pi, mustAct);
  const alone = left.filter(seat => canAct(G, seat)).length < 2;
  if (next < 0 || (alone && owed(G, next) <= 0)) {
    endRound(G, tools);
    return;
  }
  G.phase = 'bet';
  G.turn = next;
}

/* ---------- the board ---------- */

function endRound(G, tools) {
  if (G.board.length === 5) {
    showDown(G, tools);
    return;
  }
  const left = seatsIn(G);
  if (left.filter(pi => canAct(G, pi)).length < 2) {
    left.forEach(pi => tools.known(G.hands[pi][0]));
    G.phase = 'runout';
    G.shown = left;
    tools.step({ big: 'SHOWDOWN!', mood: 'good', text: `${left.map(pi => nameOf(G, pi)).join(' against ')}`, color: colourOf(G, left[0]), ids: left.map(pi => G.players[pi].id) });
    return;
  }
  dealStreet(G, tools);
  G.phase = 'bet';
  G.turn = seatAfter(G, G.dealer, canAct);
}

function dealStreet(G, tools) {
  tools.known(G.deck[0]);
  G.deck.shift();
  const fresh = G.deck.splice(0, G.board.length ? 1 : 3);
  G.board = [...G.board, ...fresh];
  startRound(G);
  G.msg = `${STREETS[G.board.length]}: ${fresh.map(cardName).join(', ')}.`;
  tools.step({ sound: 'card' });
  if (G.board.length === 5) tools.step({ sound: 'small' });
}

function runOut(G, tools) {
  if (G.board.length === 5) showDown(G, tools);
  else dealStreet(G, tools);
}

/* ---------- the end of a hand ---------- */

function winUnseen(G, pi, tools) {
  G.won = G.players.map((_, seat) => (seat === pi ? potOf(G) : 0));
  G.chips[pi] += potOf(G);
  G.msg = `Everyone else folded. ${nameOf(G, pi)} takes ${chips(potOf(G))}.`;
  endHand(G, pi, tools);
}

function showDown(G, tools) {
  const left = seatsIn(G);
  left.forEach(pi => tools.known(G.hands[pi][0]));
  const n = G.players.length;
  const results = G.hands.map((hand, pi) => (left.includes(pi) ? bestFive([...hand, ...G.board]) : { cards: [], score: [0] }));
  const order = Array.from({ length: n }, (_, k) => (G.dealer + 1 + k) % n);
  G.shown = left;
  G.won = payOut(G.paid, G.players.map((_, pi) => !inHand(G, pi)), results.map(result => result.score), order);
  G.won.forEach((amount, pi) => { G.chips[pi] += amount; });
  const most = left.reduce((top, pi) => (G.won[pi] > G.won[top] ? pi : top));
  const { cards, score } = results[most];
  const equal = left.filter(pi => G.won[pi] && results[pi].score.join() === score.join());
  const names = equal.map(pi => nameOf(G, pi)).join(' and ');
  G.best = cards;
  G.msg = `${names} ${equal.length > 1 ? 'split the pot' : 'wins the hand'}. ${handName(score)}.`;
  tellHand(G, most, score, tools);
  endHand(G, most, tools);
}

/* From a straight up, a hand is worth a shout. */
function tellHand(G, pi, score, tools) {
  if (score[0] < STRAIGHT) return;
  const [name] = handName(score).split(/,| to /);
  tools.step({ big: `${name.toUpperCase()}!`, mood: 'good', text: `${nameOf(G, pi)} takes the pot`, color: colourOf(G, pi), ids: [G.players[pi].id] });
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
  const rivals = seatsIn(G).length - 1;
  const chance = equity(G.hands[pi], G.board, rivals, [0, 30, 90, 160][G.level]);
  const odds = G.level === 1 ? (chance + Math.random() / rivals) / 2 : chance;
  const cost = Math.min(owed(G, pi), G.chips[pi]);
  const price = cost / (potOf(G) + cost || 1);
  const fair = 1 / (rivals + 1);
  const bluff = below(100) < [0, 3, 6, 9][G.level];
  const raises = raisesFor(G, pi);
  if (raises.length && (odds > fair * 1.55 || bluff) && below(100) < 70) {
    const brave = odds > 0.82 && below(100) < 25;
    const steady = odds > fair * 2 ? 1 : 0;
    const { total } = raises[brave ? raises.length - 1 : Math.min(raises.length - 1, steady)];
    return { a: 'raise', total };
  }
  const caution = cost > G.chips[pi] / 3 ? 0.1 : 0.02;
  return { a: !cost || odds > price + caution ? 'call' : 'fold' };
}

/* ---------- what a player sees ---------- */

const tableOf = G => [{ title: `Pot ${chips(potOf(G))}`, cards: G.board.map(stdFace) }];

function raisesFor(G, pi) {
  const most = allInTotal(G, pi);
  if (!mayRaise(G, pi) || most <= G.current) return [];
  const least = G.current + G.lastRaise;
  const step = smallBlind(G);
  const potSize = Math.round((G.current + potOf(G) + owed(G, pi)) / step) * step;
  const totals = [...new Set([least, potSize])].filter(total => total >= least && total < most);
  const word = G.current ? 'Raise to' : 'Bet';
  return [...totals.map(total => ({ total, label: `${word} ${chips(total)}` })), { total: most, label: `All in ${chips(G.chips[pi])}` }];
}

function actionsFor(G, pi) {
  const own = G.chips[pi];
  const cost = Math.min(owed(G, pi), own);
  const price = cost === own ? `All in ${chips(cost)}` : `Call ${chips(cost)}`;
  const raises = cost === own ? [] : raisesFor(G, pi);
  return [
    { label: 'Fold', alt: true, act: { a: 'fold' } },
    { label: cost ? price : 'Check', act: { a: 'call' } },
    ...raises.map(({ label, total }) => ({ label, act: { a: 'raise', total } }))
  ];
}

function ownHand(G, pi) {
  const [first, second] = G.hands[pi];
  if (G.board.length >= 3) return handName(bestFive([...G.hands[pi], ...G.board]).score);
  return first.slice(1) === second.slice(1) ? 'A pair' : '';
}

function promptFor(G, pi, turn) {
  if (G.phase === 'reveal') return '';
  if (G.out[pi]) return 'You are out of chips';
  if (G.folded[pi]) return 'You folded';
  const own = ownHand(G, pi);
  if (!turn) return own;
  return own ? `Your turn \u00b7 ${own}` : 'Your turn';
}

function buttonsFor(G, seat, turn) {
  if (G.phase === 'reveal' && !G.over) return [{ label: G.last ? 'See the result' : 'Next hand', act: { a: 'next' } }];
  return turn ? actionsFor(G, seat) : [];
}

/* ---------- the engine ---------- */

export const engine = {
  options: [
    { key: 'chips', label: 'Chips each', sub: 'Play money, not real', value: 1000, choices: [['500', 500], ['1,000', 1000], ['5,000', 5000], ['10,000', 10000]] },
    { key: 'blind', label: 'Small blind', sub: 'The big blind is double', value: 5, choices: [['5', 5], ['10', 10], ['25', 25], ['50', 50]] },
    { key: 'hands', label: 'Hands', sub: 'Most chips at the end wins', value: 10, choices: [['5', 5], ['10', 10], ['20', 20], ['To the end', 0]] }
  ],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const start = rules.chips || 1000;
    const G = { players, level, rules, turn: 0, over: false, chips: players.map(() => start), out: players.map(() => false), round: 0, dealer: tools.below(players.length), betCount: 0 };
    startHand(G, tools);
    return G;
  },

  act(G, seat, { a, total }, tools) {
    if (G.over) return false;
    if (a === 'next') return nextHand(G, tools);
    if (G.phase !== 'bet' || G.turn !== seat) return false;
    if (a === 'fold') return fold(G, seat, tools);
    if (a === 'call') return call(G, seat, tools);
    return a === 'raise' && raiseTo(G, seat, total, tools);
  },

  next(G) {
    if (G.over) return null;
    if (G.phase === 'reveal') return { kind: 'hand', wait: REVEAL_MS };
    if (G.phase === 'runout') return { kind: 'card', wait: RUNOUT_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 700, vary: 500 } : null;
  },

  advance(G, { kind }, tools) {
    if (kind === 'card') runOut(G, tools);
    else nextHand(G, tools);
  },

  think,

  view(G, seat) {
    const hands = G.hands.map((hand, owner) => (owner === seat || G.shown.includes(owner) ? hand : blank(hand)));
    return { ...G, deck: blank(G.deck), hands };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return watching(G, tableOf(G));
    const turn = !G.over && !busy && G.phase === 'bet' && G.turn === seat && !G.players[seat].cpu;
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: `${chips(G.chips[seat])} chips` },
      turn,
      status: G.msg,
      prompt: promptFor(G, seat, turn),
      board: { kind: 'cards', table: tableOf(G), hand: { pick: 'none', cards: G.hands[seat].map(id => ({ ...stdFace(id), name: cardName(id) })) } },
      buttons: buttonsFor(G, seat, turn)
    };
  }
};
