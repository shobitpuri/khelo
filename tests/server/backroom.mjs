/* The back room: only the owner gets in, strange reports count nothing, and the numbers are right. */
import http from 'node:http';
import Valkey from '../../server/node_modules/iovalkey/built/index.js';
import { createBackRoom } from '../../server/backroom.js';
import { createCounts } from '../../server/counts.js';
import { createShelf } from '../../server/shelf.js';
import { placeOf, readReport } from '../../server/report.js';
import { pretendStore } from '../../tools/pretend_store.mjs';
import { GAMES } from '../../web/app/registry.js';
import { deviceId } from './pretend_play.mjs';

const PORT = 8197;
const STORE = 8198;
const PASSWORD = 'chai and four dice';
const DAY_MS = 24 * 60 * 60 * 1000;
const games = Object.keys(GAMES);
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 500)}`}`);
}

const REPORT = { id: deviceId(1), game: 'chess', how: 'one', device: 'phone', seconds: 30, since: 60, level: 2, people: 1, cpus: 1, room: '', seen: [12], counts: true };
const report = change => readReport(JSON.stringify({ ...REPORT, ...change }), games);

/* ---------- what a device may say ---------- */

{
  check('a good report gets in', !!report({}));
  const strange = [{ id: 'x' }, { id: null }, { id: `${deviceId(1)}0` }, { game: 'carrom' }, { game: '__proto__' }, { game: ['chess'] }, { how: 'tv' }, { device: '<b>' }, { seconds: -1 }, { seconds: 41 }, { seconds: 1.5 }, { seconds: '30' }, { since: 1e9 }, { level: 9 }, { people: 0 }, { people: 99 }, { cpus: -1 }];
  check('strange reports do not', strange.every(change => report(change) === null), strange.filter(change => report(change)));
  check('nor anything that is not a report', ['', '{', 'null', '7', '[]', '"x"'].every(text => readReport(text, games) === null) && readReport(null, games) === null);
  check('strange extras are left out', report({ room: '<img>', seen: ['<b>'], won: 'yes' }).room === '' && !report({ seen: [1, 2, 3] }).seen.length && report({ won: 1 }).won === null);
  check('a name in a report goes nowhere', !JSON.stringify(report({ name: 'Asha' })).includes('Asha'));
}

/* ---------- where from ---------- */

{
  check('the city, or else the country', placeOf({ 'cf-ipcity': 'Pune', 'cf-ipcountry': 'IN' }) === 'Pune' && placeOf({ 'cf-ipcountry': 'IN' }) === 'India' && placeOf({}) === 'Unknown' && placeOf({ 'cf-ipcountry': 'XX' }) === 'Unknown');
  check('names with accents arrive whole', placeOf({ 'cf-ipcity': Buffer.from('São Paulo').toString('latin1') }) === 'São Paulo');
  check('a made-up city can not carry code', placeOf({ 'cf-ipcity': `<script>alert(1)</script>${'x'.repeat(90)}` }).length <= 40 && !/[<>()/]/.test(placeOf({ 'cf-ipcity': '<script>alert(1)</script>' })));
}

/* ---------- counting, in memory and in a store ---------- */

