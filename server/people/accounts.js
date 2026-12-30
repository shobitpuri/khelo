import { FACES } from '../../web/app/faces.js';
import { cpuName } from '../../web/games/shared/people.js';
import { codeDigest, digest, fitsPassword, hashPassword, newCode, newToken, passwordProblem, same } from './passwords.js';

/* Who has an account: signing up, logging in, and getting back in. */

const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,14}[\p{L}\p{M}\p{N}.]$/u;
const TAKEN = new Set(['khelo', 'admin', 'owner', 'moderator', 'support', 'help', 'cpu', 'computer', 'player', 'you', 'guest', 'host', 'nobody', 'everyone', ...Array.from({ length: 12 }, (_, k) => cpuName(k).toLowerCase())]);
const SEES = ['everyone', 'friends', 'me'];
const SESSION_DAYS = 180;
const RESET_HOURS = 24;
const MOST_CODE_TRIES = 5;
const MOST_DEVICES = 30;
const RECOVERY_GROUPS = 4;
const RESET_GROUPS = 2;

/* Something a person did that can't be. The text is for them. */
export class Refusal extends Error {
  constructor(text, status = 400) {
    super(text);
    this.status = status;
  }
}

export const keyOf = name => String(name).normalize('NFKC').toLowerCase().replace(/[ ._-]/g, '');

