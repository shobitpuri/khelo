import { Refusal, cleanName, keyOf } from './accounts.js';
import { FACES } from '../../web/app/faces.js';
import { codeDigest, hashPassword, newCode, newToken } from './passwords.js';

/* What the owner sees and does in the back room. Never a password, and never what somebody plays or with whom. */

const PAGE = 25;
const CODE_GROUPS = 2;
const CODE_HOURS = 24;
const LOG = 30;

const SHOW = {
  all: 'true',
  asking: 'r.asked is not null',
  new: "p.joined > now() - interval '7 days'",
  away: "p.seen < now() - interval '60 days'",
  blocked: 'p.blocked'
};
const SORT = { seen: 'p.seen desc', joined: 'p.joined desc', name: 'p.key', plays: 'plays desc' };
const has = (list, key) => Object.hasOwn(list, key);

export function createOwner({ db }) {
  /* A name goes when its account goes: the log only points at it. */
  const write = (what, id, detail = '') => db.query('insert into owner_log (what, person, detail) values ($1, $2, $3)', [what, id, detail]);

  async function known(id) {
    const person = await db.one('select id, name from people where id = $1', [id]);
    if (!person) throw new Refusal('That account isn\u2019t there any more.', 404);
    return person;
  }

  /* ---------- looking ---------- */

  const counts = () => db.one(`select count(*) as people, count(*) filter (where ${SHOW.new}) as fresh, count(*) filter (where p.seen > now() - interval '7 days') as here,
    count(*) filter (where ${SHOW.away}) as away, count(*) filter (where p.blocked) as blocked, count(r.person) as asking from people p left join resets r on r.person = p.id and r.asked is not null`);

  async function list({ find = '', show = 'all', sort = 'seen', page = 0 }) {
    const where = has(SHOW, show) ? SHOW[show] : SHOW.all;
    const order = has(SORT, sort) ? SORT[sort] : SORT.seen;
    const from = Math.min(1000, Math.max(0, Math.floor(Number(page)) || 0)) * PAGE;
    const wanted = keyOf(String(find).slice(0, 40));
    const people = await db.query(`select p.id, p.name, p.face, p.blocked, p.joined, p.seen, r.asked, (r.code is not null and r.until > now()) as coded,
      (select count(*) from plays y where y.person = p.id) as plays, count(*) over () as total
      from people p left join resets r on r.person = p.id where ${where} and strpos(p.key, $1) > 0 order by ${order}, p.id limit ${PAGE} offset ${from}`, [wanted]);
    return { people: people.map(({ total, ...person }) => person), total: people.length ? people[0].total : 0, each: PAGE, counts: await counts() };
  }

  /* Those who can't get in, whoever asked first. */
  const asking = () => db.query(`select p.id, p.name, p.face, p.joined, p.seen, r.asked, (r.code is not null and r.until > now()) as coded
    from resets r join people p on p.id = r.person where r.asked is not null order by r.asked limit 50`);

  async function one(id) {
    await known(id);
    const [person, devices, log] = await Promise.all([
      db.one(`select p.id, p.name, p.face, p.sees, p.blocked, p.joined, p.seen, r.asked, r.until, (r.code is not null and r.until > now()) as coded,
        (select count(*) from plays y where y.person = p.id) as plays, (select coalesce(sum(y.seconds), 0)::int8 from plays y where y.person = p.id) as seconds,
        (select count(*) from friends f where f.agreed is not null and p.id in (f.asker, f.friend)) as friends, (select count(*) from keepers k where k.person = p.id) as keeps
        from people p left join resets r on r.person = p.id where p.id = $1`, [id]),
      db.query('select id, device, began, seen from sessions where person = $1 order by seen desc', [id]),
      db.query('select at, what, detail from owner_log where person = $1 order by id desc limit $2', [id, LOG])
    ]);
    return { person, devices, log };
  }

  const history = () => db.query('select l.at, l.what, l.detail, p.id, p.name from owner_log l left join people p on p.id = l.person order by l.id desc limit $1', [LOG]);

  /* ---------- doing ---------- */

  async function setCode(id) {
    const code = newCode(CODE_GROUPS);
    await db.query(`insert into resets (person, asked, code, until, tries) values ($1, null, $2, now() + make_interval(hours => $3), 0)
      on conflict (person) do update set code = excluded.code, until = excluded.until, tries = 0`, [id, codeDigest(code), CODE_HOURS]);
    return code;
  }

  async function makeCode(id) {
    const { name } = await known(id);
    const code = await setCode(id);
    await write('code', id);
    return { code, name };
  }

  /* An account for somebody else: they choose the password themselves, with the code. */
  async function create(name) {
    const clean = cleanName(name);
    const face = FACES[Math.floor(Math.random() * FACES.length)];
    const nobodyKnows = await hashPassword(newToken());
    const person = await db.one('insert into people (name, key, password, recovery, face) values ($1, $2, $3, null, $4) on conflict (key) do nothing returning id', [clean, keyOf(clean), nobodyKnows, face]);
    if (!person) throw new Refusal('Somebody has that name already.', 409);
    await write('create', person.id);
    return { id: person.id, name: clean, code: await setCode(person.id) };
  }

  async function rename(id, name) {
    const { name: before } = await known(id);
    const clean = cleanName(name);
    const taken = await db.one('select 1 as taken from people where key = $1 and id <> $2', [keyOf(clean), id]);
    if (taken) throw new Refusal('Somebody has that name already.', 409);
    await db.query('update people set name = $2, key = $3 where id = $1', [id, clean, keyOf(clean)]);
    if (before !== clean) await write('rename', id, before);
  }

  async function block(id, blocked) {
    await known(id);
    await db.query('update people set blocked = $2 where id = $1', [id, blocked]);
    if (blocked) await db.query('delete from sessions where person = $1', [id]);
    await write(blocked ? 'block' : 'unblock', id);
  }

  async function logOut(id, session = 0) {
    await known(id);
    if (session) await db.query('delete from sessions where person = $1 and id = $2', [id, session]);
    else await db.query('delete from sessions where person = $1', [id]);
    await write(session ? 'logoutone' : 'logout', id);
  }

  async function dismiss(id) {
    await known(id);
    await db.query('delete from resets where person = $1', [id]);
    await write('dismiss', id);
  }

  /* The name has to be typed: this can't be undone. */
  async function remove(id, typed) {
    const { name } = await known(id);
    if (keyOf(typed ?? '') !== keyOf(name)) throw new Refusal('That is not the name of this account.');
    await db.query('delete from people where id = $1', [id]);
    await write('delete', null);
  }

  return { list, asking, one, history, makeCode, create, rename, block, logOut, dismiss, remove };
}
