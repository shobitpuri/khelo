import { SUITS, SUIT_NAME, SUIT_SYMBOL, blank, cardName, sortBySuit, stdFace, suitOf, watching } from '../shared/deck.js';
import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { bestReturn, chooseCard, chooseTrump, exchanges, fullPack, legalCards, playingOrder, power, quotaOf, returnable, trickWinner } from './rules.js';

/* Teen Do Paanch without a screen. */

const THINK_MS = 850;
const TRICK_STAYS_MS = 1700;
const TALLY_STAYS_MS = 7000;
const IN_A_ROW = 3;

const nameOf = (G, pi) => G.players[pi].name;
export const suitName = suit => SUIT_NAME[suit][0].toUpperCase() + SUIT_NAME[suit].slice(1);
export const quota = (G, pi) => quotaOf(pi, G.dealer);
export const dealsIn = G => (G.rules && G.rules.deals) || 6;
const ledSuit = G => (G.trick.length ? suitOf(G.trick[0].id) : null);

const sortHand = hand => sortBySuit(hand, power);

/* ---------- the deal ---------- */

function startDeal(G, tools) {
  G.deal += 1;
  G.won = [0, 0, 0];
  G.trick = [];
  G.played = [];
  G.trump = '';
  G.debts = [];
  G.fan = [];
  G.taken = '';
  G.pending = false;
  G.stock = tools.shuffle(fullPack());
  G.hands = [[], [], []];
  G.phase = 'trump';
  [G.turn] = playingOrder(G.dealer);
  dealOut(G, 5);
  G.msg = `${nameOf(G, G.turn)} picks trump, with 5 tricks to win.`;
  G.streak = { pi: -1, tricks: 0 };
  tools.step({ sound: 'card' });
  if (G.deal === dealsIn(G)) tools.step({ big: 'LAST DEAL!', mood: 'good', text: `${nameOf(G, G.turn)} picks trump`, color: colourOf(G, G.turn), ids: [] });
}

function dealOut(G, count) {
  for (const pi of playingOrder(G.dealer)) {
    G.hands[pi].push(...G.stock.splice(0, count));
    sortHand(G.hands[pi]);
  }
}

function setTrump(G, pi, suit, tools) {
  if (G.phase !== 'trump' || !SUITS.includes(suit)) return false;
  tools.known(G.stock[0]);
  G.trump = suit;
  tools.step({ big: `${SUIT_NAME[suit].toUpperCase()}!`, mood: 'good', text: `${nameOf(G, pi)} picked trump`, color: colourOf(G, pi), ids: [] });
  dealOut(G, 3);
  dealOut(G, 2);
  G.debts = exchanges(playingOrder(G.dealer), G.extra);
  settleNext(G, tools);
  return true;
}

/* ---------- debts from the last deal ---------- */

function settleNext(G, tools) {
  G.taken = '';
  const [debt] = G.debts;
  if (!debt) {
    G.phase = 'play';
    [G.turn] = playingOrder(G.dealer);
    G.msg = `${nameOf(G, G.turn)} leads.`;
    return;
  }
  G.phase = 'take';
  G.turn = debt.to;
  G.fan = tools.shuffle([...G.hands[debt.from]]);
  G.msg = `${nameOf(G, debt.to)} takes a card from ${nameOf(G, debt.from)}, who fell short.`;
}

function takeCard(G, pi, k, tools) {
  if (G.phase !== 'take' || !Number.isInteger(k) || k < 0 || k >= G.fan.length) return false;
  const { from } = G.debts[0];
  G.taken = tools.known(G.fan[k]);
  G.fan = [];
  G.hands[from] = G.hands[from].filter(id => id !== G.taken);
  sortHand(G.hands[from]);
  G.hands[pi].push(G.taken);
  sortHand(G.hands[pi]);
  G.phase = 'give';
  G.msg = `${nameOf(G, pi)} took a card from ${nameOf(G, from)}. One goes back.`;
  moment(G, from, 'Lost a card!', 'bad');
  tools.step({ sound: 'card' });
  return true;
}

function giveCard(G, pi, id, tools) {
  if (G.phase !== 'give' || !returnable(G.hands[pi], G.taken).includes(id)) return false;
  const { from } = G.debts.shift();
  G.hands[pi] = G.hands[pi].filter(card => card !== id);
  G.hands[from].push(id);
  sortHand(G.hands[pi]);
  sortHand(G.hands[from]);
  tools.step({ sound: 'card' });
  settleNext(G, tools);
  return true;
}

/* ---------- tricks ---------- */

