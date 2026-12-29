import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { think } from './cpu.js';
import { SQUARES, START, drive, isStop, roadTo } from './road.js';
import { ACTIONS, CAREERS, DEGREES, FORKS, HOUSES, PETS, SQUARE_NAMES, STORIES, careerOf, rupees } from './texts.js';

/* Zindagi without a screen. Everything lies open on the table, so nobody has secrets. */

const NUMBERS = 10;
const START_CASH = 200000;
const SCHOOL = 100000;
const LOAN = 50000;
export const LOAN_COSTS = 60000;
const PAYDAY_BONUS = 100000;
const MY_NUMBER = 20000;
const JACKPOT = 200000;
const CHILD = 50000;
const KEEPSAKE = 100000;
const RETIRED = [400000, 300000, 200000, 100000, 50000, 0];
const GIFTS = { odd: 50000, even: 100000 };

const HOP_MS = 260;
const CARD_MS = 3000;
const COUNT_MS = 3600;
const REST_MS = 700;
const TICKS = [70, 70, 80, 90, 100, 120, 140, 170, 210, 260, 330, 420];

const nameOf = (G, seat) => G.players[seat].name;
const idOf = (G, seat) => G.players[seat].id;
const isOdd = n => n % 2 === 1;
const others = (G, seat) => G.players.map((_, k) => k).filter(k => k !== seat);
const isRetired = (G, seat) => G.retired.includes(seat);

function banner(G, seat, tools, big, text, mood = 'good') {
  tools.step({ big, mood, text, color: colourOf(G, seat), ids: [idOf(G, seat)] });
}

/* Says something in the middle of a move. */
function tell(G, tools, msg) {
  G.msg = msg;
  tools.step({ set: { msg }, ms: REST_MS / 2 });
}

/* ---------- money ---------- */

/* The bank lends as soon as money runs out. */
function pay(G, seat, amount) {
  G.cash[seat] += amount;
  while (G.cash[seat] < 0) {
    G.loans[seat] += 1;
    G.cash[seat] += LOAN;
  }
}

function showMoney(G, tools, changes) {
  tools.step({ t: 'money', changes: changes.filter(([, amount]) => amount), ms: REST_MS, set: { cash: G.cash, loans: G.loans } });
}

function bank(G, seat, amount, tools) {
  pay(G, seat, amount);
  tools.step({ sound: amount < 0 ? 'chip' : 'small' });
  showMoney(G, tools, [[seat, amount]]);
}

/* From every other player to one, or the other way round. */
function share(G, seat, amount, tools) {
  const changes = others(G, seat).map(other => [other, -amount]);
  changes.push([seat, amount * others(G, seat).length]);
  changes.forEach(([who, much]) => pay(G, who, much));
  tools.step({ sound: 'chip' });
  showMoney(G, tools, changes);
}

/* ---------- turns ---------- */

function toSpin(G, why, msg) {
  G.phase = 'spin';
  G.why = why;
  G.msg = msg;
}

const toDrive = G => toSpin(G, 'drive', `${nameOf(G, G.turn)}'s turn to spin.`);

function startTurn(G, seat) {
  G.turn = seat;
  if (G.pos[seat] !== START) {
    toDrive(G);
    return;
  }
  G.phase = 'fork';
  G.fork = 'start';
  G.msg = `${nameOf(G, seat)}: college or work?`;
}

function nextTurn(G, tools) {
  const count = G.players.length;
  const seat = G.players.map((_, k) => (G.turn + 1 + k) % count).find(k => !isRetired(G, k));
  if (seat === undefined) lastCount(G, tools);
  else startTurn(G, seat);
}

/* ---------- the wheel ---------- */

function turnWheel(G, tools) {
  const n = 1 + tools.below(NUMBERS);
  G.wheel = { n, spins: G.wheel.spins + 1, by: G.turn };
  tools.step({ set: { wheel: G.wheel } });
  TICKS.forEach(ms => tools.step({ sound: 'tick', ms }));
  tools.step({ ms: REST_MS / 2 });
  return n;
}

