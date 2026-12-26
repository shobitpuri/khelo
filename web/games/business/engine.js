import { CLUB_FEE, COLORS, DECKS, FINE, GROUPS, JAIL, META, SALARY, SQUARES, START_CASH, fmt } from './board.js';
import { bidLimit, decide, isFair } from './cpu.js';
import { alive, canBuild, canManage, canMortgage, canSellHouse, canUnmortgage, houseCost, isForSale, listOf, netWorth, others, ownedBy, ownsGroup, rentFor, tradeProblem, unmortgageCost } from './estate.js';
import { actorOf, remoteFor } from './remote.js';

/* Business without a screen: the dice, the cards, auctions and debts. */

export const DIE_MS = 780;
const HOP_MS = 260;
const LONGEST_WALK_MS = 3900;
export const JAIL_MS = 1000;
const CARD_MS = 1300;
const THINK_MS = 900;
const BOARD = SQUARES.length;
const HOTEL = 5;
const LOG_LINES = 30;
const SEATS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: COLORS };
export const FRESH_RULES = { auctions: true, passStart: false, restSkips: true };
const BIDS = { bid100: 100, bid500: 500, bid1000: 1000 };

const me = G => G.players[G.turn];
const asCpu = name => (/cpu/i.test(name) ? name : name + ' (CPU)');
const say = (G, text) => { G.msg = text; };
const pick = (G, keys) => Object.fromEntries(keys.map(key => [key, G[key]]));

function log(G, text) {
  G.log = [text, ...G.log].slice(0, LOG_LINES);
}

/* A step that also brings some of the game up to date. */
function show(G, tools, step, keys) {
  tools.step({ ...step, set: pick(G, keys) });
}

/* ---------- turns ---------- */

function nextTurn(G) {
  G.turns += 1;
  G.doubles = 0;
  G.again = false;
  G.card = null;
  G.debt = null;
  G.pendingMove = 0;
  do {
    G.turn = (G.turn + 1) % G.players.length;
  } while (me(G).out);
  const player = me(G);
  if (player.rest) {
    player.rest = false;
    G.phase = 'end';
    say(G, `${player.name}: relaxing at the Rest house, no move this turn.`);
    return;
  }
  G.phase = player.jail ? 'jail' : 'roll';
  say(G, player.jail ? `${player.name}'s turn. You're in jail: pay ${fmt(FINE)}, use a card, or try for a double.` : `${player.name}'s turn. Roll the dice.`);
}

/* The move is over, unless there is still something to decide. */
function endMove(G) {
  if (!['buy', 'debt'].includes(G.phase)) G.phase = 'end';
}

/* ---------- moving ---------- */

function spin(G, tools) {
  const { color } = me(G);
  G.phase = 'moving';
  G.card = null;
  G.dice = [1 + tools.below(6), 1 + tools.below(6)];
  G.rolled[color] = (G.rolled[color] || 0) + 1;
  show(G, tools, { t: 'roll', values: G.dice, ms: DIE_MS }, ['phase', 'card', 'dice', 'rolled']);
  return G.dice;
}

/* Long trips hurry a little. */
const hopFor = steps => Math.round(Math.min(HOP_MS, LONGEST_WALK_MS / steps));

function step(G, tools, steps, hop, backwards) {
  const player = me(G);
  if (!steps) return;
  player.pos = (player.pos + steps * (backwards ? BOARD - 1 : 1)) % BOARD;
  show(G, tools, { t: 'walk', color: player.color, steps, hop, backwards, ms: steps * hop }, ['players']);
}

function walk(G, tools, steps, backwards = false) {
  const player = me(G);
  const toStart = BOARD - player.pos;
  const hop = hopFor(steps);
  if (backwards || steps < toStart) {
    step(G, tools, steps, hop, backwards);
    return;
  }
  step(G, tools, toStart, hop, false);
  player.cash += SALARY;
  player.passed = true;
  log(G, `${player.name} passed Start and collected ${fmt(SALARY)}.`);
  show(G, tools, { sound: 'small', toast: `${player.name} collected ${fmt(SALARY)} at Start` }, ['players', 'log']);
  step(G, tools, steps - toStart, hop, false);
}

