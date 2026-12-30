/* Accounts: getting in, staying out, getting back in. And Khelo without a database, or with one that goes away. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLink } from '../../web/online/link.js';
import { pretendDatabase } from './pretend_database.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [PORT, DB_PORT, BARE] = [8171, 8172, 8173];
const HERE = `http://127.0.0.1:${PORT}`;
const OWNER = 'chai and four dice';
const GOOD = 'mango lassi monsoon';
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)?.slice(0, 500)}`}`);
}

const wait = ms => new Promise(done => setTimeout(done, ms));

async function until(test, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return true;
    await wait(60);
  }
  return false;
}

const run = (port, env) => spawn('node', ['server/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), BACK_ROOM_PASSWORD: OWNER, ...env }, stdio: ['ignore', 'ignore', 'pipe'] });

/* A browser: keeps its cookie, and says where it comes from. */
function browser({ at = HERE, address = `10.0.0.${Math.floor(Math.random() * 250)}`, agent = 'Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Safari/537.36' } = {}) {
  const me = { cookie: '', set: '' };
  me.ask = async (method, url, said, headers = {}) => {
    const response = await fetch(at + url, {
      method,
      redirect: 'manual',
      headers: { cookie: me.cookie, 'user-agent': agent, 'cf-connecting-ip': address, ...(method === 'POST' ? { origin: at, 'content-type': 'application/json' } : {}), ...headers },
      body: method === 'POST' ? (typeof said === 'string' ? said : JSON.stringify(said || {})) : undefined
    });
    const set = response.headers.get('set-cookie');
    if (set) [me.set, me.cookie] = [set, set.split(';')[0]];
    const text = await response.text();
    let body = text;
    try { body = JSON.parse(text); } catch (error) {}
    return { status: response.status, body, headers: response.headers };
  };
  me.get = (url, headers) => me.ask('GET', url, null, headers);
  me.post = (url, said, headers) => me.ask('POST', url, said, headers);
  return me;
}

/* A guest opens a room and starts a game. */
async function guestsCanPlay(port, label) {
  let state = null;
  const link = createLink({ url: `ws://127.0.0.1:${port}/ws`, hello: () => ({ role: 'player', open: !state, code: state ? state.code : '', id: 'guest-' + label, name: 'Guest' }), onState: next => { state = next; } });
  const opened = await until(() => state);
  link.tell({ c: 'host', cmd: 'game', game: 'ludo' });
  link.tell({ c: 'host', cmd: 'cpus', count: 1 });
  link.tell({ c: 'host', cmd: 'start' });
  const plays = await until(() => state && state.phase === 'game');
  link.bye();
  return opened && plays;
}

/* ---------- without a database ---------- */

const bare = run(BARE, {});
await until(() => fetch(`http://127.0.0.1:${BARE}/healthz`).then(r => r.ok, () => false));
{
  const guest = browser({ at: `http://127.0.0.1:${BARE}` });
  check('without a database there are no accounts', (await guest.get('/me')).body.on === false);
  check('and nobody can make one', (await guest.post('/me/join', { name: 'Asha', password: GOOD })).body.on === false);
  check('and people play as before', await guestsCanPlay(BARE, 'bare'));
}
bare.kill();

/* ---------- a database that comes later ---------- */

