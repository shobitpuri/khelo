import { Unsure, copy, createSureTools } from './tools.js';

/*
 * What one screen does with a game: show every step in order, at its own pace,
 * and show my own certain moves before the server has answered.
 */

const CALM = 350;
const FASTEST = 2.6;
const LONG_AGO = 20000;
const STILL_MEANT = 900;

const wait = ms => new Promise(done => setTimeout(done, ms));

export const tempoFor = late => (late < CALM ? 1 : Math.min(FASTEST, 1.25 + (late - CALM) / 2500));

/* Whatever else on the page wants to know what is shown. */
export function showAnd(window, ctx) {
  return (G, before) => {
    window.show(G, before);
    if (ctx.follow) ctx.follow(G);
  };
}

export function createScreen({ engine, seatOf, send = null, direct = null, show, play, expect = () => {}, announce = () => {}, onTempo = () => {}, hidden = () => false, clock = Date.now }) {
  let G = null;
  let truth = null;
  let queue = [];
  let running = false;
  let waitingFor = [];
  let early = null;
  let rush = () => {};

  const unanswered = () => waitingFor.some(tap => !tap.shown);
  const busy = () => running || queue.length > 0 || unanswered();

  function put(view) {
    const before = G;
    G = copy(view);
    show(G, before);
  }

  /* A soft step may be cut short by the next tap. */
  function rushable(step, showing) {
    if (!step.soft) return showing;
    return Promise.race([showing, new Promise(done => { rush = done; })]);
  }

  async function showStep(step, tempo) {
    if (step.big || step.sound || step.toast || step.speak) announce(step);
    if (step.t) await rushable(step, play(step, G));
    else if (step.ms) await wait(step.ms / tempo);
    if (!step.set) return;
    Object.assign(G, copy(step.set));
    show(G, G);
  }

  async function run() {
    if (running) return;
    running = true;
    while (queue.length) {
      const { view, steps, arrived, hurry = 1 } = queue.shift();
      const late = Date.now() - arrived;
      const skip = !G || hidden() || late > LONG_AGO;
      const tempo = Math.max(hurry, tempoFor(late));
      onTempo(tempo);
      for (const step of skip ? [] : steps) {
        const showing = showStep(step, tempo);
        if (step.t || step.ms) await showing.catch(() => {});
      }
      onTempo(1);
      if (!queue.length) running = false;
      put(view);
    }
    running = false;
    const tap = early;
    early = null;
    if (tap && Date.now() - tap.at < STILL_MEANT) act(tap.action);
  }

  function receive({ view, steps = [], mine = 0, fresh = false, hurry = 1 }) {
    const known = waitingFor.find(tap => tap.n === mine);
    waitingFor = waitingFor.filter(tap => tap.n > mine);
    truth = view;
    if (fresh) queue = [];
    const later = waitingFor.some(tap => tap.shown);
    if (known && known.shown && later) return;
    queue.push({ view, steps: known && known.shown ? [] : steps, hurry, arrived: Date.now() });
    run();
  }

  function guess(seat, action) {
    const draft = copy(G);
    const tools = createSureTools({ now: clock() });
    try {
      const result = engine.act(draft, seat, action, tools);
      if (typeof result === 'string') announce({ toast: result });
      return result === true ? { view: draft, steps: tools.steps } : null;
    } catch (error) {
      if (error instanceof Unsure) return 'unsure';
      throw error;
    }
  }

  function act(action) {
    if (!G || G.over) return false;
    if (busy() && !(engine.anytime && engine.anytime(action))) {
      if (unanswered()) return false;
      early = { action, at: Date.now() };
      rush();
      return true;
    }
    const seat = seatOf(truth);
    if (seat < 0) return false;
    const guessed = guess(seat, action);
    if (!guessed) return false;
    if (direct) return direct(seat, action);
    const mine = waitingFor.length ? waitingFor[waitingFor.length - 1].n : 0;
    const n = send(action, { at: truth.at, mine });
    const sure = guessed !== 'unsure';
    if (!n) return true;
    waitingFor.push({ n, shown: sure });
    if (!sure) {
      expect(action);
      show(G, G);
      return true;
    }
    queue.push({ ...guessed, arrived: Date.now() });
    run();
    return true;
  }

  return {
    get game() { return G; },
    busy,
    act,
    receive,
    refused(n) {
      if (!waitingFor.some(tap => tap.n === n)) return;
      waitingFor = [];
      if (truth) receive({ view: truth });
    }
  };
}
