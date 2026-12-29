/* The rules of Zindagi. */
import { createTools } from '../../web/engine/tools.js';
import { LOAN_COSTS, engine } from '../../web/games/zindagi/engine.js';
import { hasPicture } from '../../web/games/zindagi/pictures.js';
import { SQUARES, STOPS, drive, roadTo, squaresLeft } from '../../web/games/zindagi/road.js';
import { ACTIONS, CAREERS, DEGREES, FORKS, HOUSES, PETS, SQUARE_NAMES, STORIES, rupees } from '../../web/games/zindagi/texts.js';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 500)}`}`);
}

const people = count => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}`, cpu: false }));

/* The wheel shows these numbers, one after the other. Cards are drawn from the top. */
function toolsWith(...numbers) {
  const tools = createTools(() => 0);
  tools.below = n => (n === 10 && numbers.length ? numbers.shift() - 1 : 0);
  return tools;
}

const start = (count = 3) => engine.setup({ players: people(count), level: 2 }, toolsWith());
const before = at => SQUARES.findIndex(({ next }) => next[0] === at);
const first = type => SQUARES.findIndex((square, at) => square.type === type && (type === 'start' || before(at) > 0));
const act = (G, action, ...numbers) => engine.act(G, G.turn, action, toolsWith(...numbers));

/* A player with a job, one square before the wanted one. */
function at(type, change = {}) {
  const G = start();
  Object.assign(G, { career: ['chai', 'dj', 'coach'], number: [1, 2, 9], pos: G.pos.map(() => before(first(type))), phase: 'spin', why: 'drive', ...change });
  return G;
}

/* ---------- the road ---------- */

{
  const reached = new Set([0]);
  for (const from of reached) SQUARES[from].next.forEach(to => reached.add(to));
  check('every square can be reached, and every road ends in retirement', reached.size === SQUARES.length && SQUARES.filter(({ next }) => !next.length).length === 1 && SQUARES[SQUARES.length - 1].type === 'retirement');
  check('where the road splits, both roads exist', Object.entries(FORKS).every(([fork, ways]) => ways.every(({ road }) => roadTo(first(fork), road) !== undefined)));
  check('a stop sign ends the drive, even with moves left', drive(before(first('wedding')), 10).length === 1 && STOPS.every(type => first(type) > 0));
  check('squares lie on the board', SQUARES.every(({ x, y }) => x > 30 && x < 1570 && y > 30 && y < 970));
  check('it gets shorter all the way', SQUARES.every((square, k) => square.next.every(to => squaresLeft(to) < squaresLeft(k) || square.next.length > 1)));
  const cards = [...Object.values(CAREERS), ...Object.values(DEGREES), ...Object.values(HOUSES), ...PETS, ...ACTIONS, ...STORIES, ...Object.values(FORKS).flat()];
  const missing = [...cards.map(({ art }) => art), ...Object.values(SQUARE_NAMES).map(([, art]) => art), 'house', 'boxes', 'flag'].filter(art => !hasPicture(art));
  check('every card and square has its picture', !missing.length, missing);
  check('there is a story for every story square', STORIES.length === SQUARES.filter(({ type }) => type === 'story').length);
}

/* ---------- money ---------- */

{
  check('money reads like in India', rupees(50000) === '₹50,000' && rupees(250000) === '₹2.5 lakh' && rupees(-100000) === '−₹1 lakh', [rupees(50000), rupees(250000), rupees(-100000)]);
  const G = start();
  check('everyone starts with 2 lakh and no loans', G.cash.every(cash => cash === 200000) && G.loans.every(loans => !loans));
  G.cash[0] = 30000;
  act(G, { a: 'road', road: 'college' });
  check('college costs 1 lakh, and the bank lends what is missing', G.cash[0] === 30000 && G.loans[0] === 2, [G.cash[0], G.loans[0]]);
}

{
  const pay = first('payday');
  const G = at('payday');
  act(G, { a: 'spin' }, 1);
  check('landing on payday pays the salary and 1 lakh', G.cash[0] === 200000 + CAREERS.chai.salary + 100000 && G.pos[0] === pay, G.cash);
  const H = at('payday');
  act(H, { a: 'spin' }, 3);
  check('passing it pays the salary', H.cash[0] === 200000 + CAREERS.chai.salary + STORIES[SQUARES[H.pos[0]].story].money, [H.cash[0], SQUARES[H.pos[0]].type]);
  const K = at('payday');
  act(K, { a: 'spin' }, 9);
  check('your number pays you when somebody else spins it', K.cash[2] === 220000 && K.cash[1] === 200000, K.cash);
}

/* ---------- careers ---------- */

{
  const G = start();
  act(G, { a: 'road', road: 'work' });
  check('work: two careers to pick from, none with a degree', G.phase === 'career' && G.offer.length === 2 && G.offer.every(id => CAREERS[id]));
  check('you can only take one of those', act(G, { a: 'career', id: 'doctor' }) === false && act(G, { a: 'career', id: '__proto__' }) === false);
  const [mine] = G.offer;
  act(G, { a: 'career', id: mine });
  check('then you have a job and a number, and spin', G.career[0] === mine && G.number[0] >= 1 && G.phase === 'spin' && G.turn === 0);
  act(G, { a: 'spin' }, 1);
  check('and drive down the road you picked', SQUARES[G.pos[0]].stretch === 'work' && G.turn === 1, G.pos);
  const H = at('graduation', { career: ['', '', ''] });
  H.pos = H.pos.map(() => first('graduation') - 1);
  act(H, { a: 'spin' }, 5);
  check('graduation: two careers with a degree, and you spin again', H.offer.every(id => DEGREES[id]) && H.turn === 0 && act(H, { a: 'career', id: H.offer[0] }) && H.phase === 'spin' && H.turn === 0);
}

{
  const G = at('night');
  act(G, { a: 'spin' }, 1);
  act(G, { a: 'road', road: 'evenings' });
  check('night school costs 1 lakh and offers two degrees', G.cash[0] === 100000 && G.offer.length === 2);
  const number = G.number[0];
  act(G, { a: 'career', id: 'chai' });
  check('you may keep your old job', G.career[0] === 'chai' && G.number[0] === number && G.phase === 'spin');
}

/* ---------- family ---------- */

{
  const G = at('wedding');
  act(G, { a: 'spin' }, 4);
  check('the wedding: a stop, and a spin for gifts', G.married[0] && G.why === 'gifts' && G.turn === 0);
  act(G, { a: 'spin' }, 4);
  check('even: 1 lakh from everyone', G.cash[0] === 400000 && G.cash[1] === 100000 && G.why === 'drive' && G.turn === 0, G.cash);
  const H = at('wedding');
  act(H, { a: 'spin' }, 4);
  act(H, { a: 'spin' }, 5);
  check('odd: 50,000', H.cash[0] === 300000 && H.cash[1] === 150000, H.cash);
  for (const [n, kids] of [[3, 0], [4, 1], [6, 1], [7, 2], [8, 2], [9, 3], [10, 3]]) {
    const B = at('babies');
    act(B, { a: 'spin' }, 4);
    act(B, { a: 'spin' }, n);
    check(`babies: ${n} is ${kids}`, B.kids[0] === kids && B.phase === 'spin' && B.why === 'drive' && B.turn === 0, B.kids);
  }
}

/* ---------- houses ---------- */

{
  const G = at('house');
  act(G, { a: 'spin' }, 1);
  check('a house: look, or drive past', G.phase === 'house' && engine.remote(G, 0, false).board.parts.at(-1).cards.length === 1);
  check('nothing to sell yet', act(G, { a: 'move' }) === false && act(G, { a: 'sell', id: 'goa' }) === false && act(G, { a: 'buy', id: 'goa' }) === false);
  act(G, { a: 'look' });
  const [id] = G.offer;
  check('two houses to choose from', G.offer.length === 2 && act(G, { a: 'look' }) === false);
  act(G, { a: 'buy', id });
  check('buying costs the price, and the turn is over', G.houses[0][0] === id && G.cash[0] - G.loans[0] * 50000 === 200000 - HOUSES[id].price && G.turn === 1, [G.cash, G.loans]);
  for (const [n, side] of [[3, 'odd'], [8, 'even']]) {
    const H = at('house', { houses: [['haveli'], [], []] });
    act(H, { a: 'spin' }, 1);
    act(H, { a: 'move' });
    act(H, { a: 'sell', id: 'haveli' });
    act(H, { a: 'spin' }, n);
    check(`selling on ${side}`, H.cash[0] === 200000 + HOUSES.haveli[side] && !H.houses[0].length && H.turn === 1, H.cash);
  }
}

/* ---------- cards and the lucky wheel ---------- */

{
  const G = at('action');
  act(G, { a: 'spin' }, 1);
  check('an action card is kept', G.actions[0] === 1 && G.cash[0] === 200000 + ACTIONS[0].does.get, [G.actions, G.cash]);
  const H = at('pet');
  act(H, { a: 'spin' }, 1);
  check('a pet moves in, and picks a fight', H.pets[0].length === 1 && H.phase === 'rival');
  check('you can not fight yourself, or nobody', act(H, { a: 'duel', rival: 0 }) === false && act(H, { a: 'duel', rival: 7 }) === false && act(H, { a: 'duel' }) === false);
  act(H, { a: 'duel', rival: 2 }, 4, 4, 3, 8);
  check('a draw is spun again, the higher number wins', H.cash[2] === 250000 && H.cash[0] === 200000 && H.turn === 1, H.cash);
  const L = at('lucky');
  act(L, { a: 'spin' }, 1);
  const strange = [undefined, [3], [3, 3], [0, 4], [3, 11], [1.5, 2], 'ab', [1, 2, 3]];
  check('the lucky wheel wants two different numbers', L.phase === 'bet' && strange.every(picks => act(L, { a: 'bet', picks }) === false));
  act(L, { a: 'bet', picks: [3, 8] }, 8);
  check('your number wins 2 lakh', L.cash[0] === 400000 && L.turn === 1, L.cash);
}

/* ---------- the end ---------- */

{
  const G = at('retirement', { retired: [2, 1], cash: [500000, 100000, 100000], actions: [2, 0, 0], kids: [3, 0, 0], pets: [[1], [], []], loans: [2, 0, 0], houses: [['haveli'], [], []] });
  act(G, { a: 'spin' }, 5);
  const [count] = G.counted;
  const wanted = 500000 + 200000 + HOUSES.haveli.odd + 200000 + 150000 + 100000 - 2 * LOAN_COSTS;
  check('the last one retires, and everything is counted', G.over && count.total === wanted, [count, wanted]);
  check('the richest wins, not the first to retire', G.podium[0].pi === 0 && G.msg.startsWith('P0 wins'), G.podium);
  const H = at('retirement', { retired: [1] });
  act(H, { a: 'spin' }, 5);
  check('who has retired is skipped', H.turn === 2 && H.cash[0] === 500000, [H.turn, H.cash]);
}

/* ---------- strange actions ---------- */

{
  const G = start();
  const strange = [null, {}, { a: 'spin' }, { a: 'road', road: 'peaks' }, { a: 'road' }, { a: 'pass' }, { a: 'career', id: {} }, { a: 'buy' }, { a: 'bet', picks: {} }];
  const untouched = JSON.stringify(G);
  check('nothing else is allowed at the start', strange.filter(Boolean).every(action => engine.act(G, 0, action, toolsWith()) !== true) && JSON.stringify(G) === untouched);
  check('and only for the one whose turn it is', engine.act(G, 1, { a: 'road', road: 'work' }, toolsWith()) === false);
}

process.exit(failed ? 1 : 0);
