/* What accounts bring: results, friends, boards, saves, and games in rooms that go on another day. */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLink } from '../../web/online/link.js';
import { pretendDatabase } from './pretend_database.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const Socket = createRequire(path.join(ROOT, 'server/'))('ws');
const [PORT, DB_PORT] = [8174, 8175];
const HERE = `http://127.0.0.1:${PORT}`;
const GOOD = 'mango lassi monsoon';
const cookies = {};
let failed = 0;

/* Node has no cookie jar: whose line it is stands in the address. */
globalThis.WebSocket = class extends Socket {
  constructor(url) {
    const as = new URL(url).searchParams.get('as');
    super(url, { headers: { origin: HERE, ...(cookies[as] && { cookie: cookies[as] }) } });
  }
};

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)?.slice(0, 700)}`}`);
}

const wait = ms => new Promise(done => setTimeout(done, ms));

async function until(test, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return true;
    await wait(40);
  }
  return false;
}

async function ask(as, url, said = null) {
  const response = await fetch(`${HERE}/me${url}`, {
    method: said ? 'POST' : 'GET',
    headers: { cookie: cookies[as] || '', ...(said && { origin: HERE, 'content-type': 'application/json' }) },
    body: said ? JSON.stringify(said) : undefined
  });
  const set = response.headers.get('set-cookie');
  if (set) cookies[as] = set.split(';')[0];
  return { status: response.status, body: await response.json() };
}
const get = async (as, url) => (await ask(as, url)).body;

function sit(name, { code = '', as = name, id = 'device-' + name } = {}) {
  const me = { name, state: null, events: [], code };
  me.link = createLink({
    url: `ws://127.0.0.1:${PORT}/ws?as=${encodeURIComponent(as)}`,
    hello: () => ({ role: 'player', open: !me.code, code: me.code, id, name }),
    onState(state) {
      me.state = state;
      me.code = state.code;
    },
    onEvent: event => me.events.push(event)
  });
  me.host = (cmd, more = {}) => me.link.tell({ c: 'host', cmd, ...more });
  me.drop = c => me.link.tell({ c: 'act', act: { a: 'drop', c }, at: me.state.game.view.at, mine: 0, round: me.state.game.round });
  me.kept = how => me.events.some(event => event.t === 'kept' && event.how === how);
  me.seat = () => me.state.game.seat;
  me.moves = () => me.state.game.view.moves.length;
  return me;
}

async function playConnect4(host, others, columns, from = 0) {
  for (const [k, c] of columns.entries()) {
    const all = [host, ...others];
    await until(() => all.every(one => one.state && one.state.phase === 'game' && one.moves() === from + k));
    all.find(one => one.seat() === (from + k) % 2).drop(c);
  }
  await until(() => [host, ...others].every(one => one.moves() === from + columns.length));
}

async function startConnect4(host) {
  host.host('game', { game: 'connect4' });
  await until(() => host.state.settings.game === 'connect4' && !host.state.problem);
  host.host('start');
  await until(() => host.state.phase === 'game');
}

const database = await pretendDatabase(DB_PORT);
const run = () => spawn('node', ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATABASE_LINES: '1', DATABASE_URL: database.url }, stdio: ['ignore', 'ignore', 'inherit'] });
let server = run();
const isUp = () => until(async () => (await fetch(`${HERE}/me`).then(r => r.json(), () => ({}))).on === true);
await isUp();
for (const name of ['Asha', 'Ravi', 'Meera']) await ask(name, '/join', { name, password: GOOD });

const WIN = [0, 1, 0, 1, 0, 1, 0];

