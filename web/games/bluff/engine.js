import { blank, cardName, fullDeck, rankOf, sortByRank, stdFace, watching } from '../shared/deck.js';
import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { PLAY_ON_CHOICE, arrives, finalOrder, donePrompt, isDone, placeOf, placeStep } from '../shared/playon.js';

/* Bluff without a screen. */

const THINK_MS = 1100;
const MOST_CARDS = 4;
const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];
const RANK_WORDS = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const LIE_CHANCE = [0, 45, 60, 70];
const DOUBT = [0, 0.7, 1, 1.15];

/* ---------- words ---------- */

export function rankWord(rank, count) {
  const word = RANK_WORDS[rank] || String(rank);
  return count === 1 ? word : word + 's';
}

export const claimText = (count, rank) => `${COUNT_WORDS[count] || count} ${rankWord(rank, count)}`;
const cardsText = count => `${count} ${count === 1 ? 'card' : 'cards'}`;
const nameOf = (G, pi) => G.players[pi].name;

/* ---------- rules ---------- */

const secondsToCall = G => (G.rules && G.rules.window) || 8;

function nextWithCards(G, from) {
  const n = G.players.length;
  for (let k = 1; k <= n; k++) {
    const pi = (from + k) % n;
    if (G.hands[pi].length) return pi;
  }
  return from;
}

function playCards(G, pi, { cards, rank }, tools) {
  if (G.turn !== pi || G.timer || !Array.isArray(cards)) return false;
  const hand = G.hands[pi];
  const chosen = [...new Set(cards)];
  const claim = G.claim || rank;
  if (chosen.length < 1 || chosen.length > MOST_CARDS || chosen.some(id => !hand.includes(id))) return false;
  if (!Number.isInteger(claim) || claim < 1 || claim > 13) return false;
  G.hands[pi] = hand.filter(id => !chosen.includes(id));
  G.pile.push(...chosen);
  G.claim = claim;
  G.last = { pi, ids: chosen, n: chosen.length };
  G.passes = 0;
  G.reveal = null;
  tools.step({ sound: 'card' });
  G.msg = `${nameOf(G, pi)} says ${claimText(chosen.length, claim)}.${G.hands[pi].length ? '' : ' That was their last card!'} Bluff?`;
  G.timer = tools.timer(secondsToCall(G));
  G.hunt = null;
  return true;
}

function clearPile(G) {
  G.pile = [];
  G.claim = 0;
  G.last = null;
  G.passes = 0;
}

function pass(G, pi) {
  if (G.turn !== pi || G.timer || !G.claim) return false;
  G.passes += 1;
  const others = G.players.filter((_, seat) => seat !== G.last.pi && G.hands[seat].length).length;
  if (G.passes < others && G.hands[nextWithCards(G, pi)].length) {
    G.turn = nextWithCards(G, pi);
    G.msg = `${nameOf(G, pi)} passes. ${nameOf(G, G.turn)}, play ${rankWord(G.claim, 2)} or pass.`;
    return true;
  }
  G.turn = G.hands[G.last.pi].length ? G.last.pi : nextWithCards(G, G.last.pi);
  G.msg = `Everyone passed. The pile of ${G.pile.length} is cleared away. ${nameOf(G, G.turn)} starts a new pile.`;
  clearPile(G);
  return true;
}

function nobodyCalled(G, tools) {
  const { pi } = G.last;
  G.timer = null;
  G.hunt = null;
  if (!G.hands[pi].length) {
    G.msg = `Nobody called bluff. ${nameOf(G, pi)} is out of cards and wins!`;
    if (outOfCards(G, pi, tools)) return;
  }
  G.turn = nextWithCards(G, pi);
  G.msg = `${G.hands[pi].length ? '' : `${nameOf(G, pi)} is out of cards: ${placeOf(G, pi)}! `}${nameOf(G, G.turn)}, play ${rankWord(G.claim, 2)} or pass.`;
}

function callBluff(G, caller, tools) {
  if (!G.timer || !G.last || caller === G.last.pi || isDone(G, caller)) return false;
  tools.known(G.last.ids[0]);
  const { pi, ids } = G.last;
  const liar = ids.some(id => rankOf(id) !== G.claim);
  const loser = liar ? pi : caller;
  const winner = liar ? caller : pi;
  const picked = cardsText(G.pile.length);
  G.timer = null;
  G.hunt = null;
  G.reveal = { ids, liar };
  G.hands[loser].push(...G.pile);
  sortByRank(G.hands[loser]);
  clearPile(G);
  tellResult(G, { caller, pi, liar, picked }, tools);
  if (!G.hands[pi].length && outOfCards(G, pi, tools)) return true;
  G.turn = G.hands[winner].length ? winner : nextWithCards(G, winner);
  G.msg += ` ${nameOf(G, G.turn)} starts a new pile.`;
  return true;
}