function goToJail(G, tools, reason) {
  const player = me(G);
  player.jail = 1;
  G.again = false;
  G.doubles = 0;
  G.phase = 'end';
  say(G, `${reason} ${player.name} goes to jail.`);
  log(G, `${player.name} went to jail.`);
  show(G, tools, { big: 'JAIL!', mood: 'bad', text: `${player.name} goes to jail`, color: '#2b1d12', ids: [player.id] }, ['msg', 'log']);
  player.pos = JAIL;
  show(G, tools, { t: 'jail', color: player.color, ms: JAIL_MS }, ['players']);
}

function roll(G, tools) {
  if (G.phase !== 'roll' && !(G.phase === 'end' && G.again)) return false;
  const { name } = me(G);
  const [a, b] = spin(G, tools);
  G.again = a === b;
  if (G.again) G.doubles += 1;
  if (G.doubles >= 3) {
    goToJail(G, tools, 'Three doubles in a row!');
    return true;
  }
  say(G, `${name} rolled ${a} and ${b}.`);
  show(G, tools, {}, ['msg']);
  walk(G, tools, a + b);
  land(G, tools, a + b);
  endMove(G);
  return true;
}

/* ---------- landing ---------- */

function land(G, tools, pips) {
  const player = me(G);
  const { name, t, amount } = SQUARES[player.pos];
  if (isForSale(player.pos)) {
    landOnProperty(G, tools, pips);
  } else if (t === 'tax') {
    say(G, `${name}. Pay ${fmt(amount)} to the bank.`);
    log(G, `${player.name} paid ${name.toLowerCase()} of ${fmt(amount)}.`);
    charge(G, tools, amount, -1);
  } else if (t === 'club') {
    const total = CLUB_FEE * others(G).length;
    say(G, `Club night! ${player.name} pays ${fmt(CLUB_FEE)} to each player.`);
    log(G, `${player.name} paid ${fmt(total)} at the Club.`);
    charge(G, tools, total, 'each', CLUB_FEE);
  } else if (t === 'rest') {
    rest(G);
  } else if (t === 'chance' || t === 'treasure') {
    drawCard(G, tools, t, pips);
  } else {
    say(G, t === 'jail' ? `${player.name} is just visiting the jail.` : `${player.name} landed on Start.`);
  }
}

function landOnProperty(G, tools, pips) {
  const player = me(G);
  const i = player.pos;
  const { name, price } = SQUARES[i];
  const owner = G.owner[i];
  if (owner < 0 && G.rules.passStart && !player.passed) {
    say(G, `${name} is for sale, but you must pass Start before you can buy.`);
    return;
  }
  if (owner < 0) {
    G.phase = 'buy';
    say(G, `${name} is for sale for ${fmt(price)}.`);
    return;
  }
  const landlord = G.players[owner];
  if (owner === G.turn) {
    say(G, `${player.name} landed on their own ${name}.`);
    return;
  }
  if (G.mort[i]) {
    say(G, `${name} belongs to ${landlord.name} but is mortgaged, so no rent is due.`);
    return;
  }
  const rent = rentFor(G, i, pips);
  say(G, `${name} belongs to ${landlord.name}. Rent is ${fmt(rent)}.`);
  log(G, `${player.name} owes ${landlord.name} ${fmt(rent)} rent for ${name}.`);
  charge(G, tools, rent, owner);
}

function rest(G) {
  const player = me(G);
  if (!G.rules.restSkips) {
    say(G, `${player.name} takes a breather at the Rest house.`);
    return;
  }
  player.rest = true;
  G.again = false;
  say(G, `${player.name} checks into the Rest house and will miss the next turn.`);
}

