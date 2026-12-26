import { createScreen } from '../engine/screen.js';
import { setTempo } from '../games/shared/tempo.js';

/* A game that runs on the server, seen from here. The same shape as a table on this screen. */

let hurry = 0;

function hurryAnimations(root, tempo) {
  cancelAnimationFrame(hurry);
  for (const animation of root.getAnimations()) animation.playbackRate = tempo;
  if (tempo !== 1) hurry = requestAnimationFrame(() => hurryAnimations(root, tempo));
}

function changeTempo(ctx, tempo) {
  setTempo(tempo);
  if (ctx.root) hurryAnimations(ctx.root, tempo);
}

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
        onTempo: tempo => changeTempo(ctx, tempo),
        ...window
      });
    },
    follow(game, { steps = [], mine = 0, fresh = false }) {
      const news = game.view !== seen || steps.length || mine;
      seat = game.seat;
      if (!news) return;
      seen = game.view;
      screen.receive({ view: game.view, steps, mine, fresh: fresh || game.round !== round });
      round = game.round;
    },
    refused: n => screen.refused(n)
  };
}
