import { finish, winsText } from './ending.js';
import { colourOf } from './people.js';
import { chips } from './pots.js';

/* What Poker and Teen Patti share. No screen here. */

/* The next seat that fits, one way round the table or the other. */
export function seatAfter(G, from, fits, step = 1) {
  const n = G.players.length;
  for (let k = 1; k <= n; k++) {
    const seat = (from + step * k + n) % n;
    if (fits(G, seat)) return seat;
  }
  return -1;
}

export const handsIn = G => (G.rules && G.rules.hands !== undefined ? G.rules.hands : 10);

export function isLastHand(G) {
  const playing = G.out.filter(out => !out).length;
  const everyoneIsCpu = G.players.every(player => player.cpu);
  const personLeft = everyoneIsCpu || G.players.some((player, pi) => !player.cpu && !G.out[pi]);
  const allPlayed = handsIn(G) > 0 && G.round >= handsIn(G);
  return playing < 2 || !personLeft || allPlayed;
}

export function tellWinner(G, tools) {
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.chips[b] - G.chips[a]);
  const [first, second] = order;
  const { id, name } = G.players[first];
  const tie = G.chips[first] === G.chips[second];
  G.msg = tie ? 'It\u2019s a tie at the top.' : `${name} finished with the most chips.`;
  if (!tie) tools.step({ big: 'WINNER!', text: `${name} wins with ${chips(G.chips[first])} chips`, color: colourOf(G, first), ids: [id], win: true });
  finish(G, order, tie ? 'It\u2019s a tie!' : winsText(name), pi => `${chips(G.chips[pi])} chips`);
}
