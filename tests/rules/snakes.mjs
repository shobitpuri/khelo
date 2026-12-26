/* Snakes & Ladders: a 6 opens, and only the next roll moves. */
import { createTools } from '../../web/engine/tools.js';
import { engine } from '../../web/games/snakes/engine.js';
import { check, done, people } from './bench.mjs';

const start = rules => engine.setup({ players: people(2), rules }, createTools());
const roll = (G, value) => engine.act(G, G.turn, { a: 'roll' }, createTools(() => (value - 0.5) / 6));

{
  const G = start({});
  roll(G, 5);
  check('without a 6 you stay out and the turn passes', G.pos.red === 0 && G.turn === 1 && /needs|turn/.test(G.msg), G);
  roll(G, 6);
  check('a 6 lets you in without moving', G.pos.yellow === 0 && G.opened.yellow && G.turn === 1, G);
  roll(G, 3);
  check('then you roll again, and that moves you', G.pos.yellow === 3 && G.turn === 0, G.pos);
  check('the other player still needs a 6', engine.remote(G, 0, false).me.sub === 'Roll a 6 to start');
}

{
  const G = start({});
  [6, 6, 6].forEach(value => roll(G, value));
  check('6 to get in, 6 to move, and a third 6 does not count', G.pos.red === 6 && G.turn === 1, G.pos);
}

{
  const G = start({ sixToStart: false });
  roll(G, 6);
  check('with the rule off, a 6 moves you six squares', G.pos.red === 6 && G.turn === 0, G.pos);
}

{
  const G = start({});
  Object.assign(G, { pos: { red: 99, yellow: 40 }, opened: { red: true, yellow: true } });
  roll(G, 6);
  check('a 6 that is too big gives no second roll', G.pos.red === 99 && G.turn === 1, G);
  roll(G, 2);
  roll(G, 1);
  check('and the exact number still wins', G.over && G.pos.red === 100, G.pos);
}

{
  const G = start({ bounce: true });
  Object.assign(G, { pos: { red: 97, yellow: 40 }, opened: { red: true, yellow: true } });
  roll(G, 6);
  check('with bouncing on, a 6 moves you, so you roll again', G.pos.red === 97 && G.turn === 0, G);
}

{
  const G = start({});
  delete G.opened;
  roll(G, 6);
  check('a game that was running before the change goes on', G.opened.red && G.pos.red === 0, G);
}

done();