try {
  /* ---------- friends ---------- */
  check('a friend is asked by name', (await ask('Asha', '/friends', { ask: 'ravi' })).body.asked[0].name === 'Ravi');
  check('nobody becomes a friend without saying yes', (await get('Asha', '/friends')).friends.length === 0);
  const { asking } = await get('Ravi', '/friends');
  check('the other one sees it, also as news', asking[0].name === 'Asha' && (await get('Ravi', '/news')).unread === 1);
  await ask('Ravi', '/friends', { agree: asking[0].id });
  check('after a yes they are friends', (await get('Asha', '/friends')).friends[0].name === 'Ravi' && (await get('Ravi', '/friends')).friends[0].name === 'Asha');
  const strange = await Promise.all([{ ask: 'Asha' }, { ask: 'Nobody Here' }, { ask: { a: 1 } }, { askId: 999 }].map(said => ask('Asha', '/friends', said)));
  check('not yourself, nor somebody who isn\u2019t there', strange.every(({ status }) => status >= 400 && status < 500), strange);

  /* ---------- a game in a room ---------- */
  const asha = sit('Asha');
  await until(() => asha.state);
  const ravi = sit('Ravi', { code: asha.code });
  await until(() => asha.state.players.length === 2);
  check('nobody in the room is told who has an account', !/account|device-/.test(JSON.stringify([asha.state, ravi.state])), asha.state);
  await startConnect4(asha);
  await playConnect4(asha, [ravi], WIN);
  await until(async () => (await get('Asha', '/scores')).numbers.plays === 1);
  const [won, lost] = [await get('Asha', '/scores'), await get('Ravi', '/scores')];
  check('the end counts for both: one win, one loss', won.numbers.wins === 1 && lost.numbers.wins === 0 && lost.numbers.plays === 1, [won.numbers, lost.numbers]);
  check('history says who played, and where everybody came', won.history[0].seats.map(({ name, place, me }) => [name, place, me]).join() === 'Asha,1,true,Ravi,2,false', won.history);
  check('achievements come by themselves', ['first', 'win1', 'together'].every(id => won.awards.some(({ award }) => award === id)), won.awards);
  const news = await get('Asha', '/news');
  check('they are news once', news.awards.includes('win1') && (await get('Asha', '/news')).awards.length === 0, news);
  const { friends: [friend] } = await get('Ravi', '/friends');
  check('friends see how it went between them', friend.games === 1 && friend.mine === 0 && friend.theirs === 1, friend);
  const board = await get('Ravi', '/board?who=friends&time=week');
  check('this week\u2019s board has both', board.rows.map(({ name, value, more, me }) => [name, value, more, me]).join() === 'Asha,1,1,false,Ravi,0,1,true', board);
  check('nobody gets a rating or a rank', !/rating|rank|elo/i.test(JSON.stringify([board, won, news])));

  await ask('Asha', '/change', { sees: 'me' });
  check('whoever wants to be seen by nobody is off the boards', (await get('Ravi', '/board?who=everyone')).rows.map(({ name }) => name).join() === 'Ravi' && (await get('Asha', '/board')).rows.length === 2);
  await ask('Asha', '/change', { sees: 'friends' });
  await ask('Meera', '/friends', {});
  check('friends only means friends only', (await get('Ravi', '/board')).rows.length === 2 && !(await get('Meera', '/board?who=everyone')).rows.some(({ name }) => name === 'Asha'));
  await ask('Asha', '/change', { sees: 'everyone' });

  /* ---------- another day ---------- */
  asha.host('again');
  await until(() => asha.state.game.round === 2 && ravi.state.game.round === 2 && asha.moves() === 0);
  await playConnect4(asha, [ravi], [3, 3, 4]);
  check('the host may keep the game, others can\u2019t', asha.state.mayKeep === true && ravi.state.mayKeep === false);
  const [ashaSat, raviSat] = [asha.seat(), ravi.seat()];
  asha.host('later');
  check('the host keeps the game for another day', await until(() => asha.kept('kept') && ravi.kept('kept') && asha.state.phase === 'lobby'), asha.events);
  asha.link.bye();
  ravi.link.bye();
  const { keeps: [kept] } = await get('Ravi', '/keeps');
  check('it waits for everybody who played', kept.game === 'connect4' && !kept.old && !kept.live && kept.seats.length === 2 && (await get('Asha', '/news')).keeps === 1 && (await get('Meera', '/keeps')).keeps.length === 0, kept);
  check('and gives no device or account away', !/mark|account|device/.test(JSON.stringify(kept)), kept);

  server.kill();
  await wait(700);
  server = run();
  await isUp();

  /* Ravi brings it back from another device. Asha doesn't come. */
  const later = sit('Ravi R', { as: 'Ravi', id: 'another-phone' });
  await until(() => later.state);
  later.host('bringBack', { id: kept.id });
  await until(() => later.state.waiting);
  check('days later, after a new server, it comes back', later.state.waiting.game === 'connect4' && later.state.waiting.seats.find(({ here }) => here).name === 'Ravi', later.state.waiting);
  const meera = sit('Meera', { code: later.code });
  await until(() => meera.state);
  meera.host('goOn');
  await wait(150);
  check('only the host goes on', later.state.phase === 'lobby');
  const second = sit('Ravi', { as: 'Ravi', id: 'third-phone' });
  await until(() => second.state);
  second.host('bringBack', { id: kept.id });
  check('nobody plays it twice at once', await until(() => second.events.some(({ how, code }) => how === 'live' && code === later.code)), second.events);
  second.link.bye();
  later.host('goOn');
  await until(() => later.state.phase === 'game');
  check('the game goes on where it was, in the same seat', later.moves() >= 3 && later.seat() === raviSat && later.state.game.view.moves.slice(0, 3).join() === '3,3,4', later.state.game.view.moves);
  check('the CPU plays for who isn\u2019t here', later.state.seats.find(({ name }) => name === 'Asha').cpuFor === true, later.state.seats);
  check('somebody new only watches', meera.state.seated === false);
  const back = sit('Asha', { code: later.code, id: 'new-tablet' });
  await until(() => back.state && back.state.phase === 'game');
  check('coming late, I find my seat', back.seat() === ashaSat && back.state.cpuPlaying === true, back.state.seats);
  back.link.tell({ c: 'reclaim' });
  check('and take it back', await until(() => back.state.cpuPlaying === false));

  /* ---------- everybody just leaves ---------- */
  [later, back, meera].forEach(one => one.link.bye());
  check('when everybody leaves, it is kept by itself', await until(async () => (await get('Asha', '/keeps')).keeps.length === 1));
  const again = sit('Asha', {});
  await until(() => again.state);
  await until(async () => !(await get('Asha', '/keeps')).keeps[0].live, 1500);
  const [now] = (await get('Asha', '/keeps')).keeps;
  check('its room still runs for a moment, and says so', now.live === later.code, now);
  again.link.bye();
  const home = sit('Asha', { code: now.live, id: 'new-tablet' });
  await until(() => home.state && home.state.phase === 'game');
  check('so I am right back in it', home.state.phase === 'game' && home.seat() === ashaSat, home.state);
  home.host('lobby');
  check('ending a game on purpose forgets it', await until(async () => (await get('Asha', '/keeps')).keeps.length === 0));
  home.host('bringBack', { id: kept.id });
  check('a game that is gone says so', await until(() => home.kept('gone')));
  home.link.bye();

  /* ---------- guests ---------- */
  const host = sit('Meera');
  await until(() => host.state);
  const guest = sit('Dada', { code: host.code, as: '' });
  await until(() => host.state.players.length === 2);
  await startConnect4(host);
  await playConnect4(host, [guest], [2, 2, 2]);
  const guestSat = guest.seat();
  host.host('later');
  await until(() => host.kept('kept'));
  guest.link.bye();
  const [withGuest] = (await get('Meera', '/keeps')).keeps;
  host.host('bringBack', { id: withGuest.id });
  await until(() => host.state.waiting);
  const sameGuest = sit('dada ', { code: host.code, as: '', id: 'other-device' });
  await until(() => sameGuest.state && sameGuest.state.waiting);
  check('a guest finds the old seat by name', sameGuest.state.waiting.seats.filter(({ here }) => here).length === 2, sameGuest.state.waiting);
  sameGuest.link.bye();
  const renamed = sit('Grandpa', { code: host.code, as: '', id: 'third-device' });
  await until(() => renamed.state && renamed.state.waiting && renamed.state.waiting.seats.some(({ free }) => free));
  renamed.link.tell({ c: 'sit', id: renamed.state.waiting.seats.find(({ name }) => name === 'Meera').id });
  await wait(150);
  check('nobody can take the seat of an account', renamed.state.waiting.seats.filter(({ here }) => here).length === 1);
  renamed.link.tell({ c: 'sit', id: renamed.state.waiting.seats.find(({ free }) => free).id });
  await until(() => renamed.state.waiting.seats.every(({ here }) => here));
  host.host('goOn');
  await until(() => renamed.state.phase === 'game');
  check('but a guest\u2019s seat can be picked', renamed.seat() === guestSat && !host.state.seats.some(({ cpuFor }) => cpuFor), host.state.seats);
  [host, renamed].forEach(one => one.link.bye());

  /* ---------- away: the database, not the game ---------- */
  await wait(300);
  const [a, b] = [sit('Asha'), null];
  await until(() => a.state);
  const c = sit('Ravi', { code: a.code });
  await until(() => a.state.players.length === 2);
  await startConnect4(a);
  await playConnect4(a, [c], WIN.slice(0, 4));
  await database.vanish();
  a.host('later');
  check('without the database the host hears that it can\u2019t be kept, and the game goes on', await until(() => a.kept('failed')) && a.state.phase === 'game', a.events);
  await playConnect4(a, [c], WIN.slice(4), 4);
  check('the game ends as always', a.state.over === true);
  await database.comeBack();
  check('its result waited in line', await until(async () => (await get('Asha', '/scores')).numbers?.wins === 2, 15000), (await get('Asha', '/scores')).numbers);
  [a, c].forEach(one => one.link.bye());

  /* ---------- one screen ---------- */
  const play = (key, more) => ({ key, game: 'sudoku', seconds: 300, players: 1, place: 1, result: 1, variant: 'Easy', points: 150, ...more });
  await ask('Ravi', '/plays', { plays: [play('1'), play('1', { points: 400 }), play('2', { points: 210 })] });
  const mine = await get('Ravi', '/scores');
  check('puzzles count once each, and the best is kept', mine.bests.length === 1 && mine.bests[0].points === 210 && mine.numbers.games.sudoku.cleared === 2, mine.bests);
  const junk = [play('3', { game: 'constructor' }), play('4', { points: 1e9 }), play('5', { seconds: -1 }), play('6', { players: 99 }), play('7', { variant: '<b>' }), play('8', { result: 5 }), null, 'x', play('9', { game: 'ludo' })];
  await ask('Ravi', '/plays', { plays: junk });
  check('made-up games stay out', (await get('Ravi', '/scores')).numbers.plays === mine.numbers.plays && (await ask('Ravi', '/plays', { plays: 'all' })).status === 400);
  check('friends compare puzzles, others don\u2019t see them', (await get('Asha', '/board?game=sudoku&variant=Easy&who=everyone')).rows[0].value === 210 && (await get('Meera', '/board?game=sudoku&variant=Easy&who=everyone')).rows.length === 0);
  check('a board of a game that isn\u2019t there is refused', (await ask('Ravi', '/board?game=__proto__')).status === 400);

  /* ---------- the same on every device ---------- */
  const first = (await ask('Ravi', '/saves', { name: 'ludo-v1', value: '{"a":1}', seen: 0, age: 0 })).body;
  const all = await get('Ravi', '/saves?since=0');
  check('a game in progress is there for my other devices', all.saves.length === 1 && all.saves[0].value === '{"a":1}', all);
  await wait(30);
  const next = (await ask('Ravi', '/saves', { name: 'ludo-v1', value: '{"a":2}', seen: first.rev, age: 0 })).body;
  check('going on changes it', next.rev > first.rev && (await get('Ravi', `/saves?since=${first.rev}`)).saves[0].value === '{"a":2}');
  const old = (await ask('Ravi', '/saves', { name: 'ludo-v1', value: '{"old":1}', seen: first.rev, age: 3600 })).body;
  check('an older one from a device that was away doesn\u2019t win', old.newer && old.newer.value === '{"a":2}', old);
  const bad = await Promise.all([{ name: 'khelo-me', value: 'x' }, { name: 'ludo-v1', value: { a: 1 } }, { name: 'ludo-v1', value: 'x'.repeat(230000) }].map(said => ask('Ravi', '/saves', said)));
  check('nothing else can be saved', bad.every(({ status }) => status >= 400), bad.map(({ status }) => status));
  check('others don\u2019t get my games', (await get('Meera', '/saves?since=0')).saves.length === 0);

  const copy = await get('Ravi', '/copy');
  check('a copy has everything about me and no secrets', copy.account.name === 'Ravi' && copy.friends[0] === 'Asha' && !/scrypt|password|recovery|token/.test(JSON.stringify(copy)), Object.keys(copy));
  check('a guest gets none of it', (await Promise.all(['/scores', '/friends', '/keeps', '/saves', '/copy', '/news', '/board', '/online', '/notices'].map(url => ask('', url)))).every(({ status }) => status === 401));

  /* ---------- gone ---------- */
  await ask('Ravi', '/delete', { password: GOOD });
  const after = await get('Asha', '/scores');
  check('whoever deletes the account has no name any more', !JSON.stringify([after, await get('Asha', '/friends'), await get('Asha', '/board')]).includes('Ravi') && after.history[0].seats.some(({ name }) => name === 'Someone'), after.history[0]);
} catch (error) {
  check('the test ran to its end', false, error.stack);
}

const stopped = new Promise(done => server.on('exit', done));
server.kill();
await stopped;
await database.close();
console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
