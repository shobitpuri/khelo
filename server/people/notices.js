import { GAMES } from '../../web/app/registry.js';
import { Refusal } from './accounts.js';

/* What somebody finds when they come back: friends who ask, invitations, games that go on. */

const KEEP_DAYS = 30;
const SHOWN = 30;
const CODE = /^[A-Z]{4}$/;

export function createNotices({ db, live }) {
  /* kind: ask, yes, invite or goon. */
  async function add(people, { kind, by = null, game = '', room = '' }) {
    if (!people.length) return;
    await db.query('insert into notices (person, kind, by, game, room) select unnest($1::bigint[]), $2, $3, $4, $5', [people, kind, by, game, room]);
    live.look();
  }

  async function invite(person, { id, code, game }) {
    const friend = await db.one('select 1 as yes from friends where agreed is not null and (asker, friend) in (($1::bigint, $2::bigint), ($2::bigint, $1::bigint))', [person.id, Number(id) || 0]);
    if (!friend) throw new Refusal('You can only invite friends.', 403);
    if (!CODE.test(code)) throw new Refusal('There is no such room.');
    await add([Number(id)], { kind: 'invite', by: person.id, game: Object.hasOwn(GAMES, game) ? game : '', room: code });
  }

  /* A kept game is open again: everybody who isn't there yet hears it. */
  async function goesOn(keep, room, there) {
    const people = await db.query('select p.person as id, k.game from keepers p join keeps k on k.id = p.keep where p.keep = $1 and p.person <> all($2::bigint[])', [keep, there]);
    if (people.length) await add(people.map(({ id }) => id), { kind: 'goon', by: there[0] || null, game: people[0].game, room });
  }

  /* Answered, so it doesn't need to be asked any more. */
  const answered = (person, by) => db.query('delete from notices where kind = \'ask\' and person = $1 and by = $2', [person.id, by]);

  const list = person => db.query(`select n.id, n.kind, n.game, n.room, n.at, n.read, o.id as by, o.name, o.face from notices n left join people o on o.id = n.by
    where n.person = $1 order by n.id desc limit ${SHOWN}`, [person.id]);
  const unread = async person => (await db.one('select count(*) as count from notices where person = $1 and not read', [person.id])).count;
  const readAll = person => db.query('update notices set read = true where person = $1 and not read', [person.id]);
  const tidy = () => db.query('delete from notices where at < now() - make_interval(days => $1)', [KEEP_DAYS]);

  return { add, invite, goesOn, answered, list, unread, readAll, tidy };
}
