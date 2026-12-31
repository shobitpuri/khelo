/* Who is online, and what they are told at once: friends, invitations, and nothing to strangers. */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pretendDatabase } from './pretend_database.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const Socket = createRequire(path.join(ROOT, 'server/'))('ws');
const [PORT, DB_PORT] = [8177, 8178];
const HERE = `http://127.0.0.1:${PORT}`;
const cookies = {};
const ids = {};
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)?.slice(0, 600)}`}`);
}

const wait = ms => new Promise(done => setTimeout(done, ms));

async function until(test, ms = 6000) {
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

/* A page of somebody who is logged in. */
async function page(as) {
  const heard = [];
  const socket = new Socket(`ws://127.0.0.1:${PORT}/ws`, { headers: { origin: HERE, cookie: cookies[as] || '' } });
  socket.on('message', raw => heard.push(JSON.parse(raw)));
  await new Promise(done => socket.on('open', done));
  const say = message => socket.send(JSON.stringify(message));
  say({ t: 'hello', role: 'me' });
  await until(() => heard.length);
  return { heard, say, close: () => socket.close(), notices: () => heard.filter(({ t }) => t === 'notice').map(({ notice }) => notice), came: () => heard.filter(({ came }) => came).map(({ came }) => came.name) };
}

const database = await pretendDatabase(DB_PORT);
const server = spawn('node', ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATABASE_LINES: '1', DATABASE_URL: database.url }, stdio: ['ignore', 'ignore', 'inherit'] });
await until(async () => (await fetch(`${HERE}/me`).then(r => r.json(), () => ({}))).on === true, 15000);
for (const name of ['Asha', 'Ravi', 'Meera']) ids[name] = (await ask(name, '/join', { name, password: 'mango lassi monsoon' })).body.me.id;
const names = people => people.map(({ name }) => name).join();

try {
  const guest = await page('nobody');
  check('a guest is not listed and hears nothing', guest.heard[0].reason === 'guest', guest.heard);

  const asha = await page('Asha');
  check('alone, nobody else is online', names((await get('Asha', '/online')).others) === '');
  const ravi = await page('Ravi');
  await until(async () => names((await get('Asha', '/online')).others) === 'Ravi');
  const seen = await get('Asha', '/online');
  check('others who are logged in show, with name and picture only', names(seen.others) === 'Ravi' && Object.keys(seen.others[0]).sort().join() === 'asked,face,id,name', seen);
  check('strangers don\u2019t hear that somebody comes', asha.came().length === 0, asha.heard);

  await ask('Asha', '/friends', { askId: ids.Ravi });
  await until(() => ravi.notices().length);
  check('somebody online can be asked, and hears it at once', ravi.notices()[0].kind === 'ask' && ravi.notices()[0].name === 'Asha', ravi.heard);
  await ask('Asha', '/friends', { askId: ids.Ravi });
  await wait(300);
  check('asking twice is told once', ravi.notices().length === 1);
  check('the question waits in the list', (await get('Ravi', '/news')).unread === 1);
  await ask('Ravi', '/friends', { agree: ids.Asha });
  await until(() => asha.notices().length);
  check('the yes comes back', asha.notices()[0].kind === 'yes' && asha.notices()[0].name === 'Ravi', asha.heard);
  check('a question that is answered is gone', (await get('Ravi', '/notices')).notices.length === 0);

  ravi.say({ t: 'doing', game: 'ludo' });
  await until(async () => (await get('Asha', '/online')).friends[0]?.doing === 'ludo');
  check('friends see what you play', (await get('Asha', '/online')).friends[0].doing === 'ludo' && (await get('Asha', '/online')).others.length === 0);
  const meera = await page('Meera');
  check('others don\u2019t', !JSON.stringify(await get('Meera', '/online')).includes('ludo'), await get('Meera', '/online'));
  ravi.say({ t: 'doing', game: '__proto__' });
  await until(async () => (await get('Asha', '/online')).friends[0]?.doing === '');
  check('nonsense is no game', (await get('Asha', '/online')).friends[0].doing === '');

  check('a friend can be invited', (await ask('Asha', '/invite', { id: ids.Ravi, code: 'BCDF', game: 'ludo' })).status === 200);
  await until(() => ravi.notices().length === 2);
  const invitation = ravi.notices()[1];
  check('with the room and the game', invitation.kind === 'invite' && invitation.room === 'BCDF' && invitation.game === 'ludo' && invitation.name === 'Asha', invitation);
  const wrong = await Promise.all([{ id: ids.Meera, code: 'BCDF' }, { id: ids.Ravi, code: '<b>' }, { id: 'x', code: 'BCDF' }].map(said => ask('Asha', '/invite', said)));
  check('strangers can\u2019t, nor to no room', wrong.every(({ status }) => status >= 400 && status < 500) && meera.notices().length === 0, wrong);
  await ask('Ravi', '/notices', { read: true });
  check('seen is seen', (await get('Ravi', '/news')).unread === 0 && (await get('Ravi', '/notices')).notices[0].read === true);

  await ask('Ravi', '/change', { shown: 'nobody' });
  check('whoever hides is not online, for friends either', names((await get('Asha', '/online')).friends) === '' && names((await get('Meera', '/online')).others) === 'Asha', [await get('Asha', '/online'), await get('Meera', '/online')]);
  await ask('Ravi', '/change', { shown: 'friends' });
  check('or only friends see them', names((await get('Asha', '/online')).friends) === 'Ravi' && names((await get('Meera', '/online')).others) === 'Asha');

  ravi.close();
  await wait(1000);
  check('a page that loads again is not gone', names((await get('Asha', '/online')).friends) === 'Ravi');
  await until(async () => !(await get('Asha', '/online')).friends.length, 12000);
  check('whoever leaves is gone soon', !(await get('Asha', '/online')).friends.length);
  const again = await page('Ravi');
  await until(() => asha.came().length, 3000);
  check('a friend who comes is told, but not every time', asha.came().length <= 1 && again.heard[0].t === 'here', asha.heard);

  /* Another server wrote it: this one finds it. */
  await database.db.query(`insert into notices (person, kind, by, game) values (${ids.Asha}, 'goon', ${ids.Ravi}, 'ludo')`);
  check('news from another server comes too', await until(() => asha.notices().some(({ kind }) => kind === 'goon'), 9000), asha.notices());
} catch (error) {
  check('the test ran to its end', false, error.stack);
}

const stopped = new Promise(done => server.on('exit', done));
server.kill();
await stopped;
await database.close();
console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
