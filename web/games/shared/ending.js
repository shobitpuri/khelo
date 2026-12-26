/* How a card table game ends, and its best moments. No screen here. */

export const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
export const winsText = name => (name === 'You' ? 'You win!' : `${name} wins!`);

export function finish(G, order, title, note = () => '') {
  G.over = true;
  G.podium = order.map(pi => ({ pi, note: note(pi) }));
  G.overTitle = title;
}

/* Stamped on a player's seat, on every screen. */
export function moment(G, pi, text, sound = '') {
  G.moment = { n: ((G.moment && G.moment.n) || 0) + 1, pi, text, sound };
}