export function cleanName(name) {
  const clean = String(typeof name === 'string' ? name : '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (clean.length < 2) throw new Refusal('Your name needs at least 2 letters.');
  if (clean.length > 16) throw new Refusal('Your name can have 16 letters at most.');
  if (!NAME.test(clean) || !keyOf(clean)) throw new Refusal('Use letters and numbers for your name.');
  const key = keyOf(clean);
  if (TAKEN.has(key) || /^(khelo|admin|cpu\d*$|player\d*$)/.test(key)) throw new Refusal('That name belongs to Khelo. Pick another one.');
  return clean;
}

export const asMe = ({ id, name, face, sees, joined }) => ({ id, name, face, sees, joined });

export function createAccounts({ db }) {
  const byName = name => db.one('select * from people where key = $1', [keyOf(name)]);

  function checkPassword(password, name) {
    const problem = passwordProblem(password, name);
    if (problem) throw new Refusal(problem);
  }

  async function checkOld(person, password) {
    const { password: kept } = await db.one('select password from people where id = $1', [person.id]);
    if (!(await fitsPassword(String(password ?? ''), kept))) throw new Refusal('That is not your password.', 403);
  }

  /* ---------- a device that is logged in ---------- */

  async function openSession(person, device) {
    const token = newToken();
    await db.together(async ask => {
      await ask('insert into sessions (token, person, device) values ($1, $2, $3)', [digest(token), person.id, device]);
      await ask('delete from sessions where person = $1 and id not in (select id from sessions where person = $1 order by seen desc, id desc limit $2)', [person.id, MOST_DEVICES]);
      await ask('update people set seen = now() where id = $1', [person.id]);
    });
    return token;
  }

  /* Who a token belongs to. Says once an hour that they were here. */
  async function whoIs(token) {
    if (!token) {
      await db.query('select 1');
      return null;
    }
    const found = await db.one(`select p.id, p.name, p.face, p.sees, p.joined, s.id as session, s.seen < now() - interval '1 hour' as stale
      from sessions s join people p on p.id = s.person
      where s.token = $1 and not p.blocked and s.seen > now() - make_interval(days => $2)`, [digest(token), SESSION_DAYS]);
    if (found && found.stale) {
      await db.query('update sessions set seen = now() where id = $1', [found.session]);
      await db.query('update people set seen = now() where id = $1', [found.id]);
    }
    return found;
  }

  /* ---------- signing up and logging in ---------- */

  async function join({ name, password, face, device }) {
    const clean = cleanName(name);
    checkPassword(password, clean);
    const recovery = newCode(RECOVERY_GROUPS);
    const hash = await hashPassword(password);
    const person = await db.one('insert into people (name, key, password, recovery, face) values ($1, $2, $3, $4, $5) on conflict (key) do nothing returning *', [clean, keyOf(clean), hash, codeDigest(recovery), FACES.includes(face) ? face : FACES[0]]);
    if (!person) throw new Refusal('Somebody has that name already. Try another one.', 409);
    return { person, me: asMe(person), recovery, token: await openSession(person, device) };
  }

  async function logIn({ name, password, device }) {
    const person = await byName(name ?? '');
    const fits = await fitsPassword(String(password ?? ''), person && person.password);
    if (!fits) throw new Refusal('The name or the password is not right.', 401);
    if (person.blocked) throw new Refusal('This account is closed. Ask the owner of Khelo.', 403);
    return { person, me: asMe(person), token: await openSession(person, device) };
  }

  const logOut = token => db.query('delete from sessions where token = $1', [digest(token)]);

  /* ---------- a forgotten password ---------- */

  /* Says the same whether the name exists or not. */
  async function askForHelp(name) {
    await db.query('insert into resets (person) select id from people where key = $1 and not blocked on conflict (person) do update set asked = now()', [keyOf(name ?? '')]);
  }

  /* For the owner, who passes it on. */
  async function makeResetCode(id) {
    const code = newCode(RESET_GROUPS);
    const made = await db.one(`insert into resets (person, code, until, tries) select id, $2, now() + make_interval(hours => $3), 0 from people where id = $1
      on conflict (person) do update set code = excluded.code, until = excluded.until, tries = 0 returning person`, [id, codeDigest(code), RESET_HOURS]);
    return made ? code : '';
  }

  /* The owner's code: one use, a day, five tries. */
  async function fitsReset(person, tried) {
    const reset = await db.one('update resets set tries = tries + 1 where person = $1 and code is not null and until > now() and tries < $2 returning code', [person.id, MOST_CODE_TRIES]);
    return !!reset && same(reset.code, tried);
  }

  async function reset({ name, code, password, device }) {
    const person = await byName(name ?? '');
    const tried = codeDigest(code ?? '');
    const byRecovery = !!person && same(person.recovery, tried);
    const byOwner = !!person && !byRecovery && await fitsReset(person, tried);
    if (!byRecovery && !byOwner) throw new Refusal('That name and code don\u2019t belong together, or the code is too old.', 401);
    if (person.blocked) throw new Refusal('This account is closed. Ask the owner of Khelo.', 403);
    checkPassword(password, person.name);
    const recovery = newCode(RECOVERY_GROUPS);
    const hash = await hashPassword(password);
    await db.together(async ask => {
      await ask('update people set password = $2, recovery = $3 where id = $1', [person.id, hash, codeDigest(recovery)]);
      await ask('delete from resets where person = $1', [person.id]);
      await ask('delete from sessions where person = $1', [person.id]);
    });
    return { person, me: asMe(person), recovery, token: await openSession(person, device) };
  }

  /* ---------- my account ---------- */

  async function change(person, { name, face, sees }) {
    const next = { name: name === undefined ? person.name : cleanName(name), face: person.face, sees: person.sees };
    if (FACES.includes(face)) next.face = face;
    if (SEES.includes(sees)) next.sees = sees;
    const taken = await db.one('select 1 as taken from people where key = $1 and id <> $2', [keyOf(next.name), person.id]);
    if (taken) throw new Refusal('Somebody has that name already. Try another one.', 409);
    return asMe(await db.one('update people set name = $2, key = $3, face = $4, sees = $5 where id = $1 returning *', [person.id, next.name, keyOf(next.name), next.face, next.sees]));
  }

  async function changePassword(person, { old, password }) {
    await checkOld(person, old);
    checkPassword(password, person.name);
    const hash = await hashPassword(password);
    await db.together(async ask => {
      await ask('update people set password = $2 where id = $1', [person.id, hash]);
      await ask('delete from sessions where person = $1 and id <> $2', [person.id, person.session]);
    });
  }

  async function newRecovery(person, { password }) {
    await checkOld(person, password);
    const recovery = newCode(RECOVERY_GROUPS);
    await db.query('update people set recovery = $2 where id = $1', [person.id, codeDigest(recovery)]);
    return recovery;
  }

  async function devices(person) {
    const rows = await db.query('select id, device, began, seen from sessions where person = $1 order by seen desc', [person.id]);
    return rows.map(row => ({ ...row, here: row.id === person.session }));
  }

  const logOutDevice = (person, id) => db.query('delete from sessions where person = $1 and id = $2', [person.id, Number(id) || 0]);
  const logOutOthers = person => db.query('delete from sessions where person = $1 and id <> $2', [person.id, person.session]);

  async function remove(person, { password }) {
    await checkOld(person, password);
    await db.query('delete from people where id = $1', [person.id]);
  }

  /* ---------- for the owner ---------- */

  const forOwner = {
    list: () => db.query(`select p.id, p.name, p.face, p.blocked, p.joined, p.seen, r.asked, (r.code is not null and r.until > now()) as coded
      from people p left join resets r on r.person = p.id order by r.asked desc nulls last, p.seen desc limit 500`),
    makeResetCode,
    async rename(id, name) {
      const clean = cleanName(name);
      const taken = await db.one('select 1 as taken from people where key = $1 and id <> $2', [keyOf(clean), id]);
      if (taken) throw new Refusal('Somebody has that name already.', 409);
      await db.query('update people set name = $2, key = $3 where id = $1', [id, clean, keyOf(clean)]);
    },
    async block(id, blocked) {
      await db.query('update people set blocked = $2 where id = $1', [id, !!blocked]);
      if (blocked) await db.query('delete from sessions where person = $1', [id]);
    },
    dismiss: id => db.query('delete from resets where person = $1', [id]),
    remove: id => db.query('delete from people where id = $1', [id])
  };

  return { join, logIn, logOut, whoIs, askForHelp, reset, change, changePassword, newRecovery, devices, logOutDevice, logOutOthers, remove, forOwner };
}
