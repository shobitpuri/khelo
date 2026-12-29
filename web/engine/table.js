import { copy, createTools, lengthOf } from './tools.js';

/* Runs one game: on the server for a room, in the browser for one screen. */

const REMEMBER = 40;

export function createTable({ engine, state = null, pace = () => 1, hurry = () => 1, think, random, onChange }) {
  let G = state;
  let by = [];
  let shownUntil = 0;
  let timer = 0;
  let stopped = false;
  let stoppedAt = 0;

  const newTools = () => createTools(random, { now: Math.max(Date.now(), shownUntil), pace: pace() });

  /* Moves of CPU players may be shown faster. */
  function hurryNow() {
    const seat = engine.turnOf(G);
    return seat >= 0 && G.players[seat] && G.players[seat].cpu ? hurry() : 1;
  }

  function change(work, cause = {}) {
    const faster = hurryNow();
    const draft = copy(G);
    const tools = newTools();
    if (work(draft, tools) === false) return false;
    draft.at = (G.at || 0) + 1;
    G = draft;
    by = [...by, { at: G.at, ...cause }].slice(-REMEMBER);
    shownUntil = Math.max(Date.now(), shownUntil) + lengthOf(tools.steps) / faster;
    onChange({ G, steps: tools.steps, hurry: faster, ...cause });
    plan();
    return true;
  }

  function onlyMineSince({ at, mine }, seat) {
    if (at === G.at) return true;
    const since = by.filter(entry => entry.at > at);
    return since.length === G.at - at && since.every(entry => entry.seat === seat && entry.n <= mine);
  }

  function act(seat, action, meant = null) {
    if (!G || !action || seat < 0 || G.players[seat].cpu) return false;
    if (meant && !(engine.anytime && engine.anytime(action)) && !onlyMineSince(meant, seat)) return false;
    return change((draft, tools) => engine.act(draft, seat, action, tools) === true, { seat, n: meant ? meant.n : 0 });
  }

  /* At a set time, or a while after the last step has been shown. */
  function delayUntil(due) {
    if (due.at) return due.at - Date.now();
    const rest = Math.max(0, shownUntil - Date.now());
    const wait = due.wait + Math.random() * (due.vary || 0);
    return rest + Math.max(due.least || 0, wait * (due.kind === 'cpu' ? pace() : 1));
  }

  function plan() {
    clearTimeout(timer);
    if (stopped || !G) return;
    const due = engine.next(G);
    if (!due) return;
    timer = setTimeout(() => happen(due, G.at).catch(error => console.error('a table stopped:', error)), delayUntil(due));
  }

  async function happen(due, at) {
    const current = () => !stopped && G && G.at === at;
    if (!current()) return;
    if (due.kind !== 'cpu') {
      change((draft, tools) => engine.advance(draft, due, tools));
      return;
    }
    const action = await think(G, due.seat);
    if (!current() || !G.players[due.seat].cpu) return;
    if (!action) {
      plan();
      return;
    }
    change((draft, tools) => engine.act(draft, due.seat, action, tools) === true, { seat: due.seat });
  }

  return {
    get state() { return G; },
    act,
    start(options) {
      shownUntil = 0;
      const tools = newTools();
      const at = G ? (G.at || 0) + 1 : 1;
      G = { ...engine.setup({ ...options, last: G }, tools), at, started: Date.now() };
      by = [];
      shownUntil = Date.now() + lengthOf(tools.steps);
      stopped = false;
      onChange({ G, steps: tools.steps, fresh: true });
      plan();
    },
    /* What to keep of a game: some games also keep how much time was left. */
    get kept() {
      if (!G || !G.timer || !engine.keepsTime) return G;
      return { ...G, left: Math.max(0, G.timer.until - (stopped ? stoppedAt : Date.now())) };
    },
    /* A saved game goes on. The table waits until it is resumed. */
    restore({ left, ...saved }) {
      G = { ...saved, at: saved.at || 1 };
      if (G.timer) G.timer.until = Date.now() + (left ?? G.timer.total * 1000);
      stopped = true;
      stoppedAt = Date.now();
      onChange({ G, steps: [], fresh: true });
    },
    setCpu(seat, cpu) {
      change(draft => { draft.players[seat].cpu = cpu; });
    },
    edit: work => change(work),
    /* A burning match waits while the table does. */
    resume() {
      const waited = stopped ? Date.now() - stoppedAt : 0;
      stopped = false;
      if (waited && G && G.timer && !G.over) change(draft => { draft.timer.until += waited; });
      else plan();
    },
    stop() {
      if (!stopped) stoppedAt = Date.now();
      stopped = true;
      clearTimeout(timer);
    }
  };
}
