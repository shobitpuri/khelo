import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf as playerColour } from '../shared/people.js';
import { PLAY_ON_CHOICE, arrives, finalOrder, donePrompt, isDone, placeOf, placeStep } from '../shared/playon.js';

/* Colour Clash without a screen. */

export const COLOURS = { R: 'var(--p-red)', Y: 'var(--p-yellow)', G: 'var(--p-green)', B: 'var(--p-blue)', K: '#1b1b1b' };
export const COLOUR_NAMES = { R: 'Red', Y: 'Yellow', G: 'Green', B: 'Blue' };
const SYMBOLS = { S: '\u00D8', R: '\u21C4', D: '+2', W: '\u2605', F: '+4' };
const VALUE_NAMES = { S: 'Skip', R: 'Reverse', D: 'Draw Two', W: 'Wild', F: 'Wild +4' };
const HAND = 7;
const THINK_MS = 900;
const CATCH_WINDOW_MS = 3200;
const CATCH_CHANCE = [0, 40, 65, 85];
const CALL_CHANCE = [0, 70, 90, 100];

/* ---------- cards ---------- */

const colourOf = id => id[0];
const valueOf = id => id[1];
const isWild = id => colourOf(id) === 'K';
const topCard = G => G.discard[G.discard.length - 1];
const turnOf = G => (G.over ? -1 : G.turn);

function freshDeck(tools) {
  const kinds = ['R', 'Y', 'G', 'B'].flatMap(c => [c + '0', ...[...'123456789SRD'].flatMap(v => [c + v, c + v])]);
  const wilds = Array.from({ length: 4 }, () => ['KW', 'KF']).flat();
  return tools.shuffle([...kinds, ...wilds].map((kind, n) => `${kind}.${n}`));
}

export function clashFace(id) {
  const v = valueOf(id);
  const symbol = SYMBOLS[v] || v;
  return { id, t: symbol, s: symbol, c: '#fff', bg: COLOURS[colourOf(id)], colr: true, wild: v === 'W' || v === 'F', name: clashName(id) };
}

function clashName(id) {
  const v = valueOf(id);
  if (isWild(id)) return VALUE_NAMES[v];
  return `${COLOUR_NAMES[colourOf(id)]} ${VALUE_NAMES[v] || v}`;
}

function points(id) {
  const v = valueOf(id);
  if (isWild(id)) return 50;
  return /[0-9]/.test(v) ? +v : 20;
}

function sortHand(hand) {
  const order = 'RYGBK';
  const values = '0123456789SRDWF';
  hand.sort((a, b) => order.indexOf(colourOf(a)) - order.indexOf(colourOf(b)) || values.indexOf(valueOf(a)) - values.indexOf(valueOf(b)));
}

/* ---------- rules ---------- */

function canPlay(G, id) {
  if (isWild(id)) return true;
  return colourOf(id) === G.color || valueOf(id) === valueOf(topCard(G));
}

const playing = G => G.players.filter((_, seat) => !isDone(G, seat)).length;

/* Goes round past everybody who is done. */
function nextSeat(G, from, steps = 1) {
  const n = G.players.length;
  let seat = from;
  for (let left = steps; left > 0; left--) {
    do {
      seat = (seat + G.dir + n) % n;
    } while (isDone(G, seat));
  }
  return seat;
}

const penalty = G => (G.rules && G.rules.catch !== undefined ? G.rules.catch : 2);

function drawCards(G, pi, count, tools) {
  const got = [];
  while (got.length < count) {
    if (!G.deck.length) {
      const top = G.discard.pop();
      G.deck = tools.shuffle(G.discard);
      G.discard = [top];
    }
    if (!G.deck.length) break;
    got.push(G.deck.pop());
  }
  G.hands[pi].push(...got);
  sortHand(G.hands[pi]);
  /* Whoever draws has to call again. */
  delete G.called[pi];
  return got;
}

function protect(G) {
  G.exposed = null;
  G.hunt = null;
}