function tellResult(G, { caller, pi, liar, picked }, tools) {
  const ids = [G.players[caller].id, G.players[pi].id];
  const callerName = nameOf(G, caller);
  const name = nameOf(G, pi);
  if (liar) {
    moment(G, pi, 'Caught!');
    tools.step({ big: 'CAUGHT!', mood: 'bad', text: `${callerName} caught ${name} bluffing. ${name} picks up ${picked}`, color: colourOf(G, caller), ids });
    G.msg = `${callerName} called bluff and was right! ${name} picks up ${picked}.`;
  } else {
    moment(G, pi, 'True!');
    tools.step({ big: 'HONEST!', mood: 'good', text: `${name} told the truth. ${callerName} picks up ${picked}`, color: colourOf(G, pi), ids });
    G.msg = `${callerName} called bluff, but ${name} was honest. ${callerName} picks up ${picked}.`;
  }
}

/* True when that was the end of the game. */
function outOfCards(G, pi, tools) {
  if (!arrives(G, pi)) {
    win(G, G.ranks[0], tools);
    return true;
  }
  tools.step(placeStep(G, pi, `${nameOf(G, pi)} got rid of every card`, colourOf(G, pi)));
  return false;
}

function win(G, pi, tools) {
  const { id, name } = G.players[pi];
  if (G.ranks.length > 1) G.msg = winsText(name);
  tools.step({ big: 'WINNER!', text: `${name} got rid of every card`, color: colourOf(G, pi), ids: [id], win: true });
  const order = finalOrder(G, (a, b) => G.hands[a].length - G.hands[b].length);
  finish(G, order, winsText(name), seat => (G.hands[seat].length ? `${G.hands[seat].length} cards left` : 'Out of cards'));
}

/* ---------- CPU players ---------- */

const below = n => Math.floor(Math.random() * n);

function byRank(hand) {
  const groups = {};
  hand.forEach(id => { (groups[rankOf(id)] = groups[rankOf(id)] || []).push(id); });
  return groups;
}

function startPile(G, hand, groups) {
  const [rank] = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length);
  const cards = groups[rank].slice(0, MOST_CARDS);
  const extra = hand.filter(id => rankOf(id) !== +rank);
  if (G.level > 1 && extra.length && cards.length < MOST_CARDS && below(3) === 0) cards.push(extra[below(extra.length)]);
  return { a: 'play', cards, rank: +rank };
}

function think(G, pi) {
  const hand = G.hands[pi];
  const groups = byRank(hand);
  if (!G.claim) return startPile(G, hand, groups);
  const honest = groups[G.claim] || [];
  if (honest.length) return { a: 'play', cards: honest.slice(0, MOST_CARDS), rank: G.claim };
  const odds = LIE_CHANCE[G.level] + (hand.length <= 3 ? 20 : 0);
  if (below(100) >= odds) return { a: 'pass' };
  const [fake] = hand.slice().sort((a, b) => groups[rankOf(a)].length - groups[rankOf(b)].length);
  return { a: 'play', cards: [fake], rank: G.claim };
}

function suspicion(G, pi) {
  const held = G.hands[pi].filter(id => rankOf(id) === G.claim).length;
  const left = G.hands[G.last.pi].length;
  if (held + G.last.n > 4) return 100;
  let chance = 6 + G.last.n * 8 + held * 12;
  if (!left) chance += 35;
  else if (left <= 2) chance += 15;
  if (G.pile.length > 8) chance -= 8;
  return chance * DOUBT[G.level];
}

/* Which CPU player calls first, if any, and how long before the match burns out. */
function plan(G, tools) {
  const time = secondsToCall(G) * 1000;
  const hunters = G.players.flatMap((player, seat) => {
    if (!player.cpu || seat === G.last.pi || isDone(G, seat)) return [];
    if (tools.below(100) >= suspicion(G, seat)) return [];
    return [{ seat, left: time - 900 - tools.below(Math.min(time, 6000) - 1500) }];
  });
  G.hunt = hunters.sort((a, b) => b.left - a.left)[0] || false;
}

