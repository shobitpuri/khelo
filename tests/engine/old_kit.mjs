/* Stands in for the kit of 3.3.1, so its games can be played in Node: no screen, chance and time from the test. */

export const world = { random: Math.random, now: 0, waiting: [], events: [], game: null, spec: null };

const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_SYMBOL = { S: '\u2660\uFE0E', H: '\u2665\uFE0E', D: '\u2666\uFE0E', C: '\u2663\uFE0E' };
const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const COLOURS = ['#e03a3e', '#1e9e57', '#f5b800', '#2563e0', '#8b45c7', '#f0781e', '#0b7285', '#d6467f', '#5c940d', '#8d5a3b', '#3fa7dd', '#495057'];
const suitOf = id => id[0];
const rankOf = id => Number(id.slice(1));
const rankText = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
const randomInt = n => Math.floor(world.random() * n);

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function stdFace(id) {
  const red = suitOf(id) === 'H' || suitOf(id) === 'D';
  return { id, t: rankText(rankOf(id)), s: SUIT_SYMBOL[suitOf(id)], c: red ? '#d32f2f' : '#1b1b1b', bg: '#fffdf7' };
}

export function createKit(root, ctx, spec) {
  world.spec = spec;
  const nothing = () => {};
  const G = () => world.game;
  const sfx = Object.fromEntries(['card', 'deal', 'good', 'bad', 'chip', 'tap', 'pencil', 'nope', 'win'].map(name => [name, nothing]));
  return {
    REDUCED: false, SUITS, SUIT_SYMBOL, SUIT_NAME, sfx, suitOf, rankOf, rankText, stdFace, randomInt, shuffle, game: G,
    esc: String, face: nothing, render: nothing, save: nothing, scheduleCpu: nothing, matchHtml: nothing,
    toast: nothing,
    ordinal: n => n + (['th', 'st', 'nd', 'rd'][n] || 'th'),
    winsText: name => (name === 'You' ? 'You win!' : `${name} wins!`),
    cardName: id => rankText(rankOf(id)) + SUIT_SYMBOL[suitOf(id)],
    fullDeck: () => SUITS.flatMap(s => Array.from({ length: 13 }, (_, k) => s + (k + 1))),
    colorOf: pi => COLOURS[pi],
    say(text) { G().msg = text; },
    moment(pi, text, sound = '') { G().moment = { n: ((G().moment && G().moment.n) || 0) + 1, pi, text, sound }; },
    finish(order, title, notes) { Object.assign(G(), { over: true, podium: order.map(pi => ({ pi, note: notes ? notes(pi) : '' })), overTitle: title }); }
  };
}
