import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeOf, readReport } from './report.js';

/*
 * The back room: the owner's page with live rooms and numbers. Without a password in BACK_ROOM_PASSWORD
 * there is no back room, and its address answers like any other wrong address.
 */

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'backroom');
const COOKIE = 'khelo-back-room';
const SIGNED_IN_MS = 30 * 24 * 60 * 60 * 1000;
const SHORTEST_PASSWORD = 12;
const MOST_BYTES = 2048;
const TRIES = 5;
const TRIES_MS = 15 * 60 * 1000;
const REPORTS_A_MINUTE = 120;
const RANGES = [1, 7, 30];
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
};
const HTML = 'text/html; charset=utf-8';
const FILES = {
  '/page.js': ['page.js', 'text/javascript; charset=utf-8'],
  '/charts.js': ['charts.js', 'text/javascript; charset=utf-8'],
  '/people.js': ['people.js', 'text/javascript; charset=utf-8'],
  '/page.css': ['page.css', 'text/css; charset=utf-8']
};

const read = name => fs.readFileSync(path.join(HERE, name), 'utf8');
const digest = text => crypto.createHash('sha256').update(text).digest();
const same = (one, other) => crypto.timingSafeEqual(digest(one), digest(other));

function answer(res, status, body = '', headers = {}) {
  res.writeHead(status, { ...HEADERS, ...headers });
  res.end(body);
}

const sendJson = (res, value) => answer(res, 200, JSON.stringify(value), { 'Content-Type': 'application/json' });

async function bodyOf(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MOST_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/* Counts what one address does, and forgets it after a while. */
function createLimit(most, ms) {
  const counts = new Map();
  setInterval(() => counts.clear(), ms).unref();
  return {
    reached: address => (counts.get(address) || 0) >= most,
    add: address => counts.set(address, (counts.get(address) || 0) + 1)
  };
}

/* ---------- signing in ---------- */

function createPass(password) {
  const key = crypto.scryptSync(password, 'khelo back room', 32);
  const sign = until => crypto.createHmac('sha256', key).update(String(until)).digest('hex');
  return {
    fits: tried => same(tried, password),
    cookie() {
      const until = Date.now() + SIGNED_IN_MS;
      return `${until}.${sign(until)}`;
    },
    accepts(cookie) {
      const [until, signature] = String(cookie || '').split('.');
      return !!signature && Number(until) > Date.now() && same(signature, sign(until));
    }
  };
}

function cookieOf(req) {
  const found = (req.headers.cookie || '').split('; ').find(cookie => cookie.startsWith(`${COOKIE}=`));
  return found && found.slice(COOKIE.length + 1);
}

const isSecure = req => req.headers['x-forwarded-proto'] === 'https' || !!req.headers['cf-connecting-ip'];
const addressOf = req => req.headers['cf-connecting-ip'] || req.socket.remoteAddress;

export function createBackRoom({ counts, games, people = null, password = '', route = '/back-room' }) {
  const reports = createLimit(REPORTS_A_MINUTE, 60 * 1000);
  const tries = createLimit(TRIES, TRIES_MS);
  const isOpen = password.length >= SHORTEST_PASSWORD;
  const pass = isOpen && createPass(password);
  if (password && !isOpen) console.error(`BACK_ROOM_PASSWORD needs at least ${SHORTEST_PASSWORD} characters: the back room stays closed`);

  /* A device says what it plays. It never waits for an answer. */
  async function hear(req, res) {
    const address = req.headers['cf-connecting-ip'];
    if (address && reports.reached(address)) return answer(res, 429);
    if (address) reports.add(address);
    const report = readReport(await bodyOf(req), games);
    answer(res, report ? 204 : 400);
    if (report) await counts.count(report, placeOf(req.headers));
    return undefined;
  }

  const setCookie = (req, value, seconds) => `${COOKIE}=${value}; Path=${route}; Max-Age=${seconds}; HttpOnly; SameSite=Strict${isSecure(req) ? '; Secure' : ''}`;

  const signInPage = (res, status, note = '') => answer(res, status, read('signin.html').replace('{note}', note).replaceAll('{route}', route), { 'Content-Type': HTML });

  async function signIn(req, res) {
    const address = addressOf(req);
    if (tries.reached(address)) return signInPage(res, 429, 'Too many tries. Wait 15 minutes.');
    const tried = new URLSearchParams(await bodyOf(req) || '').get('password') || '';
    if (!pass.fits(tried)) {
      tries.add(address);
      return signInPage(res, 401, 'That password is not right.');
    }
    return answer(res, 303, '', { Location: route, 'Set-Cookie': setCookie(req, pass.cookie(), SIGNED_IN_MS / 1000) });
  }

  const signOut = (req, res) => answer(res, 303, '', { Location: route, 'Set-Cookie': setCookie(req, '', 0) });

  /* ---------- the people with an account ---------- */

  const listPeople = async res => sendJson(res, { on: !!people, people: people ? await people.list() : [] });

  const sameSite = ({ headers }) => {
    try {
      return new URL(headers.origin).host === headers.host;
    } catch (error) {
      return false;
    }
  };

  async function changePeople(req, res) {
    if (!sameSite(req)) return answer(res, 403);
    const { id, make, rename, block, dismiss, remove } = JSON.parse(await bodyOf(req) || '{}');
    if (!people || !Number.isInteger(id)) return answer(res, 400);
    try {
      if (make === 'code') return sendJson(res, { code: await people.makeResetCode(id) });
      if (typeof rename === 'string') await people.rename(id, rename);
      if (typeof block === 'boolean') await people.block(id, block);
      if (dismiss) await people.dismiss(id);
      if (remove === true) await people.remove(id);
    } catch (error) {
      if (!error.status) throw error;
      return sendJson(res, { problem: error.message });
    }
    return listPeople(res);
  }

  async function enter(req, res, page, search) {
    if (page === '/people') {
      if (!pass.accepts(cookieOf(req))) return answer(res, 401);
      return req.method === 'POST' ? changePeople(req, res) : listPeople(res);
    }
    if (req.method === 'POST') return page === '/out' ? signOut(req, res) : signIn(req, res);
    if (!pass.accepts(cookieOf(req))) return page ? answer(res, 401) : signInPage(res, 200);
    if (page === '/live') return sendJson(res, await counts.live());
    if (page === '/numbers') {
      const range = Number(new URLSearchParams(search).get('days'));
      return sendJson(res, await counts.numbers(RANGES.includes(range) ? range : 1));
    }
    if (!page) return answer(res, 200, read('index.html').replaceAll('{route}', route), { 'Content-Type': HTML });
    if (!Object.hasOwn(FILES, page)) return answer(res, 404);
    const [name, type] = FILES[page];
    return answer(res, 200, read(name), { 'Content-Type': type });
  }

  /* Says whether this address was one of ours. */
  function takes(req, res) {
    const [pathname, search = ''] = req.url.split('?');
    const oops = error => {
      console.error('the back room:', error.message);
      if (!res.headersSent) answer(res, 503);
    };
    if (pathname === '/tally' && req.method === 'POST') {
      hear(req, res).catch(oops);
      return true;
    }
    if (!isOpen || !(pathname === route || pathname.startsWith(`${route}/`))) return false;
    enter(req, res, pathname.slice(route.length).replace(/\/$/, ''), search).catch(oops);
    return true;
  }

  return { takes };
}
