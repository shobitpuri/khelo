import { Refusal, keyOf } from './accounts.js';

/* Friends: one asks by name, the other says yes. Either can end it. */

const MOST = 200;
const RECENT = 12;

export function createFriends({ db }) {
  const MINE = 'select case when asker = $1 then friend else asker end as id from friends where agreed is not null and $1 in (asker, friend)';

  async function ask(person, { name, id }) {
    const found = id
      ? await db.one('select o.id, o.name from people o where o.id = $2 and (exists (select 1 from plays a join plays b on a.match = b.match where a.person = $1 and b.person = o.id) or (o.shown = \'everyone\' and o.online is not null and not o.blocked))', [person.id, Number(id) || 0])
      : await db.one('select id, name from people where key = $1 and not blocked', [keyOf(name ?? '')]);
    if (!found) throw new Refusal('Nobody has that name.', 404);
    if (found.id === person.id) throw new Refusal('That\u2019s you.');
    const { count } = await db.one('select count(*) as count from friends where $1 in (asker, friend)', [person.id]);
    if (count >= MOST) throw new Refusal(`${MOST} friends is the most you can have.`);
    /* Both asked: that is a yes. */
    const yes = await db.one('update friends set agreed = coalesce(agreed, now()) where asker = $2 and friend = $1 returning asker', [person.id, found.id]);
    const fresh = yes ? [] : await db.query('insert into friends (asker, friend) values ($1, $2) on conflict do nothing returning asker', [person.id, found.id]);
    return { id: found.id, asked: found.name, friends: !!yes, again: !yes && !fresh.length };
  }

  const agree = (person, id) => db.query('update friends set agreed = now() where asker = $2 and friend = $1 and agreed is null returning asker', [person.id, id]);
  const end = (person, id) => db.query('delete from friends where (asker = $1 and friend = $2) or (asker = $2 and friend = $1)', [person.id, id]);

  /* With each: how often together, and who came out ahead. */
  async function list(person) {
    const [friends, waiting, recent] = await Promise.all([
      db.query(`select o.id, o.name, o.face, o.seen, coalesce(t.games, 0) as games, coalesce(t.mine, 0) as mine, coalesce(t.theirs, 0) as theirs
        from (${MINE}) f join people o on o.id = f.id left join lateral (
          select count(*) as games, count(*) filter (where a.place < b.place) as mine, count(*) filter (where a.place > b.place) as theirs
          from plays a join plays b on a.match = b.match and b.person = o.id where a.person = $1) t on true
        order by o.key`, [person.id]),
      db.query(`select o.id, o.name, o.face, f.friend = $1 as forme from friends f join people o on o.id = case when f.asker = $1 then f.friend else f.asker end
        where f.agreed is null and $1 in (f.asker, f.friend) order by f.asked desc`, [person.id]),
      db.query(`select o.id, o.name, o.face, max(b.at) as at from plays a join plays b on a.match = b.match and b.person <> a.person join people o on o.id = b.person
        where a.person = $1 and not o.blocked and not exists (select 1 from friends f where (f.asker = $1 and f.friend = o.id) or (f.asker = o.id and f.friend = $1))
        group by o.id order by at desc limit $2`, [person.id, RECENT])
    ]);
    return { friends, asking: waiting.filter(({ forme }) => forme), asked: waiting.filter(({ forme }) => !forme), recent };
  }

  return { MINE, ask, agree, end, list };
}
