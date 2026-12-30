import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { hasPrize, makeTicket, shapeOf } from './ticket.js';

/* Tambola without a screen. */

const FIRST_CALL_S = 2.5;
const RED = 'var(--p-red)';

/* As at a kitty party. `text` tells the rules page what it takes. */
export const PRIZES = [
  { key: 'early', label: 'Early Five', short: 'Early 5', worth: 1, text: 'any 5 numbers' },
  { key: 'top', label: 'Top Line', short: 'Top', worth: 1, text: 'the first row' },
  { key: 'middle', label: 'Middle Line', short: 'Middle', worth: 1, text: 'the second row' },
  { key: 'bottom', label: 'Bottom Line', short: 'Bottom', worth: 1, text: 'the third row' },
  { key: 'corners', label: 'Four Corners', short: 'Corners', worth: 1, text: 'the first and last numbers of the top and bottom rows' },
  { key: 'star', label: 'Star', worth: 1, text: 'the four corners and the number in the very middle' },
  { key: 'ladoo', label: 'Ladoo', worth: 1, text: 'only the number in the very middle' },
  { key: 'pyramid', label: 'Pyramid', worth: 1, text: '1, 2 and 3 numbers from top to bottom, like a pyramid' },
  { key: 'temperature', label: 'Temperature', short: 'Temp.', worth: 1, text: 'your smallest and your biggest number' },
  { key: 'breakfast', label: 'Breakfast', worth: 1, text: 'all your numbers from 1 to 29' },
  { key: 'lunch', label: 'Lunch', worth: 1, text: 'all your numbers from 30 to 59' },
  { key: 'dinner', label: 'Dinner', worth: 1, text: 'all your numbers from 60 to 90' },
  { key: 'full', label: 'Full House', short: 'House', worth: 2, text: 'all 15 numbers' },
  { key: 'second', label: 'Second Full House', short: '2nd house', worth: 1, text: 'the next player with all 15, when 3 or more play' }
];
/* What people can switch on and off, in the order of its bits. Full House is always there. */
const CHOICES = [
  ['Early Five', ['early']], ['Top Line', ['top']], ['Middle Line', ['middle']], ['Bottom Line', ['bottom']], ['Four Corners', ['corners']], ['Star', ['star']],
  ['Ladoo', ['ladoo']], ['Pyramid', ['pyramid']], ['Temperature', ['temperature']], ['Breakfast, Lunch, Dinner', ['breakfast', 'lunch', 'dinner']], ['Second Full House', ['second']]
];
const EVERY_PRIZE = 2 ** CHOICES.length - 1;
/* Games from before there were more. */
const FIRST_FIVE = ['early', 'top', 'middle', 'bottom', 'full'];
export const CALLS = {
  1: 'Kelly\u2019s eye', 2: 'One little duck', 3: 'Cup of tea', 4: 'Knock at the door', 5: 'Man alive', 6: 'Half a dozen', 7: 'Lucky seven', 8: 'One fat lady',
  9: 'Doctor\u2019s orders', 10: 'Cock and hen', 11: 'Legs eleven', 12: 'One dozen', 13: 'Unlucky for some', 16: 'Sweet sixteen', 18: 'Coming of age', 20: 'One score',
  21: 'Key of the door', 22: 'Two little ducks', 25: 'Duck and dive', 26: 'Pick and mix', 28: 'Overweight', 30: 'Dirty Gertie', 32: 'Buckle my shoe', 33: 'All the threes',
  36: 'Three dozen', 39: 'Steps', 40: 'Naughty forty', 44: 'All the fours', 45: 'Halfway there', 48: 'Four dozen', 50: 'Half a century', 52: 'Deck of cards',
  55: 'All the fives', 57: 'Heinz varieties', 59: 'Brighton line', 60: 'Five dozen', 64: 'Almost retired', 66: 'Clickety click', 69: 'Either way up', 73: 'Queen bee',
  76: 'Trombones', 77: 'Two little crutches', 80: 'Eight and blank', 81: 'Stop and run', 85: 'Staying alive', 86: 'Between the sticks', 88: 'Two fat ladies', 89: 'Nearly there', 90: 'Top of the house'
};