/* ---------- Chance and Treasure ---------- */

function drawCard(G, tools, deck, pips) {
  const player = me(G);
  const index = G.decks[deck].shift();
  const card = DECKS[deck][index];
  if (card.free) player.free.push(deck + ':' + index);
  else G.decks[deck].push(index);
  G.card = { deck, text: card.text };
  say(G, `${player.name} drew a ${deck === 'chance' ? 'Chance' : 'Treasure'} card.`);
  log(G, `${player.name}: ${card.text}`);
  show(G, tools, { sound: 'card' }, ['card', 'msg', 'log', 'players']);
  tools.step({ ms: CARD_MS });
  playCard(G, tools, card, pips);
}

function playCard(G, tools, card, pips) {
  const player = me(G);
  if (card.move !== undefined) {
    walk(G, tools, (card.move - player.pos + BOARD) % BOARD);
    land(G, tools, pips);
  } else if (card.back) {
    walk(G, tools, card.back, true);
    land(G, tools, pips);
  } else if (card.jail) {
    goToJail(G, tools, 'Bad luck.');
  } else if (card.pay) {
    charge(G, tools, card.pay, -1);
  } else if (card.repairs) {
    charge(G, tools, repairs(G, card.repairs), -1);
  } else if (card.payEach) {
    charge(G, tools, card.payEach * others(G).length, 'each', card.payEach);
  } else if (card.get || card.getEach) {
    collect(G, card);
    tools.step({ sound: 'small' });
  }
}

function repairs(G, [perHouse, perHotel]) {
  return ownedBy(G, G.turn).reduce((sum, i) => sum + (G.houses[i] === HOTEL ? perHotel : G.houses[i] * perHouse), 0);
}

function collect(G, { get = 0, getEach }) {
  const player = me(G);
  player.cash += get;
  if (!getEach) return;
  others(G).forEach(other => {
    const amount = Math.min(other.cash, getEach);
    other.cash -= amount;
    player.cash += amount;
  });
}

/* ---------- paying ---------- */

/* to: a seat, -1 for the bank, or 'each' for everyone else. */
function charge(G, tools, amount, to, per = 0) {
  if (amount <= 0) return;
  G.debt = { amount, to, per };
  if (me(G).cash >= amount) {
    settle(G, tools);
    return;
  }
  G.phase = 'debt';
  say(G, `${G.msg} That's more than you have. Sell houses or mortgage cities, or give up.`);
}

function settle(G, tools) {
  const { amount, to, per } = G.debt;
  me(G).cash -= amount;
  if (to === 'each') others(G).forEach(other => { other.cash += per; });
  else if (to >= 0) G.players[to].cash += amount;
  G.debt = null;
  tools.step({ sound: 'small' });
}

function pay(G, tools) {
  if (G.phase !== 'debt' || me(G).cash < G.debt.amount) return false;
  settle(G, tools);
  say(G, `${me(G).name} paid up.`);
  G.phase = 'idle';
  if (G.pendingMove) finishMove(G, tools);
  endMove(G);
  return true;
}

/* The walk that had to wait for the jail fine. */
function finishMove(G, tools) {
  const steps = G.pendingMove;
  G.pendingMove = 0;
  walk(G, tools, steps);
  land(G, tools, steps);
}

function giveUp(G, tools) {
  if (G.phase !== 'debt') return false;
  const player = me(G);
  const { to } = G.debt;
  const owned = ownedBy(G, G.turn);
  for (const i of owned.filter(square => G.houses[square])) {
    player.cash += G.houses[i] * houseCost(i) / 2;
    G.houses[i] = 0;
  }
  handOver(G, owned, Math.max(player.cash, 0), to);
  player.free.forEach(code => backToDeck(G, code));
  Object.assign(player, { free: [], cash: 0, out: true, jail: 0, rest: false });
  G.outOrder.push(G.turn);
  G.debt = null;
  G.pendingMove = 0;
  tools.step({ big: 'BANKRUPT!', mood: 'bad', text: `${player.name} is out of the game`, color: 'var(--p-red)', ids: [player.id] });
  if (alive(G).length === 1) finishGame(G, tools);
  else nextTurn(G);
  return true;
}

