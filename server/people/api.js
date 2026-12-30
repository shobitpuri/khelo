import { Refusal } from './accounts.js';
import { Away } from './database.js';
import { createRoutes } from './routes.js';

/* Everything under /me: small JSON questions from Khelo's own pages. */

const COOKIE = 'khelo-me';
const COOKIE_S = 180 * 24 * 60 * 60;
const MOST_BYTES = 256 * 1024;
const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Cookie' };
const TOO_MANY = 'Too many tries. Wait a while, then try again.';
const RESTING = 'Accounts are taking a short break. You can go on playing.';

function answer(res, status, body, headers = {}) {
  res.writeHead(status, { ...HEADERS, ...headers });
  res.end(JSON.stringify(body));
}

async function bodyOf(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MOST_BYTES) throw new Refusal('That is too much.', 413);
    chunks.push(chunk);
  }
  try {
    const said = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (said && typeof said === 'object' && !Array.isArray(said)) return said;
  } catch (error) {}
  throw new Refusal('That made no sense.');
}

export function tokenOf(headers) {
  const found = (headers.cookie || '').split('; ').find(cookie => cookie.startsWith(`${COOKIE}=`));
  return found ? found.slice(COOKIE.length + 1) : '';
}

const isSecure = req => req.headers['x-forwarded-proto'] === 'https' || !!req.headers['cf-connecting-ip'];
const addressOf = req => req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '';

/* Another site can't make a browser do things here. */
function isOurs(req) {
  const { origin, host } = req.headers;
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return false;
  try {
    return new URL(origin).host === host;
  } catch (error) {
    return false;
  }
}

const SYSTEMS = [[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/CrOS/, 'Chromebook'], [/TV|Tizen|Web0S/, 'TV'], [/Linux/, 'Linux']];
const BROWSERS = [[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']];

export function deviceName(agent = '') {
  const pick = list => (list.find(([sign]) => sign.test(agent)) || [])[1];
  return [pick(BROWSERS), pick(SYSTEMS)].filter(Boolean).join(' on ') || 'A device';
}

export function createApi({ accounts, limits, more, log = console }) {
  const cookie = (req, token, seconds) => `${COOKIE}=${token}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${isSecure(req) ? '; Secure' : ''}`;

  async function allow(key, most, minutes) {
    if (!(await limits.allows(key, most, minutes))) throw new Refusal(TOO_MANY, 429);
  }

  const signedIn = (req, { me, recovery, token }) => ({ body: { me, recovery }, headers: { 'Set-Cookie': cookie(req, token, COOKIE_S) } });
  const signedOut = req => ({ body: { me: null }, headers: { 'Set-Cookie': cookie(req, '', 0) } });

  /* For anybody. */
  const OPEN = {
    async 'POST /me/join'({ req, said, device }) {
      await allow(`join ${addressOf(req)}`, 10, 60);
      return signedIn(req, await accounts.join({ ...said, device }));
    },
    async 'POST /me/in'({ req, said, device }) {
      const name = `in ${String(said.name ?? '').toLowerCase().slice(0, 40)}`;
      await allow(`in ${addressOf(req)}`, 30, 15);
      await allow(name, 10, 15);
      const result = await accounts.logIn({ ...said, device });
      await limits.forget(name);
      return signedIn(req, result);
    },
    async 'POST /me/help'({ req, said }) {
      await allow(`help ${addressOf(req)}`, 5, 60);
      await accounts.askForHelp(said.name);
      return { body: { asked: true } };
    },
    async 'POST /me/reset'({ req, said, device }) {
      await allow(`reset ${addressOf(req)}`, 10, 60);
      await allow(`reset ${String(said.name ?? '').toLowerCase().slice(0, 40)}`, 10, 60);
      return signedIn(req, await accounts.reset({ ...said, device }));
    }
  };

  /* Only for whoever is logged in. */
  const MINE = {
    async 'POST /me/out'({ req, token }) {
      await accounts.logOut(token);
      return signedOut(req);
    },
    'POST /me/change': async ({ person, said }) => ({ body: { me: await accounts.change(person, said) } }),
    async 'POST /me/password'({ person, said }) {
      await allow(`old ${person.id}`, 10, 15);
      await accounts.changePassword(person, said);
      return { body: { changed: true } };
    },
    async 'POST /me/recovery'({ person, said }) {
      await allow(`old ${person.id}`, 10, 15);
      return { body: { recovery: await accounts.newRecovery(person, said) } };
    },
    'GET /me/devices': async ({ person }) => ({ body: { devices: await accounts.devices(person) } }),
    async 'POST /me/devices'({ person, said }) {
      if (said.others) await accounts.logOutOthers(person);
      else await accounts.logOutDevice(person, said.id);
      return { body: { devices: await accounts.devices(person) } };
    },
    async 'POST /me/delete'({ req, person, said }) {
      await allow(`old ${person.id}`, 10, 15);
      await accounts.remove(person, said);
      return signedOut(req);
    },
    ...createRoutes({ allow, ...more })
  };

  async function handle(req, res) {
    const [pathname, search = ''] = req.url.split('?');
    const name = `${req.method} ${pathname}`;
    const token = tokenOf(req.headers);
    if (name === 'GET /me') {
      const person = await accounts.whoIs(token);
      return answer(res, 200, { on: true, me: person && { name: person.name, face: person.face, sees: person.sees, joined: person.joined } });
    }
    const work = Object.hasOwn(OPEN, name) ? OPEN[name] : Object.hasOwn(MINE, name) ? MINE[name] : null;
    if (!work) return answer(res, 404, { problem: 'There is nothing here.' });
    if (req.method !== 'GET' && !isOurs(req)) return answer(res, 403, { problem: 'That came from another site.' });
    const person = work === OPEN[name] ? null : await accounts.whoIs(token);
    if (work !== OPEN[name] && !person) return answer(res, 401, { problem: 'Log in first.', me: null });
    const said = req.method === 'GET' ? Object.fromEntries(new URLSearchParams(search)) : await bodyOf(req);
    const { body, headers } = await work({ req, person, said, token, device: deviceName(req.headers['user-agent']) });
    return answer(res, 200, body, headers);
  }

  function fail(res, error) {
    if (res.headersSent) return res.destroy();
    if (error instanceof Refusal) return answer(res, error.status, { problem: error.message });
    if (error instanceof Away) return answer(res, 503, { on: false, problem: RESTING });
    log.error('accounts:', error);
    return answer(res, 500, { problem: 'That didn\u2019t work. Try again.' });
  }

  return { handle: (req, res) => handle(req, res).catch(error => fail(res, error)) };
}

/* Without a database Khelo has no accounts, and says so. */
export const noAccounts = { handle: (req, res) => answer(res, 200, { on: false, me: null }) };