/* Whoever has this number on their career card gets paid. */
function payNumber(G, n, tools) {
  const lucky = others(G, G.turn).filter(seat => G.career[seat] && G.number[seat] === n && !isRetired(G, seat));
  if (!lucky.length) return;
  lucky.forEach(seat => {
    pay(G, seat, MY_NUMBER);
    moment(G, seat, 'My number!', 'good');
  });
  tools.step({ sound: 'small', set: { moment: G.moment } });
  showMoney(G, tools, lucky.map(seat => [seat, MY_NUMBER]));
}

const AFTER_SPIN = {
  drive: (G, n, tools) => driveOn(G, n, tools),

  gifts(G, n, tools) {
    const gift = isOdd(n) ? GIFTS.odd : GIFTS.even;
    banner(G, G.turn, tools, 'GIFTS!', `Everyone gives ${nameOf(G, G.turn)} ${rupees(gift)}`);
    share(G, G.turn, gift, tools);
    toDrive(G);
  },

  babies(G, n, tools) {
    const count = n <= 3 ? 0 : n <= 6 ? 1 : n <= 8 ? 2 : 3;
    if (count) addChildren(G, count, tools);
    else banner(G, G.turn, tools, 'NOT YET!', 'No baby this time. The relatives have questions', 'bad');
    toDrive(G);
  },

  sell(G, n, tools) {
    const seat = G.turn;
    const house = HOUSES[G.selling];
    const price = isOdd(n) ? house.odd : house.even;
    G.houses[seat] = G.houses[seat].filter(id => id !== G.selling);
    G.selling = '';
    banner(G, seat, tools, 'SOLD!', `${house.name} for ${rupees(price)}`, price < house.price ? 'bad' : 'good');
    tools.step({ set: { houses: G.houses } });
    bank(G, seat, price, tools);
    nextTurn(G, tools);
  }
};

function spin(G, tools) {
  if (G.phase !== 'spin') return false;
  const n = turnWheel(G, tools);
  payNumber(G, n, tools);
  AFTER_SPIN[G.why](G, n, tools);
  return true;
}

/* ---------- driving ---------- */

function driveOn(G, count, tools) {
  const seat = G.turn;
  const first = G.road ? roadTo(G.pos[seat], G.road) : undefined;
  const path = drive(G.pos[seat], count, first);
  G.road = '';
  let from = 0;
  path.forEach((at, k) => {
    const last = k === path.length - 1;
    const passes = SQUARES[at].type === 'payday' && !last;
    if (!passes && !last) return;
    const part = path.slice(from, k + 1);
    G.pos[seat] = at;
    tools.step({ t: 'drive', seat, path: part, ms: part.length * HOP_MS, set: { pos: G.pos } });
    from = k + 1;
    if (passes) bank(G, seat, careerOf(G.career[seat]).salary, tools);
  });
  land(G, tools);
}

