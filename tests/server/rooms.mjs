/* Rooms on the server, through a bad network: people, roles, and every move exactly once. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBadNet } from '../../tools/bad_net.mjs';
import { createLink } from '../../web/online/link.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 8086;
const BAD = 8087;
const ONE_WAY = 45;
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 500)}`}`);
}

const wait = ms => new Promise(done => setTimeout(done, ms));

async function until(test, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return true;
    await wait(15);
  }
  return false;
}

const server = spawn('node', ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'ignore', 'inherit'] });
const badNet = createBadNet({ port: BAD, to: PORT, delay: ONE_WAY });
await wait(1200);

function join(name, { code = '', open = false, role = 'player', key = '', id = 'secret-' + name } = {}) {
  const me = { name, id, events: [], drops: [], lost: [], state: null };
  me.link = createLink({
    url: `ws://127.0.0.1:${BAD}/ws`,
    hello: () => ({ role, code: me.code || code, key: me.key || key, open: open && !me.code, id, name }),
    onState(state, message) {
      me.state = state;
      me.code = state.code;
      for (const step of message.steps) if (step.t === 'drop') me.drops.push({ c: step.c, r: step.r, at: performance.now() });
    },
    onEvent(event) {
      me.events.push(event);
      if (event.t === 'yours') me.key = event.key;
    },
    onLost: lost => me.lost.push([lost, performance.now()])
  });
  me.host = (cmd, more = {}) => me.link.tell({ c: 'host', cmd, ...more });
  me.drop = c => me.link.tell({ c: 'act', act: { a: 'drop', c }, at: me.state.game.view.at, mine: 0, round: me.state.game.round });
  return me;
}

try {
  const asha = join('Asha', { open: true });
  await until(() => asha.state);
  check('hosting a game opens a room, and the first one in is the host', asha.state && asha.state.host && /^[A-Z]{4}$/.test(asha.state.code), asha.state);
  check('without a big screen, devices show the real game', asha.state.table === true);
  const ravi = join('Ravi', { code: asha.state.code });
  await until(() => ravi.state && asha.state.players.length === 2);
  check('a friend joins and both see it', asha.state.players.map(p => p.name).join() === 'Asha,Ravi' && !ravi.state.host, asha.state.players);
  ravi.host('game', { game: 'connect4' });
  await wait(250);
  check('only the host picks the game', !asha.state.settings.game);
  asha.host('game', { game: 'connect4' });
  await until(() => [asha, ravi].every(({ state }) => state.settings.game === 'connect4'));
  check('no CPU player is added', asha.state.settings.cpus === 0 && asha.state.problem === '');
  check('nobody sees another person\u2019s secret id', !JSON.stringify(ravi.state).includes('secret-') && !JSON.stringify(asha.state).includes('secret-'));
  asha.host('start');
  await until(() => ravi.state.phase === 'game' && asha.state.phase === 'game');
  check('the game starts for both', asha.state.game.seat === 0 && ravi.state.game.seat === 1, [asha.state.game, ravi.state.game]);

  const trips = [];
  const both = [asha, ravi];
  const columns = [0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6];
  for (const [i, c] of columns.entries()) {
    const [me, other] = i % 2 ? [ravi, asha] : [asha, ravi];
    await until(() => me.state.game.view.moves.length === i);
    const tapped = performance.now();
    me.drop(c);
    me.drop(c);
    await until(() => other.drops.length === i + 1);
    trips.push(other.drops[i].at - tapped);
  }
  trips.sort((a, b) => a - b);
  const usual = trips[Math.floor(trips.length / 2)];
  check(`the other player sees a move after two trips (${Math.round(usual)} ms with ${ONE_WAY} ms each way)`, usual < ONE_WAY * 2 * 1.4 + 30, trips);
  await until(() => both.every(one => one.drops.length === columns.length));
  check('every double tap counted once', asha.drops.length === columns.length && ravi.drops.length === columns.length && asha.state.game.view.moves.length === columns.length, asha.state.game.view.moves);

  const back = [];
  for (const c of [0, 1, 2]) {
    const before = asha.drops.length;
    const me = both[asha.state.game.view.moves.length % 2];
    const cut = performance.now();
    badNet.cut();
    me.drop(c);
    await until(() => asha.drops.length === before + 1 && ravi.drops.length === before + 1);
    back.push(Math.round(performance.now() - cut));
    await until(() => asha.state.game.view.moves.length === ravi.state.game.view.moves.length);
  }
  check(`a line that dies quietly is back within 3 s, with the move that was made (${back.join(', ')} ms)`, back.every(ms => ms < 3000), back);
  const same = JSON.stringify(asha.drops.map(d => [d.c, d.r])) === JSON.stringify(ravi.drops.map(d => [d.c, d.r]));
  check('and both saw every move once, in the same order', same && asha.drops.length === columns.length + 3, [asha.drops.length, ravi.drops.length]);

  const screen = join('tv', { role: 'screen', id: 'tv-1' });
  await until(() => screen.state && screen.key);
  check('a big screen opens its own room', screen.state.players.length === 0 && screen.key.length === 32);
  const code = screen.state.code;
  const meera = join('Meera', { code });
  const kabir = join('Kabir', { code });
  await until(() => kabir.state && meera.state && meera.state.players.length === 2);
  check('with a big screen, devices know it', meera.state.table === false);
  const leader = meera.state.host ? meera : kabir;
  const second = leader === meera ? kabir : meera;
  leader.host('game', { game: 'connect4' });
  leader.host('start');
  await until(() => screen.state.phase === 'game' && second.state.phase === 'game');
  leader.link.stop();
  await until(() => second.state.host, 5000);
  check('when the host drops, the next player leads and the game goes on', second.state.host && second.state.phase === 'game');
  second.host('cpuFor', { id: second.state.seats.find(seat => seat.name === leader.name).id });
  await until(() => screen.state.game.view.players.some(p => p.cpu));
  check('a CPU can play for them', screen.state.game.view.players.filter(p => p.cpu).length === 1);
  await until(() => screen.state.game.view.moves.length === 1, 9000);
  check('and it does', screen.state.game.view.moves.length === 1);
  const again = join(leader.name, { code });
  await until(() => again.state && again.state.host);
  check('they come back to their seat and lead again', again.state.host && again.state.cpuPlaying && again.state.game.seat >= 0);
  again.link.tell({ c: 'reclaim' });
  await until(() => !again.state.cpuPlaying);
  check('and take the seat back from the CPU', !again.state.game.view.players[again.state.game.seat].cpu);

  const thief = join('Thief', { code, role: 'screen', key: 'wrong', id: 'tv-2' });
  await until(() => thief.state);
  check('a screen without the key gets a room of its own', thief.state.code !== code);
  const lostOne = join('Lost', { code: 'ZZZZ' });
  await until(() => lostOne.events.length);
  check('a wrong code is answered', lostOne.events[0].reason === 'no-room');
  const twin = join('Asha', { code: asha.state.code });
  await until(() => asha.events.some(event => event.t === 'elsewhere'));
  check('the same person in another tab takes over', asha.events.some(event => event.t === 'elsewhere') && twin.state.game.seat === 0);
} finally {
  server.kill();
}

process.exit(failed ? 1 : 0);