/* ---------- what a player sees ---------- */

function tableOf(G) {
  if (G.reveal && !G.pile.length) return [{ title: G.reveal.liar ? 'Turned over: a bluff!' : 'Turned over: all true', cards: G.reveal.ids.map(stdFace) }];
  return [{ title: `${cardsText(G.pile.length)} in the pile${G.claim ? ` · ${rankWord(G.claim, 2)}` : ''}`, cards: [] }];
}

function controlsFor(G) {
  if (!G.claim) {
    return {
      prompt: 'Pick 1 to 4 cards, then say what they are',
      multi: RANKS.map((label, k) => ({ label, act: { a: 'play', rank: k + 1 } })),
      buttons: []
    };
  }
  return {
    prompt: `Play 1 to 4 ${rankWord(G.claim, 2)} (or pretend to), or pass`,
    multi: [{ label: `Play as ${rankWord(G.claim, 2)}`, act: { a: 'play', rank: G.claim } }],
    buttons: [{ label: 'Pass', alt: true, act: { a: 'pass' } }]
  };
}

function bluffAsk(G, seat) {
  if (!G.timer || !G.last || G.last.pi === seat || G.players[seat].cpu || isDone(G, seat)) return undefined;
  return {
    title: `${nameOf(G, G.last.pi)} says ${claimText(G.last.n, G.claim)}`,
    text: 'Think they are lying?',
    quiet: true,
    buttons: [{ label: 'Bluff!', warn: true, act: { a: 'bluff' } }]
  };
}

/* ---------- the engine ---------- */

export const engine = {
  options: [{ key: 'window', label: 'Time to call bluff', sub: 'Seconds after each play', choices: [['4 s', 4], ['8 s', 8], ['12 s', 12], ['20 s', 20]], value: 8 }, PLAY_ON_CHOICE],
  turnOf: G => (G.over ? -1 : G.turn),
  anytime: ({ a }) => a === 'bluff',

  setup({ players, level = 2, rules = {} }, tools) {
    const deck = tools.shuffle(fullDeck());
    const hands = players.map((_, seat) => deck.filter((id, k) => k % players.length === seat));
    hands.forEach(sortByRank);
    tools.step({ sound: 'card' });
    return { players, level, rules, turn: 0, over: false, ranks: [], hands, pile: [], claim: 0, last: null, passes: 0, timer: null, hunt: null, reveal: null, msg: `${players[0].name} starts. Play some cards and say what they are.` };
  },

  act(G, seat, action, tools) {
    if (G.over) return false;
    if (action.a === 'play') return playCards(G, seat, action, tools);
    if (action.a === 'pass') return pass(G, seat);
    return action.a === 'bluff' && callBluff(G, seat, tools);
  },

  next(G) {
    if (G.over) return null;
    if (!G.timer) return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null;
    if (G.hunt === null && G.players.some(player => player.cpu)) return { kind: 'plan', wait: 0 };
    if (G.hunt) return { kind: 'hunt', at: G.timer.until - G.hunt.left };
    return { kind: 'time', at: G.timer.until };
  },

  advance(G, { kind }, tools) {
    if (kind === 'plan') plan(G, tools);
    else if (kind === 'hunt') callBluff(G, G.hunt.seat, tools);
    else nobodyCalled(G, tools);
  },

  think,

  view(G, seat) {
    const hands = G.hands.map((hand, owner) => (owner === seat ? hand : blank(hand)));
    return { ...G, hands, pile: blank(G.pile), last: G.last && { ...G.last, ids: [] }, hunt: null };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return watching(G, tableOf(G));
    const turn = !G.over && !G.timer && !busy && G.turn === seat && !G.players[seat].cpu && G.hands[seat].length > 0;
    const { prompt, multi, buttons } = turn ? controlsFor(G) : { prompt: '', multi: [], buttons: [] };
    const cards = G.hands[seat].map(id => ({ ...stdFace(id), name: cardName(id) }));
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: placeOf(G, seat) || `${G.hands[seat].length} cards` },
      turn,
      status: G.msg,
      prompt: prompt || donePrompt(G, seat),
      ask: bluffAsk(G, seat),
      board: { kind: 'cards', table: tableOf(G), hand: { pick: turn ? 'many' : 'none', max: MOST_CARDS, cards }, multi, multiCols: turn && !G.claim ? 7 : undefined },
      buttons
    };
  }
};
