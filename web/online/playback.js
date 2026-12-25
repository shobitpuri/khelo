import { setTempo } from '../games/shared/tempo.js';

/*
 * Messages from far away arrive unevenly, sometimes in bunches after a freeze.
 * Each one says when it happened on the host, so it is shown at that pace:
 * a small cushion hides uneven delays, and a device that fell behind plays
 * faster until it is level again. Nothing is skipped unless it is hopeless.
 */

const MEMORY = 40;
const LEAST_CUSHION = 40;
const MOST_CUSHION = 600;
const CALM = 350;
const FASTEST = 2.6;
const HOPELESS = 25000;
const LONGEST_PAUSE = 260;

const wait = ms => new Promise(done => setTimeout(done, ms));

/* How far this device's clock is from the host's, and how uneven the way is. */
export function createTiming(now = Date.now) {
  let trips = [];
  return {
    arrived(at) {
      trips = [...trips, now() - at].slice(-MEMORY);
    },
    fastest: () => (trips.length ? Math.min(...trips) : 0),
    cushion() {
      const late = trips.map(trip => trip - Math.min(...trips)).sort((a, b) => a - b);
      const usual = late[Math.floor((late.length - 1) * 0.8)] || 0;
      return Math.min(MOST_CUSHION, Math.max(LEAST_CUSHION, usual));
    }
  };
}

export const tempoFor = late => (late < CALM ? 1 : Math.min(FASTEST, 1.25 + (late - CALM) / 2500));

export function createPlayback({ play, apply, announce, timing = createTiming(), hidden = () => document.hidden, now = Date.now, onTempo = () => {} }) {
  let waiting = [];
  let running = false;
  let shownAt = 0;
  let happenedAt = 0;
  let impatient = false;

  const lateness = step => now() - (step.at + timing.fastest() + timing.cushion());

  function skipToPresent() {
    const last = waiting.findLastIndex(step => 'state' in step);
    if (last > 0) waiting = waiting.slice(last);
  }

  function pauseBefore(step) {
    const late = lateness(step);
    if (impatient || !step.at) return 0;
    if (late < 0) return -late;
    if (!happenedAt || late < CALM) return 0;
    const gap = Math.min(LONGEST_PAUSE, (step.at - happenedAt) / tempoFor(late));
    return Math.max(0, shownAt + gap - now());
  }

  function changeTempo(tempo) {
    setTempo(tempo);
    onTempo(tempo);
  }

  async function show(step) {
    shownAt = now();
    happenedAt = step.at || 0;
    if ('state' in step) {
      apply(step.state);
      return;
    }
    if (hidden()) return;
    if ('event' in step) {
      announce(step.event);
      return;
    }
    changeTempo(step.at ? tempoFor(lateness(step)) : 1);
    await play(step.move).catch(() => {});
    changeTempo(1);
  }

  async function run() {
    if (running) return;
    running = true;
    while (waiting.length) {
      if (hidden() || (waiting[0].at && lateness(waiting[0]) > HOPELESS)) skipToPresent();
      const pause = pauseBefore(waiting[0]);
      if (pause > 0) await wait(pause);
      if (!waiting.length) break;
      await show(waiting.shift());
    }
    impatient = false;
    running = false;
  }

  function add(step) {
    waiting.push(step);
    run();
  }

  function state(next, at = 0) {
    const last = waiting[waiting.length - 1];
    const sameMoment = last && 'state' in last && (!at || at - last.at < 40);
    if (sameMoment) Object.assign(last, { state: next, at });
    else add({ state: next, at });
  }

  return {
    move: (move, at = 0) => add({ move, at }),
    event: (event, at = 0) => add({ event, at }),
    state,
    /* You just acted: show the answer the moment it comes. */
    hurry() { impatient = true; },
    clear() { waiting = []; }
  };
}