function playCard(G, pi, id, tools) {
  if (G.phase !== 'play' || G.pending || !legalCards(G.hands[pi], ledSuit(G)).includes(id)) return false;
  G.hands[pi] = G.hands[pi].filter(card => card !== id);
  sortHand(G.hands[pi]);
  G.trick.push({ pi, id });
  tools.step({ sound: 'card' });
  if (G.trick.length === 3) {
    endTrick(G, tools);
    return true;
  }
  G.turn = (pi + 1) % 3;
  G.msg = `${nameOf(G, pi)} played ${cardName(id)}. ${nameOf(G, G.turn)}'s turn.`;
  return true;
}

/* No longer able to win what they need. */
const outOfReach = (G, pi, left) => quota(G, pi) - G.won[pi] > left;

function endTrick(G, tools) {
  const { pi, id } = trickWinner(G.trick, G.trump);
  const left = G.hands[pi].length;
  const hopeful = [0, 1, 2].filter(seat => !outOfReach(G, seat, left + 1));
  const trumped = suitOf(id) === G.trump && ledSuit(G) !== G.trump;
  const streak = G.streak && G.streak.pi === pi ? G.streak.tricks + 1 : 1;
  G.won[pi] += 1;
  G.streak = { pi, tricks: streak };
  G.pending = true;
  G.msg = `${nameOf(G, pi)} wins the trick${trumped ? ' with a trump' : ''}.`;
  tools.step({ sound: 'small' });
  cheer(G, pi, { trumped, streak, lost: hopeful.find(seat => outOfReach(G, seat, left)) }, tools);
}

/* The one thing about this trick that is worth looking up for. */
function cheer(G, pi, { trumped, streak, lost }, tools) {
  const shout = { mood: 'good', color: colourOf(G, pi), ids: [G.players[pi].id] };
  if (G.won[pi] === quota(G, pi)) {
    moment(G, pi, 'Made it!', 'good');
    tools.step({ big: 'MADE IT!', text: `${nameOf(G, pi)} has the ${G.won[pi]} tricks needed`, ...shout });
  } else if (streak === IN_A_ROW) {
    moment(G, pi, 'On a roll!', 'good');
    tools.step({ big: `${IN_A_ROW} IN A ROW!`, text: `${nameOf(G, pi)} is on a roll`, ...shout });
  } else if (trumped) {
    moment(G, pi, 'Trumped!', 'good');
  } else if (lost !== undefined) {
    moment(G, lost, 'Out of reach!', 'bad');
  }
}

function clearTrick(G, tools) {
  const { pi } = trickWinner(G.trick, G.trump);
  G.played.push(...G.trick.map(card => card.id));
  G.trick = [];
  G.pending = false;
  G.turn = pi;
  if (G.hands.some(hand => hand.length)) G.msg = `${nameOf(G, pi)} leads.`;
  else endDeal(G, tools);
}

/* ---------- the end of a deal ---------- */

function endDeal(G, tools) {
  G.extra = G.won.map((tricks, pi) => tricks - quota(G, pi));
  G.points = G.points.map((points, pi) => points + G.won[pi]);
  if (G.deal >= dealsIn(G)) {
    endGame(G, tools);
    return;
  }
  G.phase = 'tally';
  G.msg = G.extra.every(extra => !extra) ? 'Everyone made exactly what they needed. No debts.' : 'The deal is done. Debts are paid next deal.';
  tellDeal(G, tools);
}

function tellDeal(G, tools) {
  const short = [0, 1, 2].filter(pi => G.extra[pi] < 0);
  if (!short.length) {
    tools.step({ big: 'ALL SQUARE!', mood: 'good', text: 'Everyone made exactly what they needed', color: colourOf(G, G.dealer), ids: [] });
    return;
  }
  const owes = short.map(pi => `${nameOf(G, pi)} by ${-G.extra[pi]}`).join(' and ');
  tools.step({ big: 'FELL SHORT!', mood: 'bad', text: owes, color: colourOf(G, short[0]), ids: short.map(pi => G.players[pi].id) });
}

function nextDeal(G, tools) {
  if (G.phase !== 'tally') return false;
  G.dealer = (G.dealer + 1) % 3;
  startDeal(G, tools);
  return true;
}

function endGame(G, tools) {
  const most = Math.max(...G.points);
  const order = [0, 1, 2].sort((a, b) => G.points[b] - G.points[a]);
  const [first] = order;
  const tie = G.points.filter(points => points === most).length > 1;
  G.msg = tie ? `It's a tie on ${most} points.` : `${nameOf(G, first)} took the most tricks: ${most}.`;
  if (tie) tools.step({ big: 'IT\u2019S A TIE!', mood: 'good', text: `${most} points each`, color: colourOf(G, first), ids: [] });
  else tools.step({ big: 'WINNER!', text: `${nameOf(G, first)} wins with ${most} points`, color: colourOf(G, first), ids: [G.players[first].id], win: true });
  finish(G, order, tie ? 'It\u2019s a tie!' : winsText(nameOf(G, first)), pi => `${G.points[pi]} points`);
}

