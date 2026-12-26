import { FINE, GROUPS, META, SQUARES, fmt } from './board.js';
import { alive, canBuild, canManage, canMortgage, canSellHouse, canUnmortgage, countOwned, deedOf, houseCost, isForSale, listOf, ownedBy, rentFor, tradeable, unmortgageCost } from './estate.js';

/* What a player's remote shows while the board is on the big screen. */

const PLAIN = '#6b5a48';
const HOTEL = 5;
const AVERAGE_ROLL = 7;
export const STEPS = [100, 500, 1000];
const ROLLS = ['roll', 'jailRoll'];

/* Whoever has to decide something now. */
export function actorOf(G) {
  if (G.trade) return G.trade.with;
  return G.phase === 'auction' ? G.auction.order[G.auction.at] : G.turn;
}

/* ---------- buttons ---------- */

const BUTTONS = {
  roll: () => [{ label: 'Roll the dice', act: { a: 'roll' } }],

  end: G => [G.again ? { label: 'Doubles! Roll again', act: { a: 'roll' } } : { label: 'End turn', act: { a: 'end' } }],

  auction(G, { cash }) {
    const bids = STEPS.map(step => ({ label: `Bid ${fmt(G.auction.bid + step)}`, off: cash < G.auction.bid + step, act: { a: 'bid' + step } }));
    return [...bids, { label: 'Pass', alt: true, act: { a: 'auctionPass' } }];
  },

  jail(G, { cash, free }) {
    const card = { label: 'Use jail card', alt: true, act: { a: 'card' } };
    return [
      { label: 'Try for a double', act: { a: 'jailRoll' } },
      { label: `Pay ${fmt(FINE)}`, alt: true, off: cash < FINE, act: { a: 'fine' } },
      ...(free.length ? [card] : [])
    ];
  },

  buy(G, { cash, pos }) {
    const { name, price } = SQUARES[pos];
    const short = cash < price;
    return [
      { label: short ? 'Not enough cash' : `Buy ${name} for ${fmt(price)}`, off: short, act: { a: 'buy' } },
      { label: 'Don\u2019t buy (auction it)', alt: true, act: { a: 'skip' } }
    ];
  },

  debt(G, { cash }) {
    const { amount } = G.debt;
    return [
      { label: `Pay ${fmt(amount)}`, off: cash < amount, act: { a: 'pay' } },
      { label: 'Give up', warn: true, confirm: 'Give up? You go bankrupt and leave the game.', act: { a: 'giveUp' } }
    ];
  }
};

function buttonsFor(G, seat, busy) {
  const player = G.players[seat];
  const mine = !G.over && !busy && !G.trade && actorOf(G) === seat && !player.cpu;
  return mine && BUTTONS[G.phase] ? BUTTONS[G.phase](G, player) : [];
}

/* ---------- wallet and dice ---------- */

function diceLabel(G, rollButton) {
  if (rollButton && rollButton.act.a === 'jailRoll') return 'Tap to try for a double!';
  return rollButton && G.again ? 'Doubles! Tap to roll again!' : 'Tap to roll!';
}

function boardFor(G, seat, buttons) {
  const { color, cash } = G.players[seat];
  const key = 'business-' + color;
  const wallet = { kind: 'wallet', key, color: META[color].c, title: 'Your cash', cash: Math.round(cash), prefix: '₹' };
  const rollButton = buttons.find(({ act }) => ROLLS.includes(act.a));
  const rolling = G.turn === seat && G.phase === 'moving';
  if (!rollButton && !rolling) return { kind: 'stack', parts: [wallet] };
  const act = rollButton ? rollButton.act : { a: 'roll' };
  const dice = { kind: 'dice', key, roll: G.rolled[color] || 0, values: G.dice, live: !!rollButton, act, label: diceLabel(G, rollButton) };
  return { kind: 'stack', parts: [wallet, dice] };
}

/* ---------- cities ---------- */

const colourOf = i => (SQUARES[i].g ? GROUPS[SQUARES[i].g].c : PLAIN);

function stateOf(G, seat, i) {
  const houses = G.houses[i];
  if (G.mort[i]) return 'Mortgaged';
  if (houses === HOTEL) return 'Hotel';
  if (houses) return `${houses} ${houses === 1 ? 'house' : 'houses'}`;
  if (SQUARES[i].t === 'utility') return `${countOwned(G, seat, 'utility') === 2 ? 100 : 40} × dice`;
  return `Rent ${fmt(rentFor(G, i, AVERAGE_ROLL))}`;
}

