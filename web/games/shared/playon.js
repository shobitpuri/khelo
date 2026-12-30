import { ordinal } from './ending.js';

/* The first one is done, and the others play on for the next places. Until then a game keeps who is done in G.ranks. */

export const PLAY_ON = { key: 'playOn', label: 'Play on after the winner', sub: 'For 2nd and 3rd place', value: true };
export const PLAY_ON_CHOICE = { key: 'playOn', label: 'After the winner', sub: 'For 2nd and 3rd place', choices: [['Play on', 1], ['Game over', 0]], value: 1 };

const ranks = G => G.ranks || [];
const wanted = ({ rules }) => !rules || rules.playOn === undefined || !!rules.playOn;
export const isDone = (G, seat) => ranks(G).includes(seat);
export const placeOf = (G, seat) => (wanted(G) && isDone(G, seat) ? `${ordinal(ranks(G).indexOf(seat) + 1)} place` : '');

/* For the remote of somebody who is done. */
export const donePrompt = (G, seat) => (isDone(G, seat) && !G.over ? `You came ${ordinal(ranks(G).indexOf(seat) + 1)}! The others play on.` : '');

/* Gives this seat the next place, and says whether the others play on. CPU players don't, on their own. */
export function arrives(G, seat, canFinish = () => true) {
  G.ranks = [...ranks(G), seat];
  const left = G.players.map((_, other) => other).filter(other => !isDone(G, other) && canFinish(other));
  return wanted(G) && left.length > 1 && left.some(other => !G.players[other].cpu);
}

/* Everybody in order: the ones who are done, then the others by how far they are. */
export function finalOrder(G, closer) {
  const others = G.players.map((_, seat) => seat).filter(seat => !isDone(G, seat));
  return [...ranks(G), ...others.sort(closer)];
}

export function placeStep(G, seat, text, color) {
  return { big: `${placeOf(G, seat).toUpperCase()}!`, mood: 'good', text, color, ids: [G.players[seat].id] };
}