/* What a card does beyond its colour: who plays next, and what to say. */
function effectOf(G, pi, id, tools) {
  const kind = valueOf(id);
  const next = nextSeat(G, pi);
  if (kind === 'R') {
    G.dir = -G.dir;
    return { skip: playing(G) === 2 ? 2 : 1, text: ' Direction reversed!' };
  }
  if (kind === 'S') {
    moment(G, next, 'Skip', 'bad');
    return { skip: 2, text: ` ${G.players[next].name} is skipped.` };
  }
  if (kind !== 'D' && kind !== 'F') return { skip: 1, text: '' };
  const count = kind === 'D' ? 2 : 4;
  const victim = G.players[next];
  drawCards(G, next, count, tools);
  moment(G, next, `+${count}`);
  tools.step({ big: `+${count}!`, mood: 'bad', text: `${victim.name} draws ${count}`, color: COLOURS[G.color], ids: [victim.id] });
  return { skip: 2, text: ` ${victim.name} draws ${count}!` };
}

function play(G, pi, { id, color, call }, tools) {
  const hand = G.hands[pi];
  const at = hand.indexOf(id);
  if (at < 0 || !canPlay(G, id)) return false;
  if (G.drawn && G.drawn !== id) return false;
  if (isWild(id) && !COLOUR_NAMES[color]) return false;
  if (call && G.players[pi].cpu && hand.length === 2) G.called[pi] = true;
  hand.splice(at, 1);
  G.discard.push(id);
  if (G.exposed !== pi) protect(G);
  G.color = isWild(id) ? color : colourOf(id);
  G.drawn = null;
  tools.step({ sound: 'card' });
  const { name } = G.players[pi];
  const { skip, text } = effectOf(G, pi, id, tools);
  if (!hand.length) {
    outOfCards(G, pi, skip, text, tools);
    return true;
  }
  if (hand.length === 1 && penalty(G)) {
    if (G.called[pi]) announce(G, pi, tools);
    else expose(G, pi);
  }
  G.turn = nextSeat(G, pi, skip);
  const chose = isWild(id) ? ` and chose ${COLOUR_NAMES[color]}` : '';
  G.msg = `${name} played ${clashName(id)}${chose}.${text} ${G.players[G.turn].name}'s turn.`;
  return true;
}

function outOfCards(G, pi, skip, text, tools) {
  const { name } = G.players[pi];
  if (!arrives(G, pi)) {
    win(G, G.ranks[0], tools);
    return;
  }
  protect(G);
  tools.step(placeStep(G, pi, `${name} is out of cards`, playerColour(G, pi)));
  G.turn = nextSeat(G, pi, skip);
  G.msg = `${name} is out of cards: ${placeOf(G, pi)}!${text} ${G.players[G.turn].name}'s turn.`;
}

function win(G, pi, tools) {
  G.hands.flat().forEach(tools.known);
  const { id, name } = G.players[pi];
  const left = seat => G.hands[seat].reduce((sum, card) => sum + points(card), 0);
  G.msg = G.ranks.length > 1 ? winsText(name) : `${name} played their last card and wins!`;
  tools.step({ big: 'WINNER!', text: `${name} wins Colour Clash`, color: playerColour(G, pi), ids: [id], win: true });
  const order = finalOrder(G, (a, b) => left(a) - left(b));
  finish(G, order, winsText(name), seat => (G.hands[seat].length ? `${G.hands[seat].length} cards left` : 'Out of cards'));
}

function draw(G, pi, tools) {
  if (G.drawn) return false;
  if (G.exposed !== pi) protect(G);
  const [id] = drawCards(G, pi, 1, tools);
  const { name } = G.players[pi];
  tools.step({ sound: 'card' });
  if (id !== undefined && canPlay(G, tools.known(id))) {
    G.drawn = id;
    G.msg = `${name} drew a card that fits.`;
    return true;
  }
  G.turn = nextSeat(G, pi);
  G.msg = `${name} drew a card. ${G.players[G.turn].name}'s turn.`;
  return true;
}

function keep(G, pi) {
  if (!G.drawn) return false;
  G.drawn = null;
  G.turn = nextSeat(G, pi);
  G.msg = `${G.players[pi].name} kept the card. ${G.players[G.turn].name}'s turn.`;
  return true;
}

/* ---------- the last card ---------- */

function expose(G, pi) {
  G.exposed = pi;
  G.hunt = null;
}

