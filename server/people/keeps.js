/* Games in rooms that go on another day. The room writes them, the people who played find them on Home. */

const KEEP_DAYS = 120;
const MOST = 30;

export function createKeeps({ db }) {
  /* keep: { id, game, version, code, state, seats: [{ id, name, account, device, cpu }] } */
  async function save({ id, game, version, code, state, seats }) {
    const accounts = [...new Set(seats.map(({ account }) => account).filter(Boolean))];
    if (!accounts.length) return false;
    await db.together(async ask => {
      await ask(`insert into keeps (id, game, version, state, seats, code) values ($1, $2, $3, $4, $5, $6)
        on conflict (id) do update set state = excluded.state, seats = excluded.seats, version = excluded.version, code = excluded.code, saved = now()`, [id, game, version, JSON.stringify(state), JSON.stringify(seats), code]);
      await ask('insert into keepers (keep, person) select $1, id from people where id = any($2::bigint[]) on conflict do nothing', [id, accounts]);
      await ask('delete from keepers where person = any($1::bigint[]) and keep in (select keep from (select k.keep, row_number() over (partition by k.person order by g.saved desc) as nr from keepers k join keeps g on g.id = k.keep where k.person = any($1::bigint[])) old where nr > $2)', [accounts, MOST]);
    });
    return true;
  }

  /* Where it is being played now, or '' for nowhere. */
  const at = (id, code) => db.query('update keeps set code = $2 where id = $1', [id, code || null]);
  const forget = id => db.query('delete from keeps where id = $1', [id]);

  const list = person => db.query(`select k.id, k.game, k.version, k.seats, k.code, k.saved from keeps k join keepers p on p.keep = k.id where p.person = $1 order by k.saved desc limit ${MOST}`, [person.id]);
  const open = (accounts, id) => db.one('select k.* from keeps k where k.id = $2 and exists (select 1 from keepers p where p.keep = k.id and p.person = any($1::bigint[]))', [accounts, id]);
  const leave = (person, id) => db.query('delete from keepers where keep = $1 and person = $2', [id, person.id]);

  async function tidy() {
    await db.query('delete from keeps where saved < now() - make_interval(days => $1) or not exists (select 1 from keepers where keep = keeps.id)', [KEEP_DAYS]);
  }

  return { save, at, forget, list, open, leave, tidy };
}