function handOver(G, owned, cash, to) {
  const { name } = me(G);
  if (to >= 0) {
    G.players[to].cash += cash;
    owned.forEach(i => { G.owner[i] = to; });
    log(G, `${name} went bankrupt. ${G.players[to].name} takes their cash and cities.`);
    return;
  }
  if (to === 'each') {
    const left = others(G);
    left.forEach(other => { other.cash += Math.floor(cash / left.length); });
  }
  owned.forEach(i => {
    G.owner[i] = -1;
    G.mort[i] = false;
  });
  log(G, `${name} went bankrupt. Their cities return to the bank.`);
}

function backToDeck(G, code) {
  const [deck, index] = code.split(':');
  G.decks[deck].push(+index);
}

/* ---------- jail ---------- */

function jailRoll(G, tools) {
  if (G.phase !== 'jail') return false;
  const player = me(G);
  const [a, b] = spin(G, tools);
  if (a === b) {
    player.jail = 0;
    say(G, `A double! ${player.name} walks out of jail.`);
    log(G, `${player.name} rolled a double and left jail.`);
    show(G, tools, {}, ['msg', 'log']);
    walk(G, tools, a + b);
    land(G, tools, a + b);
  } else if (player.jail >= 3) {
    player.jail = 0;
    G.pendingMove = a + b;
    say(G, `No double on the third try. ${player.name} pays the ${fmt(FINE)} fine and moves.`);
    log(G, `${player.name} paid the ${fmt(FINE)} jail fine.`);
    charge(G, tools, FINE, -1);
    show(G, tools, {}, ['msg', 'log', 'players']);
    if (G.phase !== 'debt') finishMove(G, tools);
  } else {
    player.jail += 1;
    say(G, `No double. ${player.name} stays in jail.`);
  }
  endMove(G);
  return true;
}

function payFine(G, tools) {
  const player = me(G);
  if (G.phase !== 'jail' || player.cash < FINE) return false;
  player.cash -= FINE;
  leaveJail(G, tools, 'small', `paid ${fmt(FINE)} and is free.`, `paid ${fmt(FINE)} to leave jail.`);
  return true;
}

function useCard(G, tools) {
  const player = me(G);
  if (G.phase !== 'jail' || !player.free.length) return false;
  backToDeck(G, player.free.pop());
  leaveJail(G, tools, 'card', 'used a get-out-of-jail card.', 'used a get-out-of-jail card.');
  return true;
}

function leaveJail(G, tools, sound, now, later) {
  const player = me(G);
  player.jail = 0;
  G.phase = 'roll';
  tools.step({ sound });
  say(G, `${player.name} ${now} Roll the dice.`);
  log(G, `${player.name} ${later}`);
}

/* ---------- buying and auctions ---------- */

function buy(G, tools) {
  const player = me(G);
  const { name, price, g } = SQUARES[player.pos];
  if (G.phase !== 'buy' || player.cash < price) return false;
  player.cash -= price;
  G.owner[player.pos] = G.turn;
  say(G, `${player.name} bought ${name} for ${fmt(price)}.`);
  log(G, `${player.name} bought ${name} for ${fmt(price)}.`);
  const wholeSet = g && ownsGroup(G, G.turn, g);
  if (wholeSet) tools.step({ toast: `${player.name} owns the whole ${GROUPS[g].label} set. Rent doubles!` });
  G.phase = 'end';
  sold(G, tools);
  return true;
}

const sold = (G, tools) => show(G, tools, { t: 'sold', sound: 'stamp' }, ['players', 'owner', 'msg', 'log']);