const LANDINGS = {
  payday(G, seat, tools) {
    const { salary } = careerOf(G.career[seat]);
    banner(G, seat, tools, 'PAYDAY!', `${rupees(salary)} and a bonus of ${rupees(PAYDAY_BONUS)}`);
    bank(G, seat, salary + PAYDAY_BONUS, tools);
    nextTurn(G, tools);
  },

  action(G, seat, tools) {
    const fresh = ACTIONS.map((_, k) => k).filter(k => !G.lately.includes(k));
    const card = fresh[tools.below(fresh.length)];
    G.lately = [...G.lately, card].slice(-ACTIONS.length / 2);
    G.actions[seat] += 1;
    readCard(G, 'action', card, ACTIONS[card], tools);
  },

  pet(G, seat, tools) {
    const taken = G.pets.flat();
    const free = PETS.map((_, k) => k).filter(k => !taken.includes(k));
    const card = free.length ? free[tools.below(free.length)] : tools.below(PETS.length);
    G.pets[seat] = [...G.pets[seat], card];
    readCard(G, 'pet', card, PETS[card], tools);
  },

  story(G, seat, tools) {
    const { story, risky } = SQUARES[G.pos[seat]];
    const { text, art, money } = STORIES[story];
    tools.step({ t: 'card', seat, kind: risky ? 'risk' : 'story', art, title: '', text, money, ms: CARD_MS, soft: true });
    bank(G, seat, money, tools);
    if (risky) moment(G, seat, money > 0 ? 'Jackpot!' : 'Ouch!', money > 0 ? 'good' : 'bad');
    nextTurn(G, tools);
  },

  house(G, seat) {
    const free = Object.keys(HOUSES).filter(id => !G.houses.flat().includes(id));
    G.phase = 'house';
    G.offer = [];
    G.moving = false;
    G.canBuy = free.length > 0;
    G.msg = `${nameOf(G, seat)} is at a house for sale.`;
  },

  baby(G, seat, tools) {
    addChildren(G, 1, tools);
    nextTurn(G, tools);
  },

  twins(G, seat, tools) {
    addChildren(G, 2, tools);
    nextTurn(G, tools);
  },

  lucky(G, seat, tools) {
    banner(G, seat, tools, 'LUCKY WHEEL!', `${rupees(JACKPOT)} for the right number`);
    G.phase = 'bet';
    G.bets = G.players.map(() => []);
    G.msg = `${nameOf(G, seat)} picks two numbers.`;
  },

  /* ---------- stop signs: afterwards the same player spins again ---------- */

  graduation(G, seat, tools) {
    banner(G, seat, tools, 'GRADUATED!', `${nameOf(G, seat)} can finally explain the degree to the relatives`);
    offerCareers(G, DEGREES, tools);
  },

  wedding(G, seat, tools) {
    G.married[seat] = true;
    banner(G, seat, tools, 'SHAADI!', `${nameOf(G, seat)} gets married. The whole city is invited`);
    tools.step({ set: { married: G.married } });
    toSpin(G, 'gifts', `${nameOf(G, seat)} spins for wedding gifts.`);
  },

  night: G => toFork(G, 'night', 'back to school, or drive on?'),
  family: G => toFork(G, 'family', 'room for children, or the free road?'),
  risk: G => toFork(G, 'risk', 'the risky road, or the safe one?'),

  babies(G, seat) {
    toSpin(G, 'babies', `${nameOf(G, seat)} spins for a baby.`);
  },

  retirement(G, seat, tools) {
    const bonus = RETIRED[G.retired.length];
    G.retired.push(seat);
    banner(G, seat, tools, 'RETIRED!', bonus ? `${nameOf(G, seat)} gets ${rupees(bonus)} and the best chair` : `${nameOf(G, seat)} finally sits down`);
    if (bonus) bank(G, seat, bonus, tools);
    nextTurn(G, tools);
  }
};

const land = (G, tools) => LANDINGS[SQUARES[G.pos[G.turn]].type](G, G.turn, tools);

function toFork(G, fork, question) {
  G.phase = 'fork';
  G.fork = fork;
  G.msg = `${nameOf(G, G.turn)}: ${question}`;
}

const BABY_BANNERS = ['', 'IT’S A BABY!', 'TWINS!', 'TRIPLETS!'];

function addChildren(G, count, tools) {
  const seat = G.turn;
  G.kids[seat] += count;
  banner(G, seat, tools, BABY_BANNERS[count], `${nameOf(G, seat)} needs a bigger car`);
  tools.step({ set: { kids: G.kids } });
}

/* ---------- cards ---------- */

function readCard(G, kind, card, { name, art, text, does }, tools) {
  const seat = G.turn;
  const money = does.get || -does.pay || 0;
  tools.step({ t: 'card', seat, kind, art, title: name, text, money, ms: CARD_MS, soft: true });
  tools.step({ set: { actions: G.actions, pets: G.pets } });
  if (does.duel) {
    G.phase = 'rival';
    G.stake = does.duel;
    G.msg = `${nameOf(G, seat)} picks a rival. The higher spin wins ${rupees(does.duel)}.`;
    return;
  }
  if (money) bank(G, seat, money, tools);
  if (does.each) share(G, seat, does.each, tools);
  if (does.give) share(G, seat, -does.give, tools);
  if (does.spin) bank(G, seat, turnWheel(G, tools) * does.spin, tools);
  nextTurn(G, tools);
}

function duel(G, rival, tools) {
  const seat = G.turn;
  if (G.phase !== 'rival' || !others(G, seat).includes(rival)) return false;
  let [mine, theirs] = [0, 0];
  while (mine === theirs) {
    tell(G, tools, `${nameOf(G, seat)} spins first.`);
    mine = turnWheel(G, tools);
    tell(G, tools, `${nameOf(G, seat)} has ${mine}. Now ${nameOf(G, rival)}.`);
    theirs = turnWheel(G, tools);
  }
  const winner = mine > theirs ? seat : rival;
  banner(G, winner, tools, `${Math.max(mine, theirs)} BEATS ${Math.min(mine, theirs)}!`, `${nameOf(G, winner)} wins ${rupees(G.stake)}`);
  bank(G, winner, G.stake, tools);
  nextTurn(G, tools);
  return true;
}

