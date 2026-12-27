/* The engine's core: order, refusals, guessing my own move, and patches. */
import { diff, patch } from '../../web/engine/patch.js';
import { createScreen } from '../../web/engine/screen.js';
import { createTable } from '../../web/engine/table.js';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const wait = ms => new Promise(done => setTimeout(done, ms));

/* A tiny game: add a number on your turn, or roll for one. */
const counting = {
  turnOf: G => G.turn,
  setup: ({ players }) => ({ players, turn: 0, sum: 0 }),
  act(G, seat, action, tools) {
    if (seat !== G.turn) return false;
    const n = action.a === 'roll' ? 1 + tools.below(6) : action.n;
    if (!(n > 0)) return false;
    G.sum += n;
    G.turn = action.keep ? seat : 1 - seat;
    tools.step({ t: 'add', n, ms: 20 });
    return true;
  },
  next: G => (G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 30 } : null),
  think: () => ({ a: 'add', n: 1 }),
  view: G => G
};
const TWO = [{ id: 'a', name: 'A', cpu: false }, { id: 'b', name: 'B', cpu: false }];

{
  const pairs = [[{ a: 1 }, { a: 2 }], [{ a: [1, 2] }, { a: [1, 2, 3] }], [{ a: { b: 1, c: 2 } }, { a: { b: 1 } }], [{ a: [1, { x: 1 }] }, { a: [1, { x: 2 }] }], [{ a: null }, { a: { b: 1 } }], [{ a: { b: 1 } }, { a: null }], [{}, { a: 0 }], [{ a: [] }, { a: {} }], [{ a: 1 }, { a: 1 }], [null, { a: 1 }]];
  const wrong = pairs.filter(([before, after]) => JSON.stringify(patch(before, JSON.parse(JSON.stringify(diff(before, after) ?? null)))) !== JSON.stringify(after));
  check('a patch rebuilds every kind of change', !wrong.length, wrong);
  check('no change makes no patch', diff({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }) === undefined);
}

{
  const seen = [];
  const table = createTable({ engine: counting, onChange: change => seen.push(change) });
  table.start({ players: TWO });
  const at = table.state.at;
  check('a move on your turn counts', table.act(0, { a: 'add', n: 2 }, { at, mine: 0, n: 1 }));
  check('the same tap for the same moment does not count again', !table.act(0, { a: 'add', n: 2 }, { at, mine: 0, n: 1 }) && table.state.sum === 2);
  table.act(1, { a: 'add', n: 3 }, { at: table.state.at, mine: 0, n: 1 });
  check('a late tap meant for an earlier moment is refused', !table.act(0, { a: 'add', n: 9 }, { at, mine: 1, n: 2 }) && table.state.sum === 5);
  const now = table.state.at;
  table.act(0, { a: 'add', n: 1, keep: true }, { at: now, mine: 1, n: 3 });
  check('two quick moves of my own both count', table.act(0, { a: 'add', n: 1 }, { at: now, mine: 3, n: 4 }) && table.state.sum === 7);
  check('a refused move changes nothing', !table.act(1, { a: 'add', n: -1 }) && table.state.sum === 7);
}

{
  const table = createTable({ engine: counting, think: counting.think, onChange() {} });
  table.start({ players: [TWO[0], { ...TWO[1], cpu: true }] });
  table.act(0, { a: 'add', n: 5 });
  await wait(20);
  check('the CPU waits until the move has been shown', table.state.sum === 5);
  await wait(80);
  check('then it plays', table.state.sum === 6 && table.state.turn === 0, table.state);
  table.stop();
}

function online({ delay = 40, refuse = false } = {}) {
  const log = [];
  let n = 0;
  const screens = [];
  const table = createTable({ engine: counting, onChange: ({ G, steps, seat, n: by }) => setTimeout(() => screens.forEach((screen, k) => screen.receive({ view: G, steps, mine: k === seat ? by : 0 })), delay) });
  [0, 1].forEach(k => screens.push(createScreen({
    engine: counting,
    seatOf: () => k,
    send(action, meant) {
      n += 1;
      const mine = n;
      setTimeout(() => {
        if (refuse || !table.act(k, action, { ...meant, n: mine })) screens[k].refused(mine);
      }, delay);
      return mine;
    },
    show: G => log.push([k, 'show', G.sum]),
    play: async step => { log.push([k, 'play', step.n]); await wait(step.ms); },
    expect: () => log.push([k, 'expect'])
  })));
  table.start({ players: TWO });
  return { table, screens, log };
}

{
  const { screens, log } = online();
  await wait(60);
  log.length = 0;
  screens[0].act({ a: 'add', n: 4 });
  check('my certain move starts at once', log.some(([k, what]) => k === 0 && what === 'play'), log);
  await wait(200);
  check('and is shown once on each screen', log.filter(([k, what]) => k === 0 && what === 'play').length === 1 && log.filter(([k, what]) => k === 1 && what === 'play').length === 1, log);
  check('both screens agree', screens[0].game.sum === 4 && screens[1].game.sum === 4);
  log.length = 0;
  screens[1].act({ a: 'roll' });
  check('a chance move shows that it heard me, not a guess', log.some(([k, what]) => k === 1 && what === 'expect') && !log.some(([, what]) => what === 'play'), log);
  check('and I can\u2019t tap again meanwhile', !screens[1].act({ a: 'roll' }));
  await wait(200);
  check('then the result plays on both', log.filter(([, what]) => what === 'play').length === 2 && screens[0].game.sum === screens[1].game.sum, log);
}

{
  const { screens } = online();
  await wait(60);
  screens[0].act({ a: 'add', n: 1 });
  while (!screens[1].busy()) await wait(1);
  check('a tap while a move is still being shown is kept', screens[1].act({ a: 'add', n: 2 }) !== false);
  await wait(250);
  check('and counts as soon as it can', screens[0].game.sum === 3, screens[0].game);
}

{
  const { screens } = online({ refuse: true });
  await wait(60);
  screens[0].act({ a: 'add', n: 4 });
  await wait(200);
  check('a refused move goes back to the truth', screens[0].game.sum === 0 && !screens[0].busy(), screens[0].game);
}

process.exit(failed ? 1 : 0);
