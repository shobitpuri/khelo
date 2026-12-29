import { createScreen, showAnd } from '../engine/screen.js';
import { setTempo } from '../games/shared/tempo.js';

/* A game that runs on the server, seen from here. The same shape as a table on this screen. */

export function tableThere({ engine, kind, link, ctx }) {
  let screen = null;
  let seen = null;
  let seat = -1;
  let round = 0;

  return {
    kind,
    device: kind === 'device',
    get me() { return link.state.me; },
    clock: link.clock.now,
    get game() { return screen ? screen.game : null; },
    busy: () => screen.busy(),
    seat: () => seat,
    act: action => screen.act(action),
    start() {},
    edit() {},
    pause() {},
    resume() {},
    attach(window) {
      screen = createScreen({
        engine,
        seatOf: () => seat,
        clock: link.clock.now,
        send: (action, meant) => link.tell({ c: 'act', act: action, round, ...meant }),
        announce: ctx.announce,
        hidden: () => document.hidden,
        onTempo: tempo => (ctx.setTempo || setTempo)(tempo, ctx.root),
        ...window,
        show: showAnd(window, ctx)
      });
    },
    follow(game, { steps = [], mine = 0, fresh = false, hurry = 1 }) {
      const news = game.view !== seen || steps.length || mine;
      seat = game.seat;
      if (!news) return;
      seen = game.view;
      screen.receive({ view: game.view, steps, mine, hurry, fresh: fresh || game.round !== round });
      round = game.round;
    },
    refused: n => screen.refused(n)
  };
}
