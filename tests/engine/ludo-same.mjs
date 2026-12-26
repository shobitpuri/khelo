/* The new Ludo engine must play exactly like the old game did: recorded games, move by move. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createTools } from '../../web/engine/tools.js';
import { engine } from '../../web/games/ludo/engine.js';

const { games } = JSON.parse(gunzipSync(readFileSync(new URL('./recorded/ludo.json.gz', import.meta.url))));
Math.random = () => 0.5;
let failed = 0;

const seen = G => JSON.stringify([G.turn, G.tokens, G.awaiting, G.ranks, G.over, G.msg, G.awaiting ? G.dice : null]);

function rolled(G, value) {
  const draft = structuredClone(G);
  engine.act(draft, draft.turn, { a: 'roll' }, createTools(() => (value - 0.5) / 6));
  return draft;
}

function replay({ rules, states }) {
  const [first] = states;
  let G = engine.setup({ players: first.players.map(color => ({ id: color, name: 'CPU ' + color, color, cpu: true })), rules: { ...rules, luckyDice: false } }, createTools());
  if (seen(G) !== seen(first)) return ['start', seen(G), seen(first)];
  for (const [k, next] of states.slice(1).entries()) {
    if (seen(next) === seen(G)) continue;
    const before = G;
    if (G.awaiting) {
      G = structuredClone(G);
      engine.act(G, G.turn, engine.think(G), createTools());
    } else {
      G = [1, 2, 3, 4, 5, 6].map(value => rolled(before, value)).find(draft => seen(draft) === seen(next));
    }
    if (!G || seen(G) !== seen(next)) return [k + 1, before.msg, G && seen(G), seen(next)];
  }
  return null;
}

const wrong = games.map(replay);
const count = games.reduce((sum, game) => sum + game.states.length, 0);
failed = wrong.filter(Boolean).length;
console.log(`${failed ? 'FAIL' : 'PASS'} ludo: ${games.length} recorded games, ${count} states, play out the same${failed ? '  ' + JSON.stringify(wrong.filter(Boolean)[0]) : ''}`);
process.exit(failed ? 1 : 0);