function skip(G, tools) {
  if (G.phase !== 'buy') return false;
  const { name, pos } = me(G);
  if (G.rules.auctions && alive(G).length > 1) {
    startAuction(G, pos, tools);
    return true;
  }
  say(G, `${name} didn't buy ${SQUARES[pos].name}. It stays unsold.`);
  G.phase = 'end';
  return true;
}

function startAuction(G, sq, tools) {
  const n = G.players.length;
  const order = Array.from({ length: n }, (_, k) => (G.turn + k + 1) % n).filter(pi => !G.players[pi].out);
  const limits = Object.fromEntries(order.filter(pi => G.players[pi].cpu).map(pi => [pi, bidLimit(G, sq, pi, tools.random())]));
  const { name } = SQUARES[sq];
  G.auction = { sq, bid: 0, leader: -1, order, passed: [], at: 0, limits };
  G.phase = 'auction';
  tools.step({ sound: 'card' });
  say(G, `${me(G).name} passed on ${name}, so it goes to auction. ${G.players[order[0]].name} bids first.`);
  log(G, `${name} went to auction.`);
}

function bid(G, amount, tools) {
  const { auction } = G;
  const pi = actorOf(G);
  if (G.phase !== 'auction' || G.players[pi].cash < auction.bid + amount) return false;
  auction.bid += amount;
  auction.leader = pi;
  tools.step({ sound: 'small' });
  goOnBidding(G, tools);
  return true;
}

function passAuction(G, tools) {
  if (G.phase !== 'auction') return false;
  G.auction.passed.push(actorOf(G));
  goOnBidding(G, tools);
  return true;
}

function goOnBidding(G, tools) {
  const { auction, players } = G;
  const waiting = auction.order.filter(pi => pi !== auction.leader && !auction.passed.includes(pi));
  if (!waiting.length) {
    closeAuction(G, tools);
    return;
  }
  do {
    auction.at = (auction.at + 1) % auction.order.length;
  } while (!waiting.includes(actorOf(G)));
  const lead = auction.leader >= 0 ? `${players[auction.leader].name} leads with ${fmt(auction.bid)}.` : 'No bids yet.';
  say(G, `${lead} ${players[actorOf(G)].name}, raise the bid or pass.`);
}

function closeAuction(G, tools) {
  const { sq, bid: price, leader } = G.auction;
  const { name } = SQUARES[sq];
  G.auction = null;
  G.phase = 'end';
  if (leader < 0) {
    say(G, `Nobody bid on ${name}. It stays unsold.`);
    log(G, `Nobody bid on ${name}.`);
    return;
  }
  const winner = G.players[leader];
  winner.cash -= price;
  G.owner[sq] = leader;
  say(G, `${winner.name} won ${name} at auction for ${fmt(price)}.`);
  log(G, `${winner.name} won ${name} at auction for ${fmt(price)}.`);
  sold(G, tools);
  tools.step({ big: 'SOLD!', mood: 'good', text: `${name} to ${winner.name} for ${fmt(price)}`, color: META[winner.color].c, ids: [winner.id] });
}

/* ---------- building, selling and mortgages ---------- */