async function countsRight(where, shelf) {
  const clock = { now: Date.parse('2026-12-02T14:30:00Z') };
  const counts = createCounts({ shelf, zone: 'Asia/Kolkata', games, now: () => clock.now });
  const say = (change, place = 'Pune') => counts.count(report(change), place);

  /* Wednesday 2 December: three devices. */
  for (const n of [1, 2, 3]) await say({ id: deviceId(n), game: 'ludo', visit: true, started: true, seconds: 20 });
  /* A week later two of them come back, and one new device. */
  clock.now += 7 * DAY_MS;
  for (const n of [1, 2, 4]) await say({ id: deviceId(n), game: 'ludo', visit: true, seconds: 30 }, 'Delhi');
  /* And two weeks later one, who loses 11 games of chess against the computer, and wins one. */
  clock.now += 14 * DAY_MS;
  for (let n = 0; n < 12; n++) {
    await say({ game: 'chess', visit: n === 0, started: true, seconds: 0 });
    await say({ game: 'chess', ended: true, won: n === 0, since: 600, seconds: 40 });
  }
  await say({ id: deviceId(5), game: 'ludo', how: 'own', room: 'BCDF', people: 3, cpus: 0, since: 100, started: true, visit: true, seconds: 10 }, 'Delhi');
  await say({ id: deviceId(6), game: 'ludo', how: 'own', room: 'BCDF', people: 3, cpus: 0, since: 90, counts: false, started: true, seconds: 10 }, 'Toronto');

  const { tables, feed } = await counts.live();
  check(`${where}: a room is one game, with everyone's places`, tables.length === 1 && tables[0].people === 3 && tables[0].since === 100 && tables[0].places.sort().join() === 'Delhi,Toronto', tables);
  check(`${where}: device numbers and room codes stay out of the page`, !JSON.stringify({ tables, feed }).match(/BCDF|0{20}/), tables);
  check(`${where}: what just happened, newest first`, feed[0].game === 'ludo' && feed[0].what === 'start' && feed[1].what === 'end' && feed[1].since === 600, feed.slice(0, 2));

  const today = await counts.numbers(1);
  check(`${where}: time, visits, devices and new ones today`, today.played.seconds === 500 && today.visit.seconds === 250 && today.people.count === 3 && today.people.fresh === 2, [today.played, today.visit, today.people]);
  check(`${where}: the hour is the owner's own`, today.hours[20] === 500 && today.time.day === '2026-12-23', [today.hours, today.time]);
  const chess = today.games.find(({ id }) => id === 'chess');
  check(`${where}: games started, finished and how long they take`, chess.starts === 12 && chess.ends === 12 && chess.takes === 600, chess);
  const ludo = today.games.find(({ id }) => id === 'ludo');
  check(`${where}: one count for a whole room, and a running game isn't unfinished`, ludo.starts === 0 && ludo.seconds === 20, ludo);
  check(`${where}: chess against the computer is too hard`, today.rivals[0].verdict === 'hard' && today.rivals[0].fair === 0.5 && today.notes[0].kind === 'hard', today.rivals);

  const month = await counts.numbers(30);
  check(`${where}: a month counts every device once`, month.people.count === 6 && month.played.seconds === 650, [month.people, month.played]);
  const first = month.cohorts.find(({ week }) => week === '2026-11-30');
  check(`${where}: who came back, week by week`, first.people === 3 && first.back.join() === '3,2,0,1', month.cohorts);
  check(`${where}: places by time`, month.places[0][0] === 'Pune' && month.places.find(([place]) => place === 'Delhi')[1] === 100, month.places);

  clock.now += 80 * 1000;
  check(`${where}: who is gone leaves the list`, (await counts.live()).tables.length === 0);
  clock.now += 5 * 60 * 60 * 1000;
  const tomorrow = await counts.numbers(1);
  check(`${where}: a new day starts at midnight, and is compared with the same part of a usual day`, tomorrow.time.day === '2026-12-24' && tomorrow.played.seconds === 0 && tomorrow.played.before === 0, [tomorrow.time, tomorrow.played]);
  return counts;
}

await countsRight('in memory', createShelf());
const store = pretendStore(STORE);
const valkey = new Valkey(`redis://127.0.0.1:${STORE}`);
await countsRight('in a store', valkey);
valkey.disconnect();
store.close();

{
  const shelf = createShelf();
  const empty = await createCounts({ shelf, zone: 'Asia/Kolkata', games }).numbers(1);
  check('nothing counted yet: no comparisons, no errors', empty.played.before === null && empty.back.share === null && empty.visit.seconds === null && !empty.notes.length && empty.first === null, empty);
  check('it says when numbers would be lost', empty.kept === false);
}

/* ---------- getting in ---------- */

function open(password, route) {
  const heard = [];
  const counts = { count: async (...what) => heard.push(what), live: async () => ({ tables: [] }), numbers: async days => ({ days }) };
  const room = createBackRoom({ counts, games, password, route });
  const server = http.createServer((req, res) => room.takes(req, res) || (res.writeHead(302, { Location: '/' }), res.end())).listen(PORT);
  return { heard, close: () => new Promise(done => { server.closeAllConnections(); server.close(done); }) };
}

/* On a line of its own, because the server cuts it. */
const tellTooMuch = () => new Promise(done => {
  const request = http.request({ port: PORT, path: '/tally', method: 'POST', agent: false }, response => response.resume());
  request.on('error', () => {}).on('close', done);
  request.end('x'.repeat(500000));
});

/* Again when the line belonged to a server that is gone. */
function call(path, options = {}) {
  const ask = () => fetch(`http://127.0.0.1:${PORT}${path}`, { redirect: 'manual', ...options });
  return ask().catch(ask);
}
const signIn = (password, headers = {}, path = '/back-room') => call(path, { method: 'POST', body: new URLSearchParams({ password }), headers });
const withCookie = (cookie, path = '') => call(`/back-room${path}`, { headers: { cookie } });

