/* Lets everything that was waiting have its turn. */
export function breath() {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });
}

/* The time of one scene. It only moves when told to, so a scene can run, stand still or hurry to a moment. */
export function createClock() {
  const waiting = new Set();
  let now = 0;

  function wait(ms) {
    return new Promise(resolve => { waiting.add({ at: now + ms, resolve }); });
  }

  const earliest = () => [...waiting].reduce((first, one) => (first && first.at <= one.at ? first : one), null);

  /* In order, one by one, so the end is the same at any speed. */
  async function goTo(time) {
    for (let next = earliest(); next && next.at <= time; next = earliest()) {
      waiting.delete(next);
      now = Math.max(now, next.at);
      next.resolve();
      await breath();
    }
    now = Math.max(now, time);
  }

  async function toTheEnd() {
    for (let next = earliest(); next; next = earliest()) await goTo(next.at);
    return now;
  }

  /* What still waits, waits forever: the scene is over. */
  const stop = () => waiting.clear();

  return { wait, goTo, toTheEnd, stop, now: () => now };
}

/* Which scene a moment of the film is in, and how far into it. */
export function placeAt(lengths, time) {
  let start = 0;
  for (let k = 0; k < lengths.length - 1; k++) {
    if (time < start + lengths[k]) return { k, into: time - start };
    start += lengths[k];
  }
  return { k: lengths.length - 1, into: Math.min(time - start, lengths.at(-1)) };
}

export const startOf = (lengths, k) => lengths.slice(0, k).reduce((sum, length) => sum + length, 0);

export function clockText(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
