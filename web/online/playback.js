const TOO_MANY = 3;

export function createPlayback({ play, apply, announce, hidden = () => document.hidden }) {
  let waiting = [];
  let running = false;

  const movesWaiting = () => waiting.filter(step => 'move' in step).length;

  function catchUp() {
    const last = waiting.findLastIndex(step => 'state' in step);
    if (last < 0) return;
    waiting = waiting.slice(last);
  }

  async function run() {
    if (running) return;
    running = true;
    while (waiting.length) {
      if (movesWaiting() > TOO_MANY) catchUp();
      const step = waiting.shift();
      if ('state' in step) apply(step.state);
      else if (hidden()) continue;
      else if ('event' in step) announce(step.event);
      else await play(step.move).catch(() => {});
    }
    running = false;
  }

  function move(next) {
    waiting.push({ move: next });
    run();
  }

  function event(next) {
    waiting.push({ event: next });
    run();
  }

  function state(next) {
    const last = waiting[waiting.length - 1];
    if (last && 'state' in last) last.state = next;
    else waiting.push({ state: next });
    run();
  }

  function clear() {
    waiting = [];
  }

  return { move, event, state, clear };
}