function announce(G, pi, tools) {
  const { id, name } = G.players[pi];
  tools.step({ big: 'LAST CARD!', mood: 'good', text: `${name} called it: one card left`, color: playerColour(G, pi), ids: [id] });
  moment(G, pi, 'Last card!');
}

function callLastCard(G, pi, tools) {
  const { length } = G.hands[pi];
  const early = turnOf(G) === pi && length === 2;
  const late = G.exposed === pi && length === 1;
  if (!early && !late) return false;
  G.called[pi] = true;
  if (late) {
    protect(G);
    announce(G, pi, tools);
  } else {
    tools.step({ toast: `${G.players[pi].name} is ready to call last card` });
  }
  return true;
}

function catchLastCard(G, catcher, tools) {
  const pi = G.exposed;
  if (pi === null || catcher === pi || isDone(G, catcher)) return false;
  const count = penalty(G);
  const caught = G.players[pi];
  const { id, name } = G.players[catcher];
  protect(G);
  drawCards(G, pi, count, tools);
  delete G.called[pi];
  tools.step({ big: 'CAUGHT!', mood: 'bad', text: `${name} caught ${caught.name}: draw ${count}`, color: playerColour(G, catcher), ids: [caught.id, id] });
  G.msg = `${name} caught ${caught.name} not calling last card! ${caught.name} draws ${count}.`;
  moment(G, pi, 'Caught!');
  return true;
}

/* Which CPU player notices first, if any. */
function plan(G, tools) {
  const lucky = chances => tools.below(100) < chances[G.level];
  const hunters = G.players.flatMap((player, seat) => {
    if (!player.cpu || isDone(G, seat)) return [];
    if (seat === G.exposed) return lucky(CALL_CHANCE) ? [{ seat, a: 'call', wait: 400 + tools.below(800) }] : [];
    return lucky(CATCH_CHANCE) ? [{ seat, a: 'catch', wait: 700 + tools.below(1800) }] : [];
  });
  G.hunt = hunters.sort((a, b) => a.wait - b.wait)[0] || false;
}

/* ---------- CPU players ---------- */

function favouriteColour(hand) {
  const counts = { R: 0, Y: 0, G: 0, B: 0 };
  hand.filter(id => !isWild(id)).forEach(id => { counts[colourOf(id)] += 1; });
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
}

function worth(G, pi, id) {
  const hand = G.hands[pi];
  let score = points(id) / 10;
  if (isWild(id)) score -= G.level === 3 && hand.length > 2 ? 30 : 10;
  if ('SRDF'.includes(valueOf(id))) score += G.hands[nextSeat(G, pi)].length <= 2 ? 40 : 5;
  if (!isWild(id) && colourOf(id) === favouriteColour(hand)) score += 8;
  return score;
}

function think(G, pi) {
  const hand = G.hands[pi];
  const call = Math.random() * 100 < CALL_CHANCE[G.level];
  const playable = (G.drawn ? [G.drawn] : hand).filter(id => canPlay(G, id));
  if (!playable.length) return { a: 'draw' };
  const id = G.level === 1
    ? playable[Math.floor(Math.random() * playable.length)]
    : playable.sort((a, b) => worth(G, pi, b) - worth(G, pi, a))[0];
  return { a: 'play', id, call, color: isWild(id) ? favouriteColour(hand.filter(other => other !== id)) : undefined };
}

/* ---------- what a player sees ---------- */

function cardFor(G, id, mine) {
  const fits = mine && canPlay(G, id) && (!G.drawn || G.drawn === id);
  const plain = { label: `Play ${clashName(id)}`, act: { a: 'play', id } };
  const wild = Object.keys(COLOUR_NAMES).map(color => ({ label: `Play, choose ${COLOUR_NAMES[color]}`, short: COLOUR_NAMES[color], paint: COLOURS[color], act: { a: 'play', id, color } }));
  return { ...clashFace(id), off: !fits, moves: !fits ? [] : isWild(id) ? wild : [plain] };
}

