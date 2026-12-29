/* How fast CPU players are: how long they think, and how fast their moves are shown. */

export const SPEEDS = {
  slow: { label: 'Normal', pace: 2.2, hurry: 1 },
  fast: { label: 'Quick', pace: 1, hurry: 1 },
  turbo: { label: 'Turbo', pace: 0.35, hurry: 2 }
};

export const isSpeed = speed => Object.hasOwn(SPEEDS, speed);

export function nextSpeed(speed) {
  const names = Object.keys(SPEEDS);
  return names[(names.indexOf(speed) + 1) % names.length];
}

export const hasCpus = G => !!G && !G.over && G.players.some(player => player.cpu);
