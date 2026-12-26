import { cpuPace } from '../games/shared/pace.js';
import { createScreen } from './screen.js';
import { createTable } from './table.js';

/* One screen: the table runs right here, and the same screen shows it. */

export function tableHere(engine, ctx) {
  let screen = null;
  let save = () => {};
  const table = createTable({
    engine,
    pace: cpuPace,
    think: engine.think,
    onChange({ G, steps, fresh }) {
      screen.receive({ view: viewOf(G), steps, fresh });
      save();
    }
  });
  const handSeat = G => {
    const next = engine.turnOf(G);
    if (engine.passAround && next >= 0 && !G.players[next].cpu) return next;
    return G.players.findIndex(player => !player.cpu);
  };
  const viewOf = G => ({ ...engine.view(G, handSeat(G)), at: G.at });

  return {
    kind: 'here',
    me: '',
    clock: () => Date.now(),
    get game() { return screen.game; },
    get whole() { return table.state; },
    busy: () => screen.busy(),
    seat: () => (screen.game ? handSeat(screen.game) : -1),
    act: action => screen.act(action),
    start: options => table.start(options),
    edit: work => table.edit(work),
    pause: () => table.stop(),
    resume: () => table.resume(),
    attach(window) {
      save = window.save || save;
      screen = createScreen({ engine, seatOf: handSeat, direct: table.act, announce: ctx.announce, hidden: () => !ctx.active(), ...window });
    },
    restore: G => table.restore(G)
  };
}
