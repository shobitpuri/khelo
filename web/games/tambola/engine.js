import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { hasPrize, makeTicket } from './ticket.js';

/* Tambola without a screen. */

const FIRST_CALL_S = 2.5;
const RED = 'var(--p-red)';

export const PRIZES = [
  { key: 'early', label: 'Early Five', worth: 1 },
  { key: 'top', label: 'Top Line', worth: 1 },
  { key: 'middle', label: 'Middle Line', worth: 1 },
  { key: 'bottom', label: 'Bottom Line', worth: 1 },
  { key: 'full', label: 'Full House', worth: 2 }
];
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
  const prize = PRIZES.find(({ key: other }) => other === key);
  if (!prize) return false;
  const { id, name } = G.players[pi];
  if (G.won[key] !== undefined) return `${prize.label} has already gone to ${nameOf(G, G.won[key])}`;
  tools.race();
  if (!hasPrize(G.tickets[pi], G.marked[pi], key)) {
    tools.step({ big: 'BOGEY!', mood: 'bad', text: `${name}'s ${prize.label} claim doesn't add up`, color: RED, ids: [id] });
    G.msg = `Bogey! ${name} claimed ${prize.label} too early.`;
    moment(G, pi, 'Bogey!');
    return true;
  }
  G.won[key] = pi;
  G.points[pi] += prize.worth;
  tools.step({ big: prize.label.toUpperCase() + '!', mood: 'good', text: `${name} wins ${prize.label}`, color: colourOf(G, pi), ids: [id], win: key === 'full' });
  G.msg = `${name} wins ${prize.label}!`;
  moment(G, pi, `${prize.label}!`);
  if (key === 'full') endGame(G, `${name} got Full House.`);
  return true;
}

function endGame(G, text) {
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.points[b] - G.points[a] || G.marked[b].length - G.marked[a].length);
  const [leader] = order;
  const prizesOf = pi => PRIZES.filter(({ key }) => G.won[key] === pi).map(({ label }) => label).join(', ');
  G.msg = text;
  G.claims = [];
  finish(G, order, G.points[leader] ? winsText(nameOf(G, leader)) : 'Game over', pi => prizesOf(pi) || 'No prizes');
}

/* ---------- CPU players ---------- */

const waitingFor = (G, seat, key) => G.claims.some(planned => planned.seat === seat && planned.key === key);

function planClaims(G, tools) {
  G.players.forEach((player, seat) => {
    if (!player.cpu) return;
    for (const { key } of PRIZES) {
      if (G.won[key] !== undefined || waitingFor(G, seat, key) || !hasPrize(G.tickets[seat], G.marked[seat], key)) continue;
      G.claims.push({ seat, key, at: tools.later((1200 + tools.below(2500)) * tools.pace) });
    }
  });
  G.claims.sort((a, b) => a.at - b.at);
}

function cpuClaim(G, tools) {
  const { seat, key } = G.claims.shift();
  if (G.players[seat].cpu && G.won[key] === undefined) claim(G, seat, key, tools);
}

/* ---------- what a player sees ---------- */

function claimButtons(G, seat) {
  if (G.over) return [];
  return PRIZES.filter(({ key }) => G.won[key] === undefined).map(({ key, label }) => ({
    label: `Claim ${label}`,
    alt: !hasPrize(G.tickets[seat], G.marked[seat], key),
    act: { a: 'claim', prize: key }
  }));
}

function prizesWon(G) {
  return PRIZES.filter(({ key }) => G.won[key] !== undefined).map(({ key, label }) => {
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
  options: [{ key: 'pace', label: 'Calling speed', sub: 'Seconds between numbers', choices: [['9 seconds', 9], ['6 seconds', 6], ['4 seconds', 4]], value: 6 }],
  turnOf: G => (G.over ? -1 : 0),
  anytime: () => true,

  setup({ players, level = 2, rules = {} }, tools) {
    const none = value => players.map(() => value);
    const tickets = players.map(() => makeTicket(tools));
    const bag = tools.shuffle(Array.from({ length: 90 }, (_, k) => k + 1));
    tools.step({ sound: 'card' });
    return { players, level, rules, turn: 0, over: false, tickets, marked: players.map(() => []), bag, called: [], won: {}, points: none(0), claims: [], timer: tools.timer(FIRST_CALL_S), msg: 'Tickets are out. The first number is coming up!' };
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
      columns: 2,
      prompt: promptFor(G),
      board: { kind: 'ticket', cells: G.tickets[seat], marked: G.marked[seat], called: G.called, last: lastCall(G) || 0 },
      buttons: claimButtons(G, seat),
      lists: [{ tab: 'Prizes won', empty: 'Nobody has won a prize yet', items: prizesWon(G) }]
    };
  }
};