function twoOf(ids, tools) {
  return tools.shuffle([...ids]).slice(0, 2);
}

function offerCareers(G, careers, tools) {
  const free = Object.keys(careers).filter(id => !G.career.includes(id));
  G.phase = 'career';
  G.offer = twoOf(free, tools);
  G.msg = `${nameOf(G, G.turn)} picks a career.`;
}

function takeCareer(G, id, tools) {
  const seat = G.turn;
  const stays = G.fork === 'night' && id === G.career[seat];
  if (G.phase !== 'career' || !G.offer.includes(id) && !stays) return false;
  if (!stays) {
    const taken = G.number.filter((_, k) => k !== seat);
    const free = Array.from({ length: NUMBERS }, (_, k) => k + 1).filter(n => !taken.includes(n));
    G.number[seat] = free[tools.below(free.length)];
  }
  G.career[seat] = id;
  G.offer = [];
  G.fork = '';
  tools.step({ sound: 'card', set: { career: G.career, number: G.number } });
  moment(G, seat, 'Hired!', 'good');
  toDrive(G);
  return true;
}

/* ---------- choosing ---------- */

function chooseRoad(G, road, tools) {
  const seat = G.turn;
  if (G.phase !== 'fork' || !FORKS[G.fork].some(way => way.road === road)) return false;
  G.road = road;
  if (road === 'college' || road === 'evenings') bank(G, seat, -SCHOOL, tools);
  else tools.step({ sound: 'piece' });
  if (road === 'work') offerCareers(G, CAREERS, tools);
  else if (road === 'evenings') offerCareers(G, DEGREES, tools);
  else {
    G.fork = '';
    toDrive(G);
  }
  return true;
}

function atHouse(G, action, tools) {
  const seat = G.turn;
  if (G.phase !== 'house') return false;
  if (action.a === 'look') {
    if (!G.canBuy || G.offer.length || G.moving) return false;
    G.offer = twoOf(Object.keys(HOUSES).filter(id => !G.houses.flat().includes(id)), tools);
    G.msg = `${nameOf(G, seat)} looks at two houses.`;
    tools.step({ sound: 'card' });
    return true;
  }
  if (action.a === 'move') {
    if (G.offer.length || G.moving || !G.houses[seat].length) return false;
    G.moving = true;
    G.msg = `${nameOf(G, seat)} wants to sell a house.`;
    tools.step({ sound: 'card' });
    return true;
  }
  if (action.a === 'buy') {
    if (!G.offer.includes(action.id)) return false;
    const { name, price } = HOUSES[action.id];
    G.houses[seat] = [...G.houses[seat], action.id];
    banner(G, seat, tools, 'NEW HOME!', `${name} for ${rupees(price)}`);
    tools.step({ set: { houses: G.houses } });
    bank(G, seat, -price, tools);
  } else if (action.a === 'sell') {
    if (!G.moving || !G.houses[seat].includes(action.id)) return false;
    G.selling = action.id;
    toSpin(G, 'sell', `${nameOf(G, seat)} spins for the price of ${HOUSES[action.id].name}.`);
    return true;
  } else if (action.a !== 'pass') return false;
  G.offer = [];
  nextTurn(G, tools);
  return true;
}

/* ---------- the lucky wheel ---------- */

function bet(G, picks, tools) {
  const seat = G.turn;
  const fine = Array.isArray(picks) && picks.length === 2 && picks[0] !== picks[1] && picks.every(n => Number.isInteger(n) && n >= 1 && n <= NUMBERS);
  if (G.phase !== 'bet' || !fine) return false;
  const free = tools.shuffle(Array.from({ length: NUMBERS }, (_, k) => k + 1).filter(n => !picks.includes(n)));
  G.bets = G.players.map((_, k) => (k === seat ? [...picks] : [free.pop()]));
  tools.step({ sound: 'piece', ms: REST_MS, set: { bets: G.bets } });
  let winner = -1;
  while (winner < 0) {
    const n = turnWheel(G, tools);
    winner = G.bets.findIndex(numbers => numbers.includes(n));
  }
  banner(G, winner, tools, 'JACKPOT!', `${nameOf(G, winner)} wins ${rupees(JACKPOT)}`);
  G.bets = [];
  bank(G, winner, JACKPOT, tools);
  nextTurn(G, tools);
  return true;
}

