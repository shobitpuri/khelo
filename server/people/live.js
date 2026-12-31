import { GAMES } from '../../web/app/registry.js';

/*
 * Who is here right now, and telling them at once what is new.
 * The lines are this server's. What other servers know, they learn from the database.
 */

const BEAT_MS = 30 * 1000;
const HERE_S = 75;
const LOOK_MS = 5 * 1000;
const BACK_SOON_MS = 8 * 1000;
const SAY_HELLO_AGAIN_MS = 30 * 60 * 1000;
const MOST_OTHERS = 60;

const isHere = who => `${who}.online > now() - make_interval(secs => ${HERE_S})`;

export function createLive({ db, friends }) {
  const lines = new Map();
  const greeted = new Map();
  let newest = null;
  let looking = null;

  const quietly = work => work.catch(() => {});
  const tell = (account, message) => (lines.get(account) || []).forEach(line => line.post(message));

  async function tellFriends(account, message) {
    if (!lines.size) return;
    const rows = await db.query(friends.MINE, [account]);
    rows.forEach(({ id }) => tell(id, message));
  }

  /* ---------- coming and going ---------- */

  async function arrive(account) {
    const person = await db.one(`update people p set online = now() from people was where p.id = $1 and was.id = p.id
      returning p.id, p.name, p.face, p.shown, coalesce(${isHere('was')}, false) as here`, [account]);
    if (!person || person.here || person.shown === 'nobody') return;
    const fresh = Date.now() - (greeted.get(account) || 0) > SAY_HELLO_AGAIN_MS;
    greeted.set(account, Date.now());
    await tellFriends(account, { t: 'around', ...(fresh && { came: { id: person.id, name: person.name, face: person.face } }) });
  }

  async function depart(account) {
    if (lines.has(account)) return;
    await db.query('update people set online = null, doing = \'\' where id = $1', [account]);
    await tellFriends(account, { t: 'around' });
  }

  async function join(line, account) {
    if (!lines.has(account)) lines.set(account, new Set());
    lines.get(account).add(line);
    line.me = account;
    line.post({ t: 'here' });
    await quietly(startLooking());
    await quietly(arrive(account));
  }

  function leave(line) {
    const mine = lines.get(line.me);
    if (!mine) return;
    mine.delete(line);
    if (mine.size) return;
    lines.delete(line.me);
    setTimeout(() => quietly(depart(line.me)), BACK_SOON_MS).unref();
  }

  /* Only friends see it. */
  async function doing(line, game) {
    const now = Object.hasOwn(GAMES, game) ? game : '';
    if (line.doing === now) return;
    line.doing = now;
    await quietly(db.query('update people set doing = $2 where id = $1', [line.me, now]).then(() => tellFriends(line.me, { t: 'around' })));
  }

  /* ---------- what is new ---------- */

  async function startLooking() {
    if (newest !== null) return;
    const { most } = await db.one('select coalesce(max(id), 0) as most from notices');
    if (newest === null) newest = most;
  }

  /* Also what another server wrote. */
  async function find() {
    if (!lines.size || newest === null) return;
    const rows = await db.query(`select n.id, n.person, n.kind, n.game, n.room, n.at, o.id as by, o.name, o.face from notices n left join people o on o.id = n.by
      where n.id > $1 and n.person = any($2::bigint[]) order by n.id`, [newest, [...lines.keys()]]);
    rows.forEach(({ person, ...notice }) => {
      newest = Math.max(newest, notice.id);
      tell(person, { t: 'notice', notice });
    });
  }

  /* One look at a time, so nobody hears a thing twice. */
  function look() {
    looking = (looking || Promise.resolve()).then(() => quietly(find()));
    return looking;
  }

  const beat = () => lines.size && quietly(db.query('update people set online = now() where id = any($1::bigint[])', [[...lines.keys()]]));

  const timers = [setInterval(beat, BEAT_MS), setInterval(look, LOOK_MS)];
  timers.forEach(timer => timer.unref());

  /* ---------- who is online ---------- */

  async function online(person) {
    const mine = `(${friends.MINE})`;
    const [near, others] = await Promise.all([
      db.query(`select o.id, o.name, o.face, o.doing from ${mine} f join people o on o.id = f.id where ${isHere('o')} and o.shown <> 'nobody' and not o.blocked order by o.key`, [person.id]),
      db.query(`select o.id, o.name, o.face, exists (select 1 from friends f where f.asker = $1 and f.friend = o.id) as asked from people o
        where ${isHere('o')} and o.shown = 'everyone' and not o.blocked and o.id <> $1 and o.id not in ${mine} order by o.key limit $2`, [person.id, MOST_OTHERS])
    ]);
    return { friends: near, others };
  }

  /* Friends since now, or no longer. */
  const changed = accounts => accounts.forEach(account => tell(account, { t: 'around' }));

  return { join, leave, doing, look, changed, online, close: () => timers.forEach(clearInterval) };
}