for (const password of ['', 'too short']) {
  const room = open(password);
  const answers = await Promise.all([call('/back-room'), call('/back-room/live'), signIn(password)]);
  check(`${password ? 'a short' : 'no'} password: there is no back room`, answers.every(({ status }) => status === 302), answers.map(({ status }) => status));
  await room.close();
}

{
  const room = open(PASSWORD);
  const page = await call('/back-room');
  const text = await page.text();
  check('without the cookie there is only a password box', page.status === 200 && text.includes('type="password"') && !text.includes('page.js'), text.slice(0, 200));
  const inside = await Promise.all(['/live', '/numbers', '/page.js', '/page.css', '/charts.js', '/signin.html'].map(path => call(`/back-room${path}`)));
  check('and nothing else answers', inside.every(({ status }) => status === 401), inside.map(({ status }) => status));
  check('no page can frame it, keep it or index it', page.headers.get('x-frame-options') === 'DENY' && page.headers.get('cache-control') === 'no-store' && page.headers.get('x-robots-tag').includes('noindex'));

  const wrong = await signIn('chai and four dicf');
  check('a wrong password stays out', wrong.status === 401 && !wrong.headers.get('set-cookie'));
  const right = await signIn(PASSWORD, { 'cf-connecting-ip': '1.1.1.1' });
  const said = right.headers.get('set-cookie');
  const cookie = said.split(';')[0];
  check('the right one comes in', right.status === 303 && ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/back-room'].every(part => said.includes(part)), said);
  check('and sees everything', (await withCookie(cookie)).status === 200 && (await withCookie(cookie, '/live')).status === 200 && (await (await withCookie(cookie, '/numbers?days=7')).json()).days === 7);
  check('only 1, 7 or 30 days', (await (await withCookie(cookie, '/numbers?days=99999')).json()).days === 1);
  const [until, signature] = cookie.split('=')[1].split('.');
  const forged = [`${Number(until) + 1}.${signature}`, `${until}.${signature.replace(/.$/, last => (last === '0' ? '1' : '0'))}`, `${until}.`, '.', '', `${Date.now() - 1}.${signature}`];
  const tried = await Promise.all(forged.map(value => withCookie(`khelo-back-room=${value}`, '/live')));
  check('a changed cookie does not', tried.every(({ status }) => status === 401), tried.map(({ status }) => status));
  check('there is no way to other files', (await withCookie(cookie, '/..%2Fserver.js')).status === 404 && (await withCookie(cookie, '/__proto__')).status === 404);
  check('signing out takes the cookie away', (await call('/back-room/out', { method: 'POST', headers: { cookie } })).headers.get('set-cookie').includes('Max-Age=0'));

  for (let n = 0; n < 5; n++) await signIn('guess', { 'cf-connecting-ip': '2.2.2.2' });
  const late = await signIn(PASSWORD, { 'cf-connecting-ip': '2.2.2.2' });
  check('after five wrong tries that address has to wait', late.status === 429 && !late.headers.get('set-cookie'));
  check('but others do not', (await signIn(PASSWORD, { 'cf-connecting-ip': '3.3.3.3' })).status === 303);

  const tell = (body, headers) => call('/tally', { method: 'POST', body, headers });
  check('a report is heard, with its place', (await tell(JSON.stringify(REPORT), { 'cf-ipcountry': 'IN' })).status === 204 && room.heard[0][1] === 'India', room.heard);
  await tellTooMuch();
  check('a huge one is cut off, and the server goes on', room.heard.length === 1 && (await call('/back-room')).status === 200);
  const bad = await Promise.all([tell('{'), tell(''), tell(JSON.stringify({ ...REPORT, game: 'x' }))]);
  check('a bad one is not', bad.every(({ status }) => status === 400) && room.heard.length === 1, bad.map(({ status }) => status));
  const many = await Promise.all(Array.from({ length: 130 }, () => tell(JSON.stringify(REPORT), { 'cf-connecting-ip': '4.4.4.4' })));
  check('one address can not flood it', many.filter(({ status }) => status === 429).length === 10, many.map(({ status }) => status).slice(-12));
  await room.close();

  const changed = open('another long password');
  check('a new password signs everyone out', (await withCookie(cookie, '/live')).status === 401);
  await changed.close();

  const elsewhere = open(PASSWORD, '/the-verandah');
  check('the address can be changed', (await call('/the-verandah')).status === 200 && (await call('/back-room')).status === 302 && (await signIn(PASSWORD, {}, '/the-verandah')).headers.get('location') === '/the-verandah');
  await elsewhere.close();
}

console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