/* ---------- the final count ---------- */

function countOf(G, seat, tools) {
  const lines = [['Cash', G.cash[seat]]];
  G.houses[seat].forEach(id => {
    const { name, odd, even } = HOUSES[id];
    lines.push([name, isOdd(1 + tools.below(NUMBERS)) ? odd : even]);
  });
  if (G.actions[seat]) lines.push([`${G.actions[seat]} × action card`, G.actions[seat] * KEEPSAKE]);
  if (G.pets[seat].length) lines.push([`${G.pets[seat].length} × pet`, G.pets[seat].length * KEEPSAKE]);
  if (G.kids[seat]) lines.push([`${G.kids[seat]} × child`, G.kids[seat] * CHILD]);
  if (G.loans[seat]) lines.push([`${G.loans[seat]} × loan`, -G.loans[seat] * LOAN_COSTS]);
  return { seat, lines, total: lines.reduce((sum, [, amount]) => sum + amount, 0) };
}

/* The one who retired last is counted first, and the best comes at the end. */
function lastCount(G, tools) {
  tools.step({ big: 'THE FINAL COUNT!', mood: 'good', text: 'What is a life worth?', color: 'var(--gold)', ids: [] });
  const counts = G.players.map((_, seat) => countOf(G, seat, tools));
  const richest = [...counts].sort((a, b) => b.total - a.total || G.retired.indexOf(a.seat) - G.retired.indexOf(b.seat));
  [...richest].reverse().forEach(count => {
    tools.step({ t: 'count', ...count, ms: COUNT_MS, soft: true });
    tools.step({ sound: 'stamp' });
  });
  G.worth = counts.map(({ total }) => total);
  G.counted = counts;
  G.phase = 'over';
  const [best] = richest;
  G.msg = `${nameOf(G, best.seat)} wins with ${rupees(best.total)}.`;
  finish(G, richest.map(({ seat }) => seat), winsText(nameOf(G, best.seat)), seat => rupees(G.worth[seat]));
}

/* ---------- what a player sees and can do ---------- */

const careerCard = (G, seat, id) => {
  const { name, art, salary } = careerOf(id);
  const lines = [`${rupees(salary)} a payday`];
  if (G.career[seat] === id) lines.push('Your job now');
  return { art, title: name, lines, act: { a: 'career', id } };
};

const sellsFor = ({ odd, even }) => `Sells: ${rupees(odd)} or ${rupees(even)}`;

const houseCard = id => {
  const { name, art, price } = HOUSES[id];
  return { art, title: name, lines: [`Costs ${rupees(price)}`, sellsFor(HOUSES[id])], act: { a: 'buy', id } };
};

const saleCard = id => {
  const { name, art } = HOUSES[id];
  return { art, title: name, lines: [sellsFor(HOUSES[id])], act: { a: 'sell', id } };
};

const MOST_FOR_SALE = 3;
const PROMPTS = { drive: 'Spin the wheel', gifts: 'Spin for your gifts', babies: 'Spin for a baby', sell: 'Spin for the price' };