/* ---------- CPU players ---------- */

function think(G, pi) {
  const hand = G.hands[pi];
  if (G.phase === 'trump') return { a: 'trump', suit: chooseTrump(hand) };
  if (G.phase === 'take') return { a: 'take', k: Math.floor(Math.random() * G.fan.length) };
  if (G.phase === 'give') return { a: 'give', id: bestReturn(hand, G.taken, G.trump) };
  return { a: 'play', id: chooseCard({ legal: legalCards(hand, ledSuit(G)), trick: G.trick, trump: G.trump, played: G.played, level: G.level }) };
}

/* ---------- what a player sees ---------- */

const tableOf = G => [{ title: G.trump ? `${suitName(G.trump)} are trump` : 'No trump yet', cards: G.trick.map(card => stdFace(card.id)) }];

function promptFor(G) {
  const suit = ledSuit(G);
  if (G.phase === 'trump') return 'Pick the trump suit';
  if (G.phase === 'take') return `Take a card from ${nameOf(G, G.debts[0].from)}`;
  if (G.phase === 'give') return `You took ${cardName(G.taken)}. Give one back`;
  return suit ? `${suitName(suit)} led` : 'Your lead: play any card';
}

function usableCards(G, pi) {
  if (G.phase === 'give') return returnable(G.hands[pi], G.taken);
  return G.phase === 'play' ? legalCards(G.hands[pi], ledSuit(G)) : [];
}

function handFor(G, pi, turn) {
  if (turn && G.phase === 'take') {
    const cards = G.fan.map((_, k) => ({ id: `back${k}`, back: true, name: `Card ${k + 1}`, moves: [{ label: 'Take', act: { a: 'take', k } }] }));
    return { pick: 'one', quick: true, cards };
  }
  const usable = turn ? usableCards(G, pi) : [];
  const label = G.phase === 'give' ? 'Give' : 'Play';
  const cards = G.hands[pi].map(id => {
    const name = cardName(id);
    const fits = usable.includes(id);
    return { ...stdFace(id), name, off: G.phase !== 'trump' && !fits, moves: fits ? [{ label: `${label} ${name}`, act: { a: G.phase, id } }] : [] };
  });
  return { pick: 'one', quick: true, cards };
}

function buttonsFor(G, turn) {
  if (G.phase === 'tally') return [{ label: 'Next deal', act: { a: 'next' } }];
  if (G.phase !== 'trump' || !turn) return [];
  return SUITS.map(suit => ({ label: `${SUIT_SYMBOL[suit]} ${suitName(suit)}`, act: { a: 'trump', suit } }));
}

/* ---------- the engine ---------- */

export const engine = {
  options: [{ key: 'deals', label: 'Deals', sub: 'Everyone deals equally often', value: 6, choices: [['3', 3], ['6', 6], ['9', 9]] }],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, points: [0, 0, 0], deal: 0, dealer: tools.below(3), extra: [0, 0, 0] };
    startDeal(G, tools);
    return G;
  },

  act(G, seat, action, tools) {
    if (G.over) return false;
    if (action.a === 'next') return nextDeal(G, tools);
    if (G.turn !== seat) return false;
    if (action.a === 'trump') return setTrump(G, seat, action.suit, tools);
    if (action.a === 'take') return takeCard(G, seat, action.k, tools);
    if (action.a === 'give') return giveCard(G, seat, action.id, tools);
    return action.a === 'play' && playCard(G, seat, action.id, tools);
  },

  next(G) {
    if (G.over) return null;
    if (G.pending) return { kind: 'trick', wait: TRICK_STAYS_MS };
    if (G.phase === 'tally') return { kind: 'deal', wait: TALLY_STAYS_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null;
  },

  advance(G, { kind }, tools) {
    if (kind === 'trick') clearTrick(G, tools);
    else nextDeal(G, tools);
  },

  think,

  view(G, seat) {
    const taken = G.taken && G.debts[0].to === seat ? G.taken : '';
    const hands = G.hands.map((hand, owner) => (owner === seat ? hand : blank(hand)));
    return { ...G, stock: blank(G.stock), fan: blank(G.fan), taken, hands };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return watching(G, tableOf(G));
    const turn = !G.over && !G.pending && !busy && G.phase !== 'tally' && G.turn === seat && !G.players[seat].cpu;
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: `${G.won[seat]} of ${quota(G, seat)} tricks` },
      turn,
      status: G.msg,
      prompt: turn ? promptFor(G) : '',
      board: { kind: 'cards', table: tableOf(G), hand: handFor(G, seat, turn) },
      buttons: buttonsFor(G, turn)
    };
  }
};
