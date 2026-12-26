/* Two servers and one store: rooms outlive the server that runs them, planned or not. */
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pretendStore } from '../../tools/pretend_store.mjs';
import { createLink } from '../../web/online/link.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [FRONT, ONE, TWO, STORE] = [8190, 8191, 8192, 8193];
const STORE_URL = process.env.STORE_URL || `redis://127.0.0.1:${STORE}`;
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 500)}`}`);
}

const wait = ms => new Promise(done => setTimeout(done, ms));

async function until(test, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return true;
    await wait(10);
  }
  return false;
}

const isUp = port => new Promise(done => {
  http.get({ port, path: '/healthz' }, res => done(res.statusCode === 200)).on('error', () => done(false));
});

async function startServer(port) {
  const child = spawn('node', ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), STORE_URL }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  while (!(await isUp(port))) await wait(50);
  return child;
}

/* Windows has no gentle stop, so the tests ask over their own line. */
const stopGently = child => child.send('leave');

const store = process.env.STORE_URL ? null : pretendStore(STORE);
const servers = { [ONE]: await startServer(ONE), [TWO]: await startServer(TWO) };

/* What stands in front of the servers: every new line goes to the next one that is up. */
let turn = 0;
let open = [ONE, TWO];
net.createServer(client => {
  const port = open[turn++ % open.length];
  const there = net.connect(port, '127.0.0.1');
  const end = () => { client.destroy(); there.destroy(); };
  client.on('error', end).on('close', end);
  there.on('error', end).on('close', end);
  client.pipe(there).pipe(client);
}).listen(FRONT);

function join(name, code = '') {
  const me = { name, state: null, moves: 0, code, lost: 0 };
  me.link = createLink({
    url: `ws://127.0.0.1:${FRONT}/ws`,
    hello: () => ({ role: 'player', code: me.code, open: !me.code, id: 'id-' + name, name }),
    onState(state) {
      me.state = state;
      me.code = state.code;
    },
    onEvent: event => { me.event = event; },
    onLost: lost => { me.lost += lost ? 1 : 0; }
  });
  me.host = (cmd, more = {}) => me.link.tell({ c: 'host', cmd, ...more });
  me.board = () => me.state.game.view.moves;
  me.drop = c => me.link.tell({ c: 'act', act: { a: 'drop', c }, at: me.state.game.view.at, mine: 0, round: me.state.game.round });
  return me;
}

let asha;
let ravi;
const columns = [0, 1, 2, 3, 4, 5, 6, 6, 5, 4, 3, 2, 1, 0, 1, 2, 3];
let played = 0;

async function playOne() {
  const me = played % 2 ? ravi : asha;
  await until(() => me.board().length === played);
  const tapped = performance.now();
  me.drop(columns[played]);
  played += 1;
  const fine = await until(() => asha.board().length === played && ravi.board().length === played);
  return fine ? performance.now() - tapped : Infinity;
}

try {
  asha = join('Asha');
  await until(() => asha.state);
  ravi = join('Ravi', asha.code);
  await until(() => ravi.state && asha.state.players.length === 2);
  check('two devices on two servers are in the same room', ravi.state && ravi.state.players.length === 2, [ravi.state, ravi.event]);
  asha.host('game', { game: 'connect4' });
  await until(() => ravi.state.settings.game === 'connect4');
  asha.host('start');
  await until(() => asha.state.phase === 'game' && ravi.state.phase === 'game');
  const times = [];
  for (let k = 0; k < 6; k++) times.push(await playOne());
  check(`moves pass between servers in a moment (${times.map(Math.round).join(', ')} ms)`, times.every(ms => ms < 120), times);

  const stats = [];
  for (const [name, stop] of [['an update', child => stopGently(child)], ['a crash', child => child.kill('SIGKILL')]]) {
    for (const port of [ONE, TWO]) {
      const other = port === ONE ? TWO : ONE;
      open = [other];
      const stopped = performance.now();
      stop(servers[port]);
      const back = await playOne();
      const took = Math.round(performance.now() - stopped);
      stats.push(took);
      check(`${name} of server ${port === ONE ? 1 : 2}: the same game goes on after ${took} ms, with every move`, back < Infinity && took < (name === 'a crash' ? 9000 : 1500) && asha.board().join() === columns.slice(0, played).join(), [asha.board(), took]);
      check(`${name}: both keep their seat, and Asha stays the host`, asha.state.host && asha.state.players.filter(player => player.online).length === 2, asha.state.players);
      servers[port] = await startServer(port);
      open = [ONE, TWO];
    }
  }
  if (store) {
    store.values.clear();
    await wait(1500);
    check('when the store loses everything, rooms go on and are saved again', (await playOne()) < 200 && [...store.values.keys()].some(key => key.startsWith('khelo:room:')), [...store.values.keys()]);
    open = [TWO];
    stopGently(servers[ONE]);
    const after = await playOne();
    open = [ONE, TWO];
    check('and still outlive their server', after < 1500 && asha.board().length === played, after);
  }
  check('nobody was told that a room is gone', !asha.event && !ravi.event, [asha.event, ravi.event]);
} finally {
  Object.values(servers).forEach(child => child.kill('SIGKILL'));
}
process.exit(failed ? 1 : 0);
