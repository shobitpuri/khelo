/* A table without a screen for the rule checks: set up any position, act, and see what a player sees. */
import { createTools } from '../../web/engine/tools.js';

const engines = {};
for (const id of ['seep', 'donkey', 'teendopaanch', 'bluff', 'tambola', 'tictactoe', 'dots', 'hangman', 'atlas', 'rmcs', 'npat', 'teenpatti', 'poker']) {
  engines[id] = (await import(`../../web/games/${id}/engine.js`)).engine;
}

let failed = 0;

export function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

export const done = () => process.exit(failed ? 1 : 0);
export const people = count => Array.from({ length: count }, (_, k) => ({ id: 'p' + k, name: 'P' + k, cpu: false }));

export function T(id) {
  const engine = engines[id];
  let G = null;
  return {
    get game() { return G; },
    newGame(players, level, rules = {}) { G = engine.setup({ players, level, rules }, createTools()); },
    view: seat => engine.remote(G, seat, false),
    act(seat, action) {
      const draft = structuredClone(G);
      if (engine.act(draft, seat, action, createTools()) === true) Object.assign(G, draft);
    },
    /* What happens by itself. */
    step() { engine.advance(G, engine.next(G), createTools()); }
  };
}
