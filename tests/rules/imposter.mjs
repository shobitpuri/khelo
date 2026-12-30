/* Imposter: who knows what, who may do what, and the points. */
import { ALL_KINDS, KINDS, chosenKinds } from '../../web/games/imposter/words.js';
import { countFor, engine } from '../../web/games/imposter/engine.js';
import { allOf, manyButtons, toggled } from '../../web/games/shared/choices.js';
import { mayChoose } from '../../server/lobby.js';
import { createTools } from '../../web/engine/tools.js';

let failed = 0;
const check = (what, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : ` ${JSON.stringify(detail)?.slice(0, 300)}`}`);
};

const players = count => Array.from({ length: count }, (_, k) => ({ id: `p${k}`, name: `Player ${k + 1}`, cpu: false }));
const RULES = { imposters: 1, hint: 0, guess: 1, time: 0, surprise: 0, clues: 0, rounds: 3, kinds: ALL_KINDS };
function start(count, rules = {}, more = {}) {
  return engine.setup({ players: players(count), rules: { ...RULES, ...rules }, ...more }, createTools());
}
const act = (G, seat, a, more = {}) => engine.act(G, seat, { a, ...more }, createTools());
const everyoneLooks = G => G.players.forEach((_, seat) => act(G, seat, 'seen'));

/* The words. */
const words = KINDS.flatMap(kind => kind.words);
check('more than 500 words, each of them once', words.length > 500 && new Set(words.map(word => word.toLowerCase())).size === words.length, words.length);
check('every kind has enough to pick from, and no word is too long for a card', KINDS.every(kind => kind.words.length >= 30) && words.every(word => word.length <= 18 && word === word.trim()));

/* Several kinds at once are one number. */
const option = engine.options.find(({ many }) => many);
check('all kinds is every bit', allOf(option) === ALL_KINDS && chosenKinds(ALL_KINDS).length === KINDS.length);
check('a tap picks one, the next adds one, and none is all again', toggled(option, ALL_KINDS, 4) === 4 && toggled(option, 4, 1) === 5 && toggled(option, 4, 4) === ALL_KINDS && toggled(option, 5, 0) === ALL_KINDS);
check('the buttons show it', manyButtons(option, ALL_KINDS)[0][2] && manyButtons(option, 5).filter(([, , on]) => on).map(([label]) => label).join() === 'Food,Animals');
check('a room only takes numbers that mean something', mayChoose(option, 5) && [0, -1, ALL_KINDS + 1, 1.5, '4', null, true].every(value => !mayChoose(option, value)));
{
  const kinds = new Set(Array.from({ length: 60 }, () => start(3, { kinds: 4 }).word));
  check('only words of the kinds you picked', [...kinds].every(word => KINDS[2].words.includes(word)));
}

/* How many imposters. */
check('one imposter for 3 and 4, two from 5, three from 7', [[3, 3], [4, 2], [5, 3], [6, 3], [7, 3], [12, 3], [12, 1]].map(([count, wanted]) => countFor(count, wanted)).join() === '1,1,2,2,3,3,1');

/* Passing one screen round. */
{
  const G = start(4);
  check('nobody looks before it is their turn', act(G, 1, 'seen') === false && act(G, 0, 'seen') === true && G.turn === 1);
  [1, 2, 3].forEach(seat => act(G, seat, 'seen'));
  check('after everyone looked, somebody starts', G.phase === 'talk' && G.turn === G.starter);
  const views = G.players.map((_, seat) => engine.view(G, seat));
  check('from then on no screen has the word', views.every(view => !view.word && !view.imposters.length && !JSON.stringify(engine.remote(view, 0, false)).includes(G.word)));
  act(G, G.turn, 'ready');
  const [thief] = G.imposters;
  act(G, G.turn, 'vote', { target: thief });
  check('caught: the imposter gets eight words of the same kind', G.phase === 'guess' && G.words.length === 8 && new Set(G.words).size === 8 && G.words.includes(G.word) && G.words.every(word => KINDS[G.kind].words.includes(word)));
  act(G, thief, 'guess', { k: G.words.findIndex(word => word !== G.word) });
  check('a wrong word: 1 point for everybody else', G.totals.every((points, seat) => points === (seat === thief ? 0 : 1)), G.totals);
}

/* On own devices. */
function toVote(count, rules) {
  const G = start(count, rules, { online: true });
  everyoneLooks(G);
  G.players.slice(0, Math.floor(count / 2) + 1).forEach((_, seat) => act(G, seat, 'ready'));
  return G;
}
{
  const G = start(5, {}, { online: true });
  everyoneLooks(G);
  act(G, 0, 'ready');
  act(G, 1, 'ready');
  check('two of five don\u2019t start the vote', G.phase === 'talk' && act(G, 1, 'ready') === false);
  act(G, 4, 'ready');
  check('three do', G.phase === 'vote');
  check('nobody votes for themselves, or twice, or for nobody', act(G, 0, 'vote', { target: 0 }) === false && act(G, 0, 'vote', { target: 9 }) === false && act(G, 0, 'vote', { target: '1' }) === false && act(G, 0, 'vote', { target: 1 }) === true && act(G, 0, 'vote', { target: 2 }) === false);
  check('a vote is secret until the end', engine.view(G, 3).votes[0] === -2 && engine.view(G, 0).votes[0] === 1);
}
{
  const G = toVote(4);
  const [thief] = G.imposters;
  const others = [0, 1, 2, 3].filter(seat => seat !== thief);
  others.forEach(seat => act(G, seat, 'vote', { target: others[(others.indexOf(seat) + 1) % 3] }));
  act(G, thief, 'vote', { target: others[0] });
  check('the wrong one: the imposter gets 2 points', G.phase === 'result' && G.accused === others[0] && G.totals[thief] === 2 && G.totals.filter(Boolean).length === 1, G.totals);
}
{
  const G = toVote(4);
  [1, 0, 3, 2].forEach((target, seat) => act(G, seat, 'vote', { target }));
  check('a tie: nobody is picked, and the imposter gets away', G.accused === -1 && G.totals[G.imposters[0]] === 2);
}
{
  const G = toVote(4);
  const [thief] = G.imposters;
  [0, 1, 2, 3].forEach(seat => act(G, seat, 'vote', { target: seat === thief ? (thief + 1) % 4 : thief }));
  check('only the caught one may guess', act(G, (thief + 1) % 4, 'guess', { k: 0 }) === false && act(G, thief, 'guess', { k: 99 }) === false);
  act(G, thief, 'guess', { k: G.words.indexOf(G.word) });
  check('the right word: 1 point for the imposter, none for the others', G.totals[thief] === 1 && G.totals.filter(Boolean).length === 1, G.totals);
}
{
  const G = toVote(5, { imposters: 2, guess: 0 });
  const [one, two] = G.imposters;
  check('two imposters don\u2019t know each other', engine.view(G, one).imposters.join() === String(one));
  G.players.forEach((_, seat) => act(G, seat, 'vote', { target: seat === one ? two : one }));
  check('catching one is enough, and without a last chance it ends there', G.phase === 'result' && G.totals.every((points, seat) => points === (G.imposters.includes(seat) ? 0 : 1)), G.totals);
}

/* What the imposter sees. */
{
  const plain = start(4, {}, { online: true });
  const hinted = start(4, { hint: 1 }, { online: true });
  const card = G => JSON.stringify(engine.remote(engine.view(G, G.imposters[0]), G.imposters[0], false).board);
  check('nothing, or what it is about', !card(plain).includes(KINDS[plain.kind].name) && card(hinted).includes(KINDS[hinted.kind].name) && !card(hinted).includes(hinted.word));
}

/* Writing clues. */
{
  const G = start(3, { clues: 1 }, { online: true });
  everyoneLooks(G);
  const first = G.turn;
  check('only whoever is next writes', act(G, (first + 1) % 3, 'clue', { text: 'Hot' }) === false && act(G, first, 'clue', { text: '  Hot  ' }) === true && G.clues[0].text === 'Hot');
  check('the same word again is refused, with a reason', /said that already/.test(act(G, G.turn, 'clue', { text: 'hot!' })));
  check('and so is nothing', act(G, G.turn, 'clue', { text: ' !? ' }) === false && act(G, G.turn, 'clue', { text: { a: 1 } }) === false);
  ['a', 'b', 'c', 'd'].forEach(text => act(G, G.turn, 'clue', { text }));
  check('after two rounds of clues comes the vote', G.phase === 'talk' && act(G, G.turn, 'clue', { text: 'e' }) === true && G.phase === 'vote' && G.clues.length === 6);
}

/* Everybody is the imposter. */
{
  let G = null;
  for (let k = 0; k < 400 && !(G && G.everybody); k++) G = start(4, { surprise: 1 });
  check('a surprise comes now and then', G.everybody && G.imposters.length === 4);
  check('nobody is told', G.players.every((_, seat) => !engine.view(G, seat).everybody && engine.view(G, seat).imposters.length <= 1));
  [0, 1, 2, 3].forEach(seat => act(G, seat, 'seen'));
  act(G, G.turn, 'ready');
  act(G, G.turn, 'vote', { target: 2 });
  check('nobody gets a point for it', G.phase === 'result' && G.totals.every(points => points === 0));
  check('without surprises it never happens', Array.from({ length: 200 }, () => start(4)).every(game => !game.everybody));
}

/* The next game starts with new words. */
{
  let last = null;
  const seen = [];
  for (let k = 0; k < 20; k++) {
    last = start(3, { kinds: 1 }, { last });
    seen.push(last.word);
  }
  check('no word comes back until all have been used', new Set(seen).size === 20);
}

/* Somebody leaves a room. */
{
  const G = start(4, {}, { online: true });
  G.players[2].cpu = true;
  const due = engine.next(G);
  check('whoever is gone doesn\u2019t hold up the others', due.kind === 'cpu' && due.seat === 2 && engine.act(G, 2, engine.think(G, 2), createTools()) === true && !engine.waitingFor(G).includes(2));
}

console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