const MANAGE = {
  build(G, i, player, tools) {
    if (!canBuild(G, i)) return false;
    const { name } = SQUARES[i];
    player.cash -= houseCost(i);
    G.houses[i] += 1;
    const isHotel = G.houses[i] === HOTEL;
    tools.step({ sound: 'stamp' });
    log(G, `${player.name} built ${isHotel ? 'a hotel' : 'a house'} in ${name}.`);
    if (isHotel) tools.step({ big: 'HOTEL!', mood: 'good', text: `${player.name} built a hotel in ${name}`, color: META[player.color].c, ids: [player.id] });
    return true;
  },
  sellHouse(G, i, player, tools) {
    if (!canSellHouse(G, i)) return false;
    player.cash += houseCost(i) / 2;
    G.houses[i] -= 1;
    tools.step({ sound: 'small' });
    log(G, `${player.name} sold a building in ${SQUARES[i].name} for ${fmt(houseCost(i) / 2)}.`);
    return true;
  },
  mortgage(G, i, player, tools) {
    if (!canMortgage(G, i)) return false;
    const { name, price } = SQUARES[i];
    player.cash += price / 2;
    G.mort[i] = true;
    tools.step({ sound: 'small' });
    log(G, `${player.name} mortgaged ${name} for ${fmt(price / 2)}.`);
    return true;
  },
  unmortgage(G, i, player, tools) {
    if (!canUnmortgage(G, i)) return false;
    player.cash -= unmortgageCost(i);
    G.mort[i] = false;
    tools.step({ sound: 'stamp' });
    log(G, `${player.name} paid off the mortgage on ${SQUARES[i].name}.`);
    return true;
  }
};

function manage(G, seat, { action, i }, tools) {
  if (!canManage(G, seat) || G.owner[i] !== seat || !Object.hasOwn(MANAGE, action)) return false;
  return MANAGE[action](G, i, G.players[seat], tools);
}

/* ---------- trades ---------- */

const squaresIn = list => (Array.isArray(list) ? [...new Set(list)].filter(Number.isInteger) : []);

function offerTrade(G, from, action, tools) {
  const partner = G.players[action.with];
  if (!canManage(G, from) || !partner || partner.out || action.with === from) return false;
  const deal = { from, with: action.with, give: squaresIn(action.give), get: squaresIn(action.get), giveCash: Number(action.giveCash) || 0, getCash: Number(action.getCash) || 0 };
  const problem = tradeProblem(G, deal);
  if (problem) return problem;
  if (partner.cpu && !isFair(G, deal)) tools.step({ toast: `${asCpu(partner.name)} turned the offer down` });
  if (partner.cpu) answerTrade(G, deal, isFair(G, deal), tools);
  else G.trade = deal;
  return true;
}

function answerTrade(G, deal, yes, tools) {
  const mine = G.players[deal.from];
  const them = G.players[deal.with];
  G.trade = null;
  if (!yes) {
    say(G, `${them.name} turned down ${mine.name}'s trade.`);
    log(G, `${them.name} declined a trade with ${mine.name}.`);
    return;
  }
  const { give, get, giveCash, getCash } = deal;
  const summary = `${mine.name} gave ${listOf(G, give, giveCash)} for ${them.name}'s ${listOf(G, get, getCash)}.`;
  give.forEach(i => { G.owner[i] = deal.with; });
  get.forEach(i => { G.owner[i] = deal.from; });
  mine.cash += getCash - giveCash;
  them.cash += giveCash - getCash;
  tools.step({ sound: 'stamp' });
  say(G, `Deal done. ${summary}`);
  log(G, `Trade: ${summary}`);
  tools.step({ big: 'DEAL!', mood: 'good', text: `${mine.name} and ${them.name} made a trade`, color: META[mine.color].c, ids: [mine.id, them.id] });
}

function actOnTrade(G, seat, { a, yes }, tools) {
  const deal = G.trade;
  if (a === 'tradeAnswer' && seat === deal.with) {
    answerTrade(G, deal, yes === true, tools);
    return true;
  }
  if (a !== 'tradeCancel' || seat !== deal.from) return false;
  G.trade = null;
  return true;
}

/* ---------- the end ---------- */

/* Also when people stop early: whoever is worth the most wins. */
export function finishGame(G, tools) {
  const seats = G.players.map((_, pi) => pi);
  const standing = seats.filter(pi => !G.players[pi].out).sort((a, b) => netWorth(G, b) - netWorth(G, a));
  G.over = true;
  G.phase = 'over';
  G.trade = null;
  G.ranking = [...standing, ...[...G.outOrder].reverse()];
  const winner = G.players[G.ranking[0]];
  say(G, `${winner.name} wins!`);
  log(G, `${winner.name} won the game.`);
  tools.step({ big: 'WINNER!', text: `${winner.name} wins Business`, color: META[winner.color].c, ids: [winner.id], win: true });
}

