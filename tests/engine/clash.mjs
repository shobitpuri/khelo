/* Colour Clash: the rules, the famous last card, and secrets. */
import { createTools } from '../../web/engine/tools.js';
import { createTable } from '../../web/engine/table.js';
import { engine } from '../../web/games/clash/engine.js';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const people = count => Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: 'P' + i, cpu: false }));

function deal(hands, more = {}, rules = {}) {
  const G = engine.setup({ players: people(hands.length), rules }, createTools());
  return Object.assign(G, { discard: ['R5.900'], color: 'R', hands, turn: 0, dir: 1 }, more);
}

const act = (G, seat, action) => engine.act(G, seat, action, createTools());
const play = (G, seat, id, color) => act(G, seat, { a: 'play', id, color });
const asked = (G, seat) => engine.remote(G, seat, false);

{
  const G = deal([['RD.901', 'B7.902'], ['G1.903', 'G2.904'], ['Y3.905']]);
  check('a card that matches neither colour nor number is refused', !play(G, 0, 'B7.902') && G.hands[0].length === 2 && G.turn === 0);
  play(G, 0, 'RD.901');
  check('+2 makes the next player draw two and miss a turn', G.hands[1].length === 4 && G.turn === 2, G.hands);
}

{
  const G = deal([['RR.901', 'KW.902', 'B1.903'], ['G1.904']]);
  play(G, 0, 'RR.901');
  check('with two players Reverse plays again', G.turn === 0);
  check('a Wild needs a colour', !play(G, 0, 'KW.902') && G.hands[0].length === 2);
  play(G, 0, 'KW.902', 'B');
  check('a Wild sets the chosen colour', G.color === 'B' && G.turn === 1, G.color);
}

{
  const G = deal([['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['Y3.906', 'Y4.907']]);
  check('with two cards you can call last card', asked(G, 0).buttons.some(button => button.label === 'Last card!'));
  play(G, 0, 'R1.901');
  check('forgetting to call leaves you open to a catch', G.exposed === 0);
  check('other players get a Catch button', /Catch/.test(asked(G, 2).ask.buttons[0].label));
  act(G, 2, { a: 'catch' });
  check('a caught player draws 2', G.hands[0].length === 3 && G.exposed === null, G.hands[0]);
}

{
  const G = deal([['R1.901', 'R2.902'], ['G1.903', 'G2.904'], ['Y3.906']]);
  act(G, 0, { a: 'call' });
  play(G, 0, 'R1.901');
  check('calling first keeps you safe', G.exposed === null && G.hands[0].length === 1);
}

{
  const G = deal([['R1.901', 'R2.902'], ['R7.903', 'G2.904'], ['Y3.906']]);
  play(G, 0, 'R1.901');
  act(G, 0, { a: 'call' });
  check('you can still call right after playing', G.exposed === null && G.called[0]);
}

{
  const G = deal([['R1.901', 'R2.902'], ['R7.903', 'G2.904', 'G3.905'], ['Y3.906']]);
  play(G, 0, 'R1.901');
  play(G, 1, 'R7.903');
  check('once the next player moves you are safe', G.exposed === null && G.hands[0].length === 1);
}

{
  const G = deal([['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['Y3.906', 'Y4.907']], {}, { catch: 4 });
  play(G, 0, 'R1.901');
  act(G, 2, { a: 'catch' });
  check('with the house rule at 4, a caught player draws 4', G.hands[0].length === 5);
}

{
  const G = deal([['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['Y3.906', 'Y4.907']], {}, { catch: 0 });
  const offered = asked(G, 0).buttons.some(button => button.label === 'Last card!');
  play(G, 0, 'R1.901');
  check('with the house rule off there is no call and no catch', !offered && G.exposed === null && !asked(G, 2).ask);
}

{
  const G = deal([['R1.901', 'R2.902'], ['G1.903'], ['Y3.906', 'Y4.907']], { drawn: 'R1.901' });
  const seen = JSON.stringify(engine.view(G, 1));
  const secrets = [...G.deck, ...G.hands[0], ...G.hands[2]].filter(id => seen.includes(`"${id}"`));
  check('a device never gets another player\u2019s cards, the deck, or a drawn card', !secrets.length && seen.includes('"G1.903"'), secrets);
  check('a big screen gets nobody\u2019s cards', !G.hands.flat().some(id => JSON.stringify(engine.view(G, -1)).includes(id)));
}

{
  const G = deal([['R1.901', 'B9.902'], ['G1.903', 'G2.904', 'G3.905']], { deck: ['Y4.950', 'R7.951'] });
  const offered = () => asked(G, 0).buttons.some(({ act: { a } }) => a === 'call');
  act(G, 0, { a: 'call' });
  play(G, 0, 'R1.901');
  check('last card: called in time, nobody can catch you', G.hands[0].length === 1 && G.exposed === null, G.exposed);
  Object.assign(G, { turn: 0, discard: ['R5.960'], color: 'R' });
  act(G, 0, { a: 'draw' });
  check('last card: after drawing you are asked to call again', G.hands[0].length === 2 && offered(), [G.hands[0], G.called]);
  play(G, 0, 'R7.951');
  check('last card: an old call doesn\u2019t count, you can be caught', G.hands[0].length === 1 && G.exposed === 0, [G.exposed, G.called]);
  act(G, 1, { a: 'catch' });
  check('last card: and caught you draw two', G.hands[0].length === 3, G.hands[0]);
}

{
  let caught = null;
  const players = [...people(1), ...Array.from({ length: 4 }, (_, i) => ({ id: 'c' + i, name: 'CPU ' + i, cpu: true }))];
  const table = createTable({ engine, think: engine.think, onChange: ({ steps }) => { caught = caught || steps.find(step => step.big === 'CAUGHT!'); } });
  table.restore({ ...deal([['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['G4.906', 'G5.907'], ['G6.908', 'G7.909'], ['G8.910', 'G9.911']]), players, level: 3 });
  table.resume();
  table.act(0, { a: 'play', id: 'R1.901' });
  await new Promise(done => setTimeout(done, 3000));
  check('CPUs catch a forgotten last card before the next turn', !!caught && table.state.hands[0].length === 3, table.state.hands[0]);
  table.stop();
}

process.exit(failed ? 1 : 0);
