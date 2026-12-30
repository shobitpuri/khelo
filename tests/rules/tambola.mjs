/* The prizes of a kitty party, on a ticket that we know. */
import { engine, prizesIn } from '../../web/games/tambola/engine.js';
import { hasPrize, shapeOf } from '../../web/games/tambola/ticket.js';
import { createTools } from '../../web/engine/tools.js';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(detail));
}

const TICKET = [4, 0, 23, 0, 41, 0, 65, 0, 88, 0, 11, 0, 36, 48, 0, 0, 72, 90, 7, 0, 29, 0, 0, 52, 60, 77, 0];
const ALL = TICKET.filter(Boolean);
const NEEDS = {
  top: [4, 23, 41, 65, 88], middle: [11, 36, 48, 72, 90], bottom: [7, 29, 52, 60, 77],
  corners: [4, 88, 7, 77], star: [4, 88, 7, 77, 48], ladoo: [48], pyramid: [41, 36, 72, 7, 52, 77], temperature: [4, 90],
  breakfast: [4, 7, 11, 23, 29], lunch: [36, 41, 48, 52], dinner: [60, 65, 72, 77, 88, 90], full: ALL
};

for (const [prize, numbers] of Object.entries(NEEDS)) {
  const others = ALL.filter(n => !numbers.includes(n));
  const short = numbers.every(gone => !hasPrize(TICKET, [...others, ...numbers.filter(n => n !== gone)], prize));
  check(`${prize}: these numbers win it, and none can be missing`, hasPrize(TICKET, numbers, prize) && short);
  const shape = shapeOf(TICKET, numbers.slice(0, 1), prize);
  const needed = TICKET.filter((n, i) => 'ox'.includes(shape[i]));
  check(`${prize}: the small ticket shows them`, needed.length === numbers.length && needed.every(n => numbers.includes(n)) && [...shape].filter(sign => sign === 'x').length === 1, shape);
}
check('early five: any five', hasPrize(TICKET, [4, 11, 60, 90, 23], 'early') && !hasPrize(TICKET, [4, 11, 60, 90], 'early'));
check('breakfast, lunch and dinner share out the ticket', [...NEEDS.breakfast, ...NEEDS.lunch, ...NEEDS.dinner].length === 15);

const people = count => Array.from({ length: count }, (_, k) => ({ id: `p${k}`, name: `Player ${k}`, cpu: false, color: k }));
const tools = createTools();
const start = (count, rules = {}) => engine.setup({ players: people(count), rules }, tools);
const keys = G => prizesIn(G).map(({ key }) => key);
const bitOf = label => engine.options.find(({ key }) => key === 'prizes').choices.find(([name]) => name === label)[1];

check('everything is on at first: 14 prizes', keys(start(3)).length === 14, keys(start(3)));
check('two players have no second house', !keys(start(2)).includes('second'));
check('Full House is always there', keys(start(3, { prizes: bitOf('Star') })).join() === 'star,full', keys(start(3, { prizes: bitOf('Star') })));
check('a game from before there were more goes on with its five', prizesIn({}).length === 5);

function atTheEnd(rules) {
  const G = start(3, rules);
  G.called = Array.from({ length: 90 }, (_, k) => k + 1);
  G.marked = G.tickets.map(ticket => ticket.filter(Boolean));
  return G;
}
const G = atTheEnd();
check('no second house before the first', engine.act(G, 1, { a: 'claim', prize: 'second' }, tools) === false && G.won.second === undefined);
engine.act(G, 0, { a: 'claim', prize: 'full' }, tools);
check('the game goes on after the first Full House', !G.over && G.won.full === 0);
check('the winner of the first can\u2019t win the second', engine.act(G, 0, { a: 'claim', prize: 'second' }, tools) === false && G.won.second === undefined);
engine.act(G, 1, { a: 'claim', prize: 'second' }, tools);
check('the second ends it', G.over && G.won.second === 1);
const short = atTheEnd({ prizes: bitOf('Star') });
engine.act(short, 0, { a: 'claim', prize: 'pyramid' }, tools);
check('a prize that is switched off can\u2019t be won', short.won.pyramid === undefined);
engine.act(short, 0, { a: 'claim', prize: 'full' }, tools);
check('without a second house the first ends the game', short.over);

console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
