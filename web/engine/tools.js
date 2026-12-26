/* What an engine may use besides its state: chance, time, and steps to show. */

export class Unsure extends Error {}

function randomUnit() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

export const copy = value => structuredClone(value);

export function createTools(random = randomUnit, { now = Date.now(), pace = 1 } = {}) {
  const steps = [];
  const later = ms => now + lengthOf(steps) + ms;
  const below = n => Math.floor(random() * n);

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = below(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  return {
    steps,
    random,
    below,
    shuffle,
    pace,
    later,
    timer: seconds => ({ until: later(seconds * 1000), total: seconds }),
    known: card => card,
    race() {},
    step(step) { steps.push(copy(step)); }
  };
}

/* For guessing my own move: stops as soon as chance is needed. */
export function createSureTools(time) {
  const unsure = () => { throw new Unsure(); };
  return { ...createTools(unsure, time), known: card => card || unsure(), race: unsure };
}

export const lengthOf = steps => steps.reduce((sum, step) => sum + (step.ms || 0), 0);