/* ---------- the engine ---------- */

const TURN_ACTS = { roll, jailRoll, fine: payFine, card: useCard, buy, skip, pay, giveUp, auctionPass: passAuction };

function endTurn(G) {
  if (G.phase !== 'end' || G.again) return false;
  nextTurn(G);
  return true;
}

/* What a CPU player does before its move. */
function prepare(G, seat, action, tools) {
  if (action.a === 'asked') G.offers[action.key] = G.turns;
  if (action.a === 'manage') manage(G, seat, action, tools);
  if (action.a === 'trade') offerTrade(G, seat, action, tools);
}

function followPlan(G, seat, { first, then }, tools) {
  first.forEach(action => prepare(G, seat, action, tools));
  return !then || act(G, seat, then, tools);
}

function act(G, seat, action, tools) {
  const { a } = action;
  if (G.over) return false;
  if (G.trade) return actOnTrade(G, seat, action, tools);
  if (a === 'manage') return manage(G, seat, action, tools);
  if (a === 'trade') return offerTrade(G, seat, action, tools);
  if (actorOf(G) !== seat) return false;
  if (a === 'plan') return !!G.players[seat].cpu && followPlan(G, seat, action, tools);
  if (a === 'end') return endTurn(G);
  if (Object.hasOwn(BIDS, a)) return bid(G, BIDS[a], tools);
  return Object.hasOwn(TURN_ACTS, a) && TURN_ACTS[a](G, tools);
}

const silent = { step() {}, random: () => 0 };

export const engine = {
  passAround: true,
  turnOf: G => (G.over ? -1 : actorOf(G)),

  options: [
    { key: 'auctions', label: 'Auctions', sub: 'Unbought cities go to auction', value: FRESH_RULES.auctions },
    { key: 'passStart', label: 'Pass Start before buying', sub: '', value: FRESH_RULES.passStart },
    { key: 'restSkips', label: 'Rest house skips a turn', sub: '', value: FRESH_RULES.restSkips }
  ],

  setup({ players, rules = {} }, tools) {
    const empty = value => Array(BOARD).fill(value);
    const cards = () => tools.shuffle([...Array(DECKS.chance.length).keys()]);
    const fresh = { cash: START_CASH, pos: 0, jail: 0, rest: false, free: [], out: false, passed: false };
    return {
      players: players.map((player, i) => ({ ...player, color: player.color || SEATS[players.length][i], ...fresh, free: [] })),
      rules: { ...FRESH_RULES, ...rules },
      owner: empty(-1),
      houses: empty(0),
      mort: empty(false),
      auction: null,
      trade: null,
      offers: {},
      turn: 0,
      turns: 0,
      phase: 'roll',
      dice: [3, 4],
      rolled: {},
      doubles: 0,
      again: false,
      pendingMove: 0,
      debt: null,
      card: null,
      msg: `${players[0].name} goes first. Roll the dice.`,
      log: ['New game. Everyone starts with ₹15,000.'],
      outOrder: [],
      over: false,
      decks: { chance: cards(), treasure: cards() }
    };
  },

  act,

  next(G) {
    const seat = actorOf(G);
    return !G.over && G.players[seat].cpu ? { kind: 'cpu', seat, wait: THINK_MS } : null;
  },

  think: (G, seat) => decide(structuredClone(G), seat, (draft, pi, action) => prepare(draft, pi, action, silent)),

  view(G) {
    const hidden = Object.fromEntries(Object.entries(G.decks).map(([deck, cards]) => [deck, cards.map(() => '')]));
    return { ...G, decks: hidden, auction: G.auction && { ...G.auction, limits: {} } };
  },

  remote: remoteFor
};
