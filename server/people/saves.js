import { Refusal } from './accounts.js';
import { GAMES } from '../../web/app/registry.js';

/* Games in progress on one screen, and settings, the same on every device. The newest wins. */

const NAMES = new Set([...Object.values(GAMES).map(({ key }) => key), 'khelo-look', 'khelo-home', 'khelo-recent']);
const MOST = 200 * 1024;

export function createSaves({ db }) {
  /* Everything that changed after a number the device remembers. */
  async function since(person, rev) {
    const saves = await db.query('select name, value, rev, (extract(epoch from at) * 1000)::bigint as at from saves where person = $1 and rev > $2 order by rev', [person.id, Math.max(0, Number(rev) || 0)]);
    return { saves };
  }

  /* seen: the number this device had. When another device was faster, it gets that one instead, unless its own is newer. */
  async function put(person, { name, value, seen, age }) {
    if (!NAMES.has(name)) throw new Refusal('There is no such game.');
    if (value !== null && (typeof value !== 'string' || value.length > MOST)) throw new Refusal('That is too much.', 413);
    const seconds = Math.min(30 * 24 * 3600, Math.max(0, Number(age) || 0));
    const kept = await db.one(`insert into saves as s (person, name, value, rev, at) values ($1, $2, $3, nextval('revs'), now() - make_interval(secs => $5))
      on conflict (person, name) do update set value = excluded.value, rev = excluded.rev, at = excluded.at where s.rev = $4 or s.at < excluded.at returning rev`, [person.id, name, value, Number(seen) || 0, seconds]);
    if (kept) return { rev: kept.rev };
    return { newer: await db.one('select name, value, rev from saves where person = $1 and name = $2', [person.id, name]) };
  }

  return { since, put };
}