function manageButtons(G, i) {
  const { price } = SQUARES[i];
  const button = (action, label, alt = true) => ({ label, alt, act: { a: 'manage', action, i } });
  const buttons = [];
  if (canBuild(G, i)) buttons.push(button('build', `Build ${fmt(houseCost(i))}`, false));
  if (canSellHouse(G, i)) buttons.push(button('sellHouse', `Sell building +${fmt(houseCost(i) / 2)}`));
  if (canMortgage(G, i)) buttons.push(button('mortgage', `Mortgage +${fmt(price / 2)}`));
  if (canUnmortgage(G, i)) buttons.push(button('unmortgage', `Pay off ${fmt(unmortgageCost(i))}`));
  return buttons;
}

function ownCities(G, seat, manageable) {
  return ownedBy(G, seat).map(i => ({
    key: 'sq' + i,
    deed: deedOf(G, i),
    label: SQUARES[i].name,
    sub: stateOf(G, seat, i),
    color: colourOf(i),
    dim: G.mort[i],
    buttons: manageable ? manageButtons(G, i) : []
  }));
}

function allCities(G, own) {
  return SQUARES.map((_, i) => i).filter(isForSale).map(i => {
    const key = 'sq' + i;
    const deed = deedOf(G, i);
    const { owner } = deed;
    const mine = own.find(item => item.key === key);
    const item = { key, label: SQUARES[i].name, color: colourOf(i), dim: deed.mort, deed, buttons: [] };
    return { ...item, ...mine, sub: owner ? owner.name : fmt(SQUARES[i].price), tint: owner ? owner.color : '' };
  });
}

function cashNote(G, seat) {
  const owes = G.phase === 'debt' && G.turn === seat ? ` You owe ${fmt(G.debt.amount)}.` : '';
  return `You have ${fmt(G.players[seat].cash)}.${owes}`;
}

/* ---------- trades ---------- */

function traderCard(G, pi) {
  const { name, color, cash } = G.players[pi];
  const props = ownedBy(G, pi).filter(i => tradeable(G, i)).map(i => ({ i, name: SQUARES[i].name + (G.mort[i] ? ' (mortgaged)' : ''), color: colourOf(i) }));
  return { pi, name, color: META[color].c, cash, props };
}

function traders(G, seat) {
  const partners = G.players.map((_, pi) => pi).filter(pi => pi !== seat && !G.players[pi].out);
  return { me: traderCard(G, seat), others: partners.map(pi => traderCard(G, pi)) };
}

const inSentence = text => (text === 'Nothing' ? 'nothing' : text);

export function offerFor(G, seat) {
  if (!G.trade || G.trade.with !== seat || G.players[seat].cpu) return null;
  const { from, give, get, giveCash, getCash } = G.trade;
  return {
    title: `${G.players[from].name} offers a trade`,
    text: `You get ${inSentence(listOf(G, give, giveCash))}. You give ${inSentence(listOf(G, get, getCash))}.`,
    buttons: [{ label: 'Accept deal', act: { a: 'tradeAnswer', yes: true } }, { label: 'Turn it down', alt: true, act: { a: 'tradeAnswer', yes: false } }]
  };
}

/* ---------- the whole remote ---------- */

function deedNow(G, seat) {
  if (G.phase === 'buy' && G.turn === seat) return deedOf(G, G.players[seat].pos);
  return G.phase === 'auction' ? deedOf(G, G.auction.sq) : undefined;
}

export function remoteFor(G, seat, busy) {
  const player = G.players[seat];
  if (!player) return { status: G.msg, buttons: [] };
  const all = buttonsFor(G, seat, busy);
  const manageable = canManage(G, seat) && !busy && !player.cpu;
  const waiting = !!G.trade && G.trade.from === seat;
  const own = ownCities(G, seat, manageable);
  const buttons = waiting ? [{ label: 'Cancel the offer', alt: true, act: { a: 'tradeCancel' } }] : all.filter(({ act }) => !ROLLS.includes(act.a));
  return {
    status: G.msg,
    me: { name: player.name, color: META[player.color].c, sub: player.out ? 'Bankrupt' : `On ${SQUARES[player.pos].name}` },
    turn: all.length > 0,
    prompt: waiting ? `Waiting for ${G.players[G.trade.with].name} to answer your trade` : '',
    ask: offerFor(G, seat),
    buttons,
    board: boardFor(G, seat, all),
    trade: manageable && alive(G).length > 1 ? traders(G, seat) : null,
    lists: [
      { tab: 'Yours', items: own, note: cashNote(G, seat), empty: 'You have no cities yet', button: buttons.find(({ act }) => act.a === 'pay') },
      { tab: 'All cities', small: true, items: allCities(G, own) }
    ],
    deed: deedNow(G, seat)
  };
}