const nameOf = (G, pi) => G.players[pi].name;
const lastCall = G => G.called[G.called.length - 1];

function chosenPrizes(bits = EVERY_PRIZE, people) {
  const on = CHOICES.flatMap(([, keys], k) => (bits & 2 ** k ? keys : []));
  return PRIZES.map(({ key }) => key).filter(key => key === 'full' || (on.includes(key) && (key !== 'second' || people > 2)));
}

export const prizesIn = G => PRIZES.filter(({ key }) => (G.prizes || FIRST_FIVE).includes(key));

/* The second house is for somebody else, once there was a first. */
const isOpen = (G, pi, key) => G.won[key] === undefined && (key !== 'second' || (G.won.full !== undefined && G.won.full !== pi));
const earned = (G, pi, key) => isOpen(G, pi, key) && hasPrize(G.tickets[pi], G.marked[pi], key);

/* ---------- rules ---------- */

function callNumber(G, tools) {
  if (!G.bag.length) {
    endGame(G, 'All 90 numbers have been called.');
    return;
  }
  const n = G.bag.pop();
  const phrase = CALLS[n];
  G.called.push(n);
  G.timer = tools.timer((G.rules && G.rules.pace) || 6);
  G.msg = phrase ? `${phrase}: ${n}` : `Number ${n}`;
  tools.step({ speak: phrase ? `${phrase}, ${n}` : `Number ${n}`, sound: 'card' });
  G.players.forEach((player, pi) => {
    if (player.cpu && G.tickets[pi].includes(n)) G.marked[pi].push(n);
  });
  planClaims(G, tools);
}

function mark(G, pi, n, tools) {
  if (!G.tickets[pi].includes(n)) return false;
  const marked = G.marked[pi];
  if (marked.includes(n)) {
    G.marked[pi] = marked.filter(other => other !== n);
    return true;
  }
  if (!G.called.includes(n)) return false;
  marked.push(n);
  tools.step({ sound: 'card', only: pi });
  return true;
}

function claim(G, pi, key, tools) {
  const prize = prizesIn(G).find(({ key: other }) => other === key);
  if (!prize) return false;
  const { id, name } = G.players[pi];
  if (G.won[key] !== undefined) return `${prize.label} has already gone to ${nameOf(G, G.won[key])}`;
  if (!isOpen(G, pi, key)) return false;
  tools.race();
  if (!earned(G, pi, key)) {
    tools.step({ big: 'BOGEY!', mood: 'bad', text: `${name}'s ${prize.label} claim doesn't add up`, color: RED, ids: [id] });
    G.msg = `Bogey! ${name} claimed ${prize.label} too early.`;
    moment(G, pi, 'Bogey!');
    return true;
  }
  G.won[key] = pi;
  G.points[pi] += prize.worth;
  tools.step({ big: prize.label.toUpperCase() + '!', mood: 'good', text: `${name} wins ${prize.label}`, color: colourOf(G, pi), ids: [id], win: key === 'full' || key === 'second' });
  G.msg = `${name} wins ${prize.label}!`;
  moment(G, pi, `${prize.label}!`);
  if (key === 'second' || (key === 'full' && !prizesIn(G).some(other => other.key === 'second'))) endGame(G, `${name} got ${prize.label}.`);
  return true;
}

function endGame(G, text) {
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.points[b] - G.points[a] || G.marked[b].length - G.marked[a].length);
  const [leader] = order;
  const prizesOf = pi => prizesIn(G).filter(({ key }) => G.won[key] === pi).map(({ label }) => label).join(', ');
  G.msg = text;
  G.claims = [];
  finish(G, order, G.points[leader] ? winsText(nameOf(G, leader)) : 'Game over', pi => prizesOf(pi) || 'No prizes');
}

/* ---------- CPU players ---------- */

const waitingFor = (G, seat, key) => G.claims.some(planned => planned.seat === seat && planned.key === key);