const CHOICES = {
  spin: G => ({ prompt: PROMPTS[G.why] }),
  fork: G => ({ prompt: 'Which road?', offers: FORKS[G.fork].map(({ road, art, label, sub }) => ({ art, title: label, lines: [sub], act: { a: 'road', road } })) }),
  career(G, seat) {
    const ids = G.fork === 'night' ? [...G.offer, G.career[seat]] : G.offer;
    return { prompt: 'Pick a career', offers: ids.map(id => careerCard(G, seat, id)) };
  },
  house(G, seat) {
    if (G.offer.length) return { prompt: 'Buy one?', offers: G.offer.map(houseCard), buttons: [{ label: 'No, thanks', alt: true, act: { a: 'pass' } }] };
    const past = { label: 'Drive past', alt: true, act: { a: 'pass' } };
    if (G.moving) return { prompt: 'Which one?', offers: G.houses[seat].slice(-MOST_FOR_SALE).map(saleCard), buttons: [past] };
    const look = { art: 'house', title: 'Buy a house', lines: ['See two of them'], act: { a: 'look' } };
    const sell = { art: 'boxes', title: 'Sell a house', lines: ['Spin for the price'], act: { a: 'move' } };
    return { prompt: 'A house for sale', offers: [...(G.canBuy ? [look] : []), ...(G.houses[seat].length ? [sell] : [])], buttons: [past] };
  },
  rival: (G, seat) => ({ prompt: `Who do you take on for ${rupees(G.stake)}?`, buttons: others(G, seat).map(rival => ({ label: nameOf(G, rival), act: { a: 'duel', rival } })) }),
  bet: () => ({ prompt: 'Pick two lucky numbers', bet: true })
};

function familyOf(G, seat) {
  return { married: G.married[seat], kids: G.kids[seat], pets: G.pets[seat].length, color: colourOf(G, seat) };
}

export const atStop = (G, seat) => isStop(G.pos[seat]);

export const engine = {
  version: 1,
  passAround: true,
  options: [],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }) {
    const each = value => players.map(() => value);
    const G = {
      players, level, rules, over: false, turn: 0,
      pos: each(START), cash: each(START_CASH), loans: each(0), career: each(''), number: each(0),
      married: each(false), kids: each(0), pets: players.map(() => []), houses: players.map(() => []), actions: each(0),
      retired: [], lately: [], offer: [], bets: [], road: '', fork: '', selling: '', stake: 0, canBuy: true, moving: false,
      wheel: { n: 10, spins: 0, by: 0 }
    };
    startTurn(G, 0);
    return G;
  },

  act(G, seat, action, tools) {
    if (G.over || seat !== G.turn) return false;
    if (action.a === 'spin') return spin(G, tools);
    if (action.a === 'road') return chooseRoad(G, action.road, tools);
    if (action.a === 'career') return takeCareer(G, action.id, tools);
    if (action.a === 'duel') return duel(G, action.rival, tools);
    if (action.a === 'bet') return bet(G, action.picks, tools);
    return atHouse(G, action, tools);
  },

  next(G) {
    if (G.over || !G.players[G.turn].cpu) return null;
    return { kind: 'cpu', seat: G.turn, wait: 700, vary: 300 };
  },

  advance() {},
  think,
  view: G => G,

  remote(G, seat, busy) {
    const player = G.players[seat];
    if (!player) return { status: G.msg, board: null, buttons: [] };
    const job = G.career[seat] ? careerOf(G.career[seat]).name : G.pos[seat] === START ? 'At the start' : 'Student';
    const mine = !G.over && !busy && G.turn === seat;
    const { prompt = '', offers = [], buttons = [], bet: betting = false } = mine ? CHOICES[G.phase](G, seat) : {};
    const loans = G.loans[seat] ? `${G.loans[seat]} ${G.loans[seat] === 1 ? 'loan' : 'loans'}` : '';
    const wallet = { kind: 'wallet', key: `zindagi-${G.started}-${seat}`, title: job, cash: G.cash[seat], prefix: '₹', color: colourOf(G, seat), sub: loans };
    const car = { kind: 'car', ...familyOf(G, seat), number: G.number[seat] };
    const wheel = { kind: 'wheel', key: `zindagi-${G.started}`, n: G.wheel.n, spins: G.wheel.spins, live: mine && G.phase === 'spin', bets: betting ? 2 : 0, act: { a: betting ? 'bet' : 'spin' } };
    const choosing = mine && G.phase !== 'spin' && !betting;
    const parts = [wallet, car, ...(offers.length ? [{ kind: 'offers', cards: offers }] : []), ...(choosing ? [] : [wheel])];
    return {
      me: { name: player.name, color: colourOf(G, seat), sub: job },
      turn: mine,
      prompt: mine ? prompt : G.over ? '' : G.turn === seat ? 'Here we go…' : `${nameOf(G, G.turn)} is on the road`,
      status: G.msg,
      board: { kind: 'stack', parts },
      buttons
    };
  }
};

export const squareName = at => SQUARE_NAMES[SQUARES[at].type][0];
