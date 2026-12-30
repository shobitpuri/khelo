/* After the winner the others play on for the next places: whole games, with the CPU player's choices for everybody. */
import { placesOf, winnerOf } from '../../web/engine/glance.js';
import { createTools } from '../../web/engine/tools.js';
import { CELLS, POINT_CELLS, canFinish } from '../../web/games/checkers/board.js';

const SEATS = { snakes: [2, 3, 4], checkers: [2, 3, 4, 6], clash: [2, 3, 6, 8], bluff: [2, 3, 6] };
const ROUNDS = { snakes: 60, checkers: 4, clash: 60, bluff: 40 };
const MOST_STEPS = 6000;
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(detail).slice(0, 300));
}

/* Plays to the end. Tells when each seat was done, and whether anybody who was done had a turn. */
function play(engine, people, count, rules) {
  const players = Array.from({ length: count }, (_, k) => ({ id: `p${k}`, name: `Player ${k}`, cpu: k >= people }));
  let now = 1e6;
  const tools = () => createTools(Math.random, { now });
  const banners = [];
  const did = run => {
    const with_ = tools();
    run(with_);
    banners.push(...with_.steps.filter(({ big }) => big).map(({ big }) => big));
  };
  let G;
  did(chance => { G = engine.setup({ players, level: 2, rules }, chance); });
  let wrong = '';
  let steps = 0;
  for (; !G.over && steps < MOST_STEPS; steps++) {
    const due = engine.next(G);
    now += 1000;
    if (due && due.kind !== 'cpu') {
      now = Math.max(now, due.at || 0);
      did(chance => engine.advance(G, due, chance));
      continue;
    }
    const seat = engine.turnOf(G);
    if (G.ranks.includes(seat)) wrong = `seat ${seat} is done and has a turn`;
    did(chance => { if (engine.act(G, seat, engine.think(G, seat), chance) !== true) engine.act(G, seat, { a: 'pass' }, chance); });
  }
  return { G, steps, wrong, banners };
}

for (const id of Object.keys(SEATS)) {
  const { engine } = await import(`../../web/games/${id}/engine.js`);
  const problems = [];
  let longest = 0;
  for (let round = 0; round < ROUNDS[id]; round++) {
    for (const count of SEATS[id]) {
      const { G, steps, wrong, banners } = play(engine, count, count, {});
      longest = Math.max(longest, steps);
      const places = G.over ? placesOf(id, G) : [];
      if (!G.over) problems.push(`${count} players: not over after ${steps}`);
      else if (wrong) problems.push(wrong);
      else if (winnerOf(id, G) !== G.ranks[0] || places[G.ranks[0]] !== 1) problems.push(`the first one is not the winner: ${G.ranks}, ${places}`);
      else if (id !== 'checkers' && G.ranks.length !== count - 1) problems.push(`${count} players, but ${G.ranks.length} were done`);
      else if (G.ranks.some((seat, k) => places[seat] !== k + 1) || places.filter(place => place === 1).length !== 1) problems.push(`places ${places} after ${G.ranks}`);
      else if (banners.filter(big => big === 'WINNER!').length !== 1 || (count > 2 && id !== 'checkers' && !banners.includes('1ST PLACE!'))) problems.push(banners);
    }
  }
  check(`${id}: plays on until one is left, and everybody has a place (at most ${longest} steps)`, !problems.length, problems);

  const off = play(engine, 3, 3, { playOn: false }).G;
  check(`${id}: switched off, the first one ends it`, off.over && off.ranks.length === 1, off.ranks);

  const alone = Array.from({ length: id === 'checkers' ? 4 : 30 }, () => play(engine, 1, 3, {}).G);
  check(`${id}: CPU players don\u2019t play on alone`, alone.every(G => G.over && (!G.ranks.includes(0) || G.ranks.at(-1) === 0)), alone.map(G => G.ranks));
}

/* Player 1 filled the far corner while three of player 0's marbles were still in it. */
{
  const { engine } = await import('../../web/games/checkers/engine.js');
  const G = engine.setup({ players: [0, 1, 2, 3].map(k => ({ id: `p${k}`, name: `P${k}`, cpu: false })) }, createTools());
  const corner = POINT_CELLS[G.players[0].start];
  const fromMiddle = i => Math.max(...['x', 'y', 'z'].map(axis => Math.abs(CELLS[i][axis])));
  const deep = [...corner].sort((a, b) => fromMiddle(b) - fromMiddle(a)).slice(0, 3);
  const rival = G.players.findIndex(({ goal }) => goal === G.players[0].start);
  check('checkers: at the start everybody can finish', G.players.every((_, seat) => canFinish(G, seat, [])));
  corner.forEach(i => { G.board[i] = deep.includes(i) ? 0 : rival; });
  check('checkers: a marble locked in behind a finished player can\u2019t finish', !canFinish(G, 0, [rival]) && canFinish(G, 0, []));
}

console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