function planClaims(G, tools) {
  G.players.forEach((player, seat) => {
    if (!player.cpu) return;
    for (const { key } of prizesIn(G)) {
      if (waitingFor(G, seat, key) || !earned(G, seat, key)) continue;
      G.claims.push({ seat, key, at: tools.later((1200 + tools.below(2500)) * tools.pace) });
    }
  });
  G.claims.sort((a, b) => a.at - b.at);
}

function cpuClaim(G, tools) {
  const { seat, key } = G.claims.shift();
  if (G.players[seat].cpu && isOpen(G, seat, key)) claim(G, seat, key, tools);
}

/* ---------- what a player sees ---------- */

function claimButtons(G, seat) {
  if (G.over) return [];
  return prizesIn(G).filter(({ key }) => isOpen(G, seat, key)).map(({ key, label, short }) => ({
    label: `Claim ${label}`,
    short: short || label,
    shape: shapeOf(G.tickets[seat], G.marked[seat], key),
    alt: !earned(G, seat, key),
    act: { a: 'claim', prize: key }
  }));
}

function prizesWon(G) {
  return prizesIn(G).filter(({ key }) => G.won[key] !== undefined).map(({ key, label }) => {
    const winner = G.won[key];
    return { key, label, sub: nameOf(G, winner), color: colourOf(G, winner), buttons: [] };
  });
}

function promptFor(G) {
  const last = lastCall(G);
  if (!last) return 'Waiting for the first number';
  return `Last number: ${last}${CALLS[last] ? ` · ${CALLS[last]}` : ''}`;
}

/* ---------- the engine ---------- */

export const engine = {
  options: [
    { key: 'pace', label: 'Calling speed', sub: 'Seconds between numbers', choices: [['9 seconds', 9], ['6 seconds', 6], ['4 seconds', 4]], value: 6 },
    { key: 'prizes', label: 'Prizes', sub: 'Full House is always one of them', many: true, choices: CHOICES.map(([label], k) => [label, 2 ** k]), value: EVERY_PRIZE }
  ],
  turnOf: G => (G.over ? -1 : 0),
  anytime: () => true,

  setup({ players, level = 2, rules = {} }, tools) {
    const none = value => players.map(() => value);
    const tickets = players.map(() => makeTicket(tools));
    const bag = tools.shuffle(Array.from({ length: 90 }, (_, k) => k + 1));
    tools.step({ sound: 'card' });
    return { players, level, rules, prizes: chosenPrizes(rules.prizes, players.length), turn: 0, over: false, tickets, marked: players.map(() => []), bag, called: [], won: {}, points: none(0), claims: [], timer: tools.timer(FIRST_CALL_S), msg: 'Tickets are out. The first number is coming up!' };
  },

  act(G, seat, { a, n, prize }, tools) {
    if (G.over) return false;
    if (a === 'mark') return mark(G, seat, n, tools);
    return a === 'claim' && claim(G, seat, prize, tools);
  },

  next(G) {
    if (G.over) return null;
    const [planned] = G.claims;
    if (planned && planned.at < G.timer.until) return { kind: 'claim', at: planned.at };
    return { kind: 'call', at: G.timer.until };
  },

  advance(G, { kind }, tools) {
    if (kind === 'claim') cpuClaim(G, tools);
    else callNumber(G, tools);
  },

  view: G => ({ ...G, bag: G.bag.map(() => 0), claims: [] }),

  remote(G, seat) {
    if (!G.players[seat]) return { status: G.msg, prompt: promptFor(G), board: null, buttons: [] };
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: `${G.points[seat]} prize points` },
      turn: false,
      status: '',
      columns: 5,
      prompt: promptFor(G),
      board: { kind: 'ticket', cells: G.tickets[seat], marked: G.marked[seat], called: G.called, last: lastCall(G) || 0 },
      buttons: claimButtons(G, seat),
      lists: [{ tab: 'Prizes won', empty: 'Nobody has won a prize yet', items: prizesWon(G) }]
    };
  }
};