const complaints = [];
const server = run(PORT, { DATABASE_LINES: '1', DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${DB_PORT}/postgres` });
server.stderr.on('data', data => complaints.push(String(data)));
await until(() => fetch(`${HERE}/healthz`).then(r => r.ok, () => false));
{
  const early = await browser().get('/me');
  check('the server starts without waiting for the database', early.status === 503 && early.body.on === false, early);
  check('guests play while it is not there', await guestsCanPlay(PORT, 'early'));
}
const database = await pretendDatabase(DB_PORT);
check('accounts open by themselves when it comes', await until(async () => (await browser().get('/me')).body.on === true));
check('it complained once, not every time', complaints.join('').split('does not answer').length === 2, complaints);

/* ---------- signing up ---------- */

const asha = browser();
const joined = await asha.post('/me/join', { name: '  Asha   K ', password: GOOD, face: 'tiger' }, { 'x-forwarded-proto': 'https' });
const { recovery } = joined.body;
check('somebody signs up', joined.status === 200 && joined.body.me.name === 'Asha K' && joined.body.me.face === 'tiger' && /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(recovery), joined);
check('the cookie can\u2019t be read by a page or sent by another site', /HttpOnly/.test(asha.set) && /SameSite=Lax/.test(asha.set) && /Secure/.test(asha.set) && /Path=\//.test(asha.set), asha.set);
check('and is remembered', (await asha.get('/me')).body.me.name === 'Asha K');
check('a guest is nobody', (await browser().get('/me')).body.me === null);
{
  const say = async (name, password = GOOD) => (await browser().post('/me/join', { name, password })).status;
  check('a name is taken, however it is written', (await Promise.all(['asha k', 'ASHAK', 'Asha.K', '\uFF21sha K'].map(name => say(name)))).every(status => status === 409));
  const strange = ['', 'A', 'x'.repeat(17), '<b>Ravi</b>', 'Ra\u202Evi', '\u200B\u200B', '---', 'Khelo Team', 'admin', 'CPU 2', null, { a: 1 }, ['Ravi']];
  const answers = await Promise.all(strange.map(name => say(name)));
  check('strange names stay out', answers.every(status => status === 400), answers);
  const weak = ['', 'short', '12345678', 'aaaaaaaaa', 'Password123', 'cricket123', 'x'.repeat(201), null, 12345678901];
  const weakly = await Promise.all(weak.map(password => say('Ravi', password)));
  check('so do passwords anybody can guess', weakly.every(status => status === 400), weakly);
  check('or the name itself', (await say('Ravindranath', 'ravindranath1')) === 400);
  check('names in any script are fine', (await say('\u0906\u0936\u093E')) === 200);
}
{
  const { rows: [row] } = await database.db.query("select * from people where name = 'Asha K'");
  const { rows: [session] } = await database.db.query('select * from sessions where person = $1', [row.id]);
  check('the database has no password, code or token to steal', !JSON.stringify(row).includes('mango') && /^scrypt\./.test(row.password) && !Buffer.from(session.token).toString('utf8').includes(asha.cookie.split('=')[1].slice(0, 12)) && session.token.length === 32);
}

/* ---------- logging in ---------- */

const laptop = browser({ agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36' });
check('and logs in on a second device, by any spelling', (await laptop.post('/me/in', { name: 'ashak', password: GOOD })).status === 200);
{
  const wrong = await browser().post('/me/in', { name: 'Asha K', password: 'something else' });
  const nobody = await browser().post('/me/in', { name: 'Nobody Here', password: 'something else' });
  check('a wrong password and a wrong name sound the same', wrong.status === 401 && nobody.status === 401 && wrong.body.problem === nobody.body.problem, [wrong, nobody]);
  const odd = await Promise.all([{ name: "' or 1=1 --", password: "' or 1=1 --" }, { name: { $ne: 1 }, password: { $ne: 1 } }, {}, { name: 'Asha K' }, { name: 'Asha K', password: null }].map(said => browser().post('/me/in', said)));
  check('tricks don\u2019t get in', odd.every(({ status }) => status === 401), odd.map(({ status }) => status));
  const thief = browser();
  thief.cookie = `khelo-me=${'A'.repeat(43)}`;
  check('nor does a made-up cookie', (await thief.get('/me')).body.me === null && (await thief.get('/me/devices')).status === 401);
}
{
  const times = async name => {
    const at = performance.now();
    await browser().post('/me/in', { name, password: 'wrong wrong wrong' });
    return performance.now() - at;
  };
  const [known, unknown] = [[], []];
  for (let k = 0; k < 5; k++) {
    known.push(await times('\u0906\u0936\u093E'));
    unknown.push(await times(`stranger ${k}`));
  }
  const middle = list => list.sort((a, b) => a - b)[2];
  check('it takes as long for a name nobody has', middle(unknown) > middle(known) * 0.5, [middle(known), middle(unknown)]);
}

/* ---------- other sites, too many tries, nonsense ---------- */

{
  const evil = await asha.post('/me/change', { sees: 'me' }, { origin: 'https://evil.example' });
  const plain = await asha.post('/me/change', JSON.stringify({ sees: 'me' }), { 'content-type': 'text/plain' });
  const none = await asha.post('/me/change', { sees: 'me' }, { origin: '' });
  check('another site can\u2019t do anything for you', [evil, plain, none].every(({ status }) => status === 403) && (await asha.get('/me')).body.me.sees === 'everyone', [evil, plain, none]);
  check('nonsense is refused', (await asha.post('/me/change', '{')).status === 400 && (await asha.post('/me/change', '[1]')).status === 400 && (await asha.post('/me/change', `{"name":"${'x'.repeat(300000)}"}`)).status === 413);
  check('unknown addresses are nothing', (await asha.get('/me/people')).status === 404 && (await asha.post('/me/__proto__', {})).status === 404 && (await asha.get('/me/../healthz')).status === 200);
  const guesser = browser({ address: '10.9.9.9' });
  const tries = [];
  for (let k = 0; k < 14; k++) tries.push((await guesser.post('/me/in', { name: 'Victim', password: `guess number ${k}` })).status);
  check('after ten wrong guesses a name rests', tries.slice(0, 10).every(status => status === 401) && tries.slice(10).every(status => status === 429), tries);
}

/* ---------- my account ---------- */

{
  const { body } = await asha.get('/me/devices');
  check('I see my devices, and which one this is', body.devices.length === 2 && body.devices.filter(({ here }) => here).length === 1 && body.devices.some(({ device }) => device === 'Chrome on Windows') && !JSON.stringify(body).includes('token'), body);
  const changed = await asha.post('/me/change', { name: 'Asha Kumar', face: 'nani', sees: 'friends' });
  check('I change my name, picture and who sees me', changed.body.me.name === 'Asha Kumar' && changed.body.me.face === 'nani' && changed.body.me.sees === 'friends', changed);
  const odd = await asha.post('/me/change', { face: '<img>', sees: 'nobody', id: 1, blocked: true });
  check('odd wishes change nothing', odd.body.me.face === 'nani' && odd.body.me.sees === 'friends', odd);
  check('a new password needs the old one', (await asha.post('/me/password', { old: 'wrong', password: 'three blind mice run' })).status === 403);
  check('then it works', (await asha.post('/me/password', { old: GOOD, password: 'three blind mice run' })).status === 200);
  check('and other devices are out, this one is not', (await laptop.get('/me')).body.me === null && (await asha.get('/me')).body.me.name === 'Asha Kumar');
}

/* ---------- a forgotten password ---------- */

{
  const phone = browser();
  check('a wrong code does nothing', (await phone.post('/me/reset', { name: 'Asha Kumar', code: 'BBBB-BBBB-BBBB-BBBB', password: 'new words every day' })).status === 401);
  check('no code at all neither', (await phone.post('/me/reset', { name: 'Asha Kumar', password: 'new words every day' })).status === 401 && (await phone.post('/me/reset', {})).status === 401);
  const back = await phone.post('/me/reset', { name: 'asha kumar', code: recovery.toLowerCase().replaceAll('-', ' '), password: 'new words every day' });
  check('the recovery code lets me set a new password', back.status === 200 && back.body.me.name === 'Asha Kumar' && back.body.recovery !== recovery, back);
  check('everyone else is out', (await asha.get('/me')).body.me === null);
  check('and that code is used up', (await browser().post('/me/reset', { name: 'Asha Kumar', code: recovery, password: 'another try here' })).status === 401);
}

const owner = browser();
await owner.ask('POST', '/back-room', 'password=' + encodeURIComponent(OWNER), { 'content-type': 'application/x-www-form-urlencoded' });
const look = async page => (await owner.get(`/back-room/people/${page}`)).body;
const tell = (what, more = {}, headers = {}) => owner.post('/back-room/people/do', { what, ...more }, headers);
{
  const lost = browser();
  const asked = [await lost.post('/me/help', { name: 'Asha Kumar' }), await lost.post('/me/help', { name: 'Not A Soul' })];
  check('asking for help says the same for any name', asked[0].status === 200 && JSON.stringify(asked[0].body) === JSON.stringify(asked[1].body), asked);
  const strangers = await Promise.all(['list', 'asking', 'one?id=1', 'log'].map(page => browser().get(`/back-room/people/${page}`)));
  check('strangers see nothing of it', strangers.every(({ status }) => status === 401) && (await browser().post('/back-room/people/do', { what: 'code', id: 1 })).status === 401 && /type="password"/.test((await browser().get('/back-room/people')).body));
  const { people: [first] } = await look('asking');
  check('the owner sees who asked', first.name === 'Asha Kumar' && !!first.asked, first);
  const { body } = await tell('code', { id: first.id });
  check('and gets a code to pass on', /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(body.code), body);
  const pages = JSON.stringify([await look('list'), await look('asking'), await look(`one?id=${first.id}`), await look('log')]);
  check('that nobody can read again, and no password shows anywhere', !pages.includes(body.code) && !/scrypt|recovery|token/.test(pages) && (await look('asking')).people[0].coded === true, pages);
  const reset = await lost.post('/me/reset', { name: 'Asha Kumar', code: body.code, password: 'words from the owner' });
  check('with it I am back', reset.status === 200 && reset.body.me.name === 'Asha Kumar', reset);
  check('once', (await browser().post('/me/reset', { name: 'Asha Kumar', code: body.code, password: 'words from a thief' })).status === 401);
  check('and I am off the list', (await look('asking')).people.length === 0);
  await database.db.query("delete from tries where key like 'reset%'");
  const { body: second } = await tell('code', { id: first.id });
  check('a code that nobody asked for puts nobody on the list', (await look('asking')).people.length === 0);
  for (let k = 0; k < 5; k++) await browser().post('/me/reset', { name: 'Asha Kumar', code: `BBBB-BBB${k + 2}`, password: 'guess the code now' });
  check('five wrong guesses burn a code', (await browser().post('/me/reset', { name: 'Asha Kumar', code: second.code, password: 'guess the code now' })).status === 401);
  const { body: third } = await tell('code', { id: first.id });
  await database.db.query("update resets set until = now() - interval '1 minute'");
  await database.db.query("delete from tries where key like 'reset%'");
  check('a day later it is too old', (await browser().post('/me/reset', { name: 'Asha Kumar', code: third.code, password: 'too late for this' })).status === 401);
  check('another site can\u2019t use the owner\u2019s login', (await tell('code', { id: first.id }, { origin: 'https://evil.example' })).status === 403);
  await tell('dismiss', { id: first.id });

  await tell('rename', { id: first.id, name: 'Asha New' });
  check('the owner can rename somebody', (await lost.get('/me')).body.me.name === 'Asha New');
  check('not to a name that is taken or strange', !!(await tell('rename', { id: first.id, name: '\u0906\u0936\u093E' })).body.problem && !!(await tell('rename', { id: first.id, name: '<b>' })).body.problem);
  await tell('block', { id: first.id });
  check('or close an account: out at once, and no way in', (await lost.get('/me')).body.me === null && (await browser().post('/me/in', { name: 'Asha New', password: 'words from the owner' })).status === 403);
  await tell('unblock', { id: first.id });
  check('and open it again', (await lost.post('/me/in', { name: 'Asha New', password: 'words from the owner' })).status === 200);
  const tablet = browser();
  await tablet.post('/me/in', { name: 'Asha New', password: 'words from the owner' });
  const { devices, person } = await look(`one?id=${first.id}`);
  check('one page has it all about a person', devices.length === 2 && person.name === 'Asha New' && person.plays === 0 && person.friends === 0 && person.sees === 'friends', [person, devices]);
  await tell('logout', { id: first.id, device: devices[0].id });
  check('the owner logs out one device', (await look(`one?id=${first.id}`)).devices.length === 1);
  await tell('logout', { id: first.id });
  check('or all of them', (await lost.get('/me')).body.me === null && (await tablet.get('/me')).body.me === null);
  check('what the owner did is written down', (await look('log')).log.map(({ what }) => what).join() === 'logout,logoutone,unblock,block,rename,dismiss,code,code,code', (await look('log')).log);

  const { body: made } = await tell('create', { name: 'Nani' });
  check('the owner makes an account for somebody', made.name === 'Nani' && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(made.code), made);
  check('nobody gets in without the code', (await Promise.all(['', 'none', 'undefined', made.code].map(password => browser().post('/me/in', { name: 'Nani', password })))).every(({ status }) => status === 401));
  const nani = browser();
  check('she picks her password with it', (await nani.post('/me/reset', { name: 'Nani', code: made.code, password: 'sunday morning chai' })).body.me?.name === 'Nani');
  check('a name that is taken stays taken', !!(await tell('create', { name: 'nani' })).body.problem);

  for (let k = 1; k <= 30; k++) await database.db.query("insert into people (name, key, password, joined, seen) values ($1, $2, 'x', now() - make_interval(days => $3), now() - make_interval(days => $3))", [`Guest ${k}`, `guest${k}`, k * 3]);
  const [one, two] = [await look('list?sort=joined'), await look('list?sort=joined&page=1')];
  const names = [...one.people, ...two.people].map(({ name }) => name);
  check('many people come in pages, each of them once', one.people.length === 25 && one.total === names.length && new Set(names).size === names.length, [one.total, names.length]);
  check('and are found by a part of the name', (await look('list?find=EST%2012')).people.map(({ name }) => name).join() === 'Guest 12' && (await look('list?find=%25')).people.length === 0 && (await look('list?find=zzz')).people.length === 0);
  check('the filters work', (await look('list?show=away')).total === one.counts.away && one.counts.away === 11 && (await look('list?show=blocked')).total === 0 && (await look('list?show=new')).total === one.counts.fresh, one.counts);
  const odd = await Promise.all(['list?page=-5', 'list?page=1e99', 'list?sort=constructor&show=__proto__', 'one?id=abc', 'one', 'nothing'].map(page => owner.get(`/back-room/people/${page}`)));
  check('odd questions get calm answers', odd.every(({ status }) => status === 200 || status === 404), odd.map(({ status }) => status));
  const junk = await Promise.all([{ what: 'constructor', id: 1 }, { what: 'code' }, { what: 'code', id: '1; drop table people' }, { what: 'delete', id: 1.5 }, []].map(said => owner.post('/back-room/people/do', said)));
  check('and odd orders are refused', junk.every(({ status }) => status === 400), junk.map(({ status }) => status));

  const { people: [gone] } = await look('list?find=guest30');
  check('deleting needs the name', !!(await tell('delete', { id: gone.id, name: 'Guest 3' })).body.problem && (await look('list?find=guest30')).total === 1);
  await tell('delete', { id: gone.id, name: 'guest 30' });
  check('then the account is gone, its name too', (await look('list?find=guest30')).total === 0 && !JSON.stringify(await look('log')).includes('Guest 30') && (await look('log')).log[0].what === 'delete');
  check('and who is gone can\u2019t be changed', !!(await tell('block', { id: gone.id })).body.problem);
}

/* ---------- the database goes away ---------- */

{
  const ravi = browser();
  await ravi.post('/me/join', { name: 'Ravi', password: GOOD });
  await database.vanish();
  const at = performance.now();
  const away = await ravi.get('/me');
  check('without it an answer still comes, soon', away.status === 503 && away.body.on === false && performance.now() - at < 5000, [away, performance.now() - at]);
  check('and guests play on', await guestsCanPlay(PORT, 'away') && (await fetch(`${HERE}/healthz`)).ok);
  await database.comeBack();
  check('when it is back, I am still logged in', await until(async () => (await ravi.get('/me')).body.me?.name === 'Ravi'));
  check('deleting needs the password', (await ravi.post('/me/delete', { password: 'no' })).status === 403);
  const gone = await ravi.post('/me/delete', { password: GOOD });
  const { rows } = await database.db.query("select 1 from people where key = 'ravi'");
  check('then everything of mine is gone', gone.status === 200 && !rows.length && (await browser().post('/me/in', { name: 'Ravi', password: GOOD })).status === 401, gone);
  check('and the name is free', (await browser().post('/me/join', { name: 'Ravi', password: GOOD })).status === 200);
}

const stopped = new Promise(done => server.on('exit', done));
server.kill();
await stopped;
await database.close();
console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