function lastCardAsk(G, seat) {
  if (G.exposed === null || G.over || isDone(G, seat)) return undefined;
  if (G.exposed === seat) return { title: 'You have one card left!', text: 'Call it before someone catches you.', buttons: [{ label: 'Last card!', warn: true, act: { a: 'call' } }] };
  const { name } = G.players[G.exposed];
  return { title: `${name} didn't call last card!`, text: `Catch them and they draw ${penalty(G)}.`, buttons: [{ label: `Catch ${name}!`, warn: true, act: { a: 'catch' } }] };
}

function buttonsFor(G, seat) {
  const buttons = [];
  if (penalty(G) && G.hands[seat].length === 2 && !G.called[seat]) buttons.push({ label: 'Last card!', warn: true, act: { a: 'call' } });
  if (G.drawn) buttons.push({ label: 'Keep it', alt: true, act: { a: 'keep' } });
  else buttons.push({ label: 'Draw a card', alt: true, act: { a: 'draw' } });
  return buttons;
}

/* ---------- the engine ---------- */

export const engine = {
  turnOf,
  options: [{ key: 'catch', label: 'Forgot "Last card!"', sub: 'Cards to draw when caught', choices: [['Off', 0], ['2 cards', 2], ['4 cards', 4]], value: 2 }, PLAY_ON_CHOICE],
  anytime: ({ a }) => a === 'call' || a === 'catch',

  setup({ players, level = 2, rules = {} }, tools) {
    const deck = freshDeck(tools);
    const hands = players.map(() => deck.splice(0, HAND));
    hands.forEach(sortHand);
    const discard = deck.splice(deck.findIndex(id => /[0-9]/.test(valueOf(id))), 1);
    tools.step({ sound: 'card' });
    return { players, level, rules, turn: 0, over: false, ranks: [], deck, hands, discard, color: colourOf(discard[0]), dir: 1, drawn: null, called: {}, exposed: null, hunt: null, msg: `${players[0].name} goes first.` };
  },

  act(G, seat, action, tools) {
    if (G.over) return false;
    if (action.a === 'call') return callLastCard(G, seat, tools);
    if (action.a === 'catch') return catchLastCard(G, seat, tools);
    if (G.turn !== seat) return false;
    if (action.a === 'play') return play(G, seat, action, tools);
    if (action.a === 'draw') return draw(G, seat, tools);
    return action.a === 'keep' && keep(G, seat);
  },

  next(G) {
    if (G.over) return null;
    const open = G.exposed !== null;
    if (open && G.hunt === null && G.players.some(player => player.cpu)) return { kind: 'plan', wait: 0 };
    if (open && G.hunt) return { kind: 'hunt', wait: G.hunt.wait };
    if (!G.players[G.turn].cpu) return null;
    return { kind: 'cpu', seat: G.turn, wait: THINK_MS, least: open ? CATCH_WINDOW_MS : 0 };
  },

  advance(G, { kind }, tools) {
    if (kind === 'plan') {
      plan(G, tools);
      return;
    }
    const { seat, a } = G.hunt;
    if (a === 'call') callLastCard(G, seat, tools);
    else catchLastCard(G, seat, tools);
  },

  think,

  view(G, seat) {
    const blank = cards => cards.map(() => '');
    const hands = G.hands.map((hand, owner) => (owner === seat || G.over ? hand : blank(hand)));
    return { ...G, deck: blank(G.deck), hands, drawn: G.turn === seat ? G.drawn : null, hunt: null };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: { kind: 'cards', table: tableOf(G) }, buttons: [] };
    const turn = turnOf(G) === seat && !G.players[seat].cpu && !busy;
    const prompt = G.drawn ? 'You drew a card that fits. Play it or keep it.' : 'Your turn: play a card or draw';
    return {
      me: { name: G.players[seat].name, color: playerColour(G, seat), sub: placeOf(G, seat) || `${G.hands[seat].length} cards` },
      turn,
      status: G.msg,
      prompt: turn ? prompt : donePrompt(G, seat),
      ask: lastCardAsk(G, seat),
      board: { kind: 'cards', table: tableOf(G), hand: { pick: 'one', quick: true, cards: G.hands[seat].map(id => cardFor(G, id, turn)) } },
      buttons: turn ? buttonsFor(G, seat) : []
    };
  }
};

const tableOf = G => [{ title: `Colour: ${COLOUR_NAMES[G.color]}`, glow: COLOURS[G.color], cards: [clashFace(topCard(G))] }];
