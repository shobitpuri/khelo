/*
 * The boards, for fun: no ratings and no ranks. Games in rooms count, because the server saw them.
 * Puzzles are only compared among friends: a device could make its points up.
 * Whoever wants to be seen by friends only, or by nobody, is left out for the others.
 */

const MOST = 20;

export function createBoards({ db, friends, zone = 'Asia/Kolkata' }) {
  const FRIENDS = `(p.id = $1 or (p.sees <> 'me' and not p.blocked and p.id in (${friends.MINE})))`;
  const EVERYONE = `(p.id = $1 or (p.sees = 'everyone' and not p.blocked) or ${FRIENDS})`;
  const WEEK = `date_trunc('week', now() at time zone '${zone}') at time zone '${zone}'`;

  const wins = (who, since, game) => [`select p.id, p.name, p.face, count(*) filter (where y.result = 1) as value, count(*) as more
    from plays y join people p on p.id = y.person where y.how = 'room' and y.accounts > 1 and ($2 = '' or y.game = $2) and ${who} ${since}
    group by p.id`, [game]];

  const points = (since, game, variant) => [`select distinct on (p.id) p.id, p.name, p.face, y.points as value, y.seconds as more
    from plays y join people p on p.id = y.person where y.points is not null and y.game = $2 and y.variant = $3 and ${FRIENDS} ${since}
    order by p.id, y.points desc, y.seconds`, [game, variant]];

  async function board(person, { game = '', variant = '', who, time }, puzzles) {
    const isPuzzle = puzzles.has(game);
    const known = isPuzzle ? await db.query(`select distinct y.variant from plays y join people p on p.id = y.person where y.game = $2 and y.points is not null and ${FRIENDS} order by 1`, [person.id, game]) : [];
    const variants = known.map(row => row.variant);
    const kind = variants.includes(variant) ? variant : variants[0] || '';
    const since = time === 'all' ? '' : `and y.at >= ${WEEK}`;
    const [text, values] = isPuzzle ? points(since, game, kind) : wins(who === 'everyone' ? EVERYONE : FRIENDS, since, game);
    const rows = await db.query(`select * from (${text}) r order by value desc, more ${isPuzzle ? '' : 'desc'}, name limit ${MOST}`, [person.id, ...values]);
    return { kind: isPuzzle ? 'points' : 'wins', variants, variant: kind, rows: rows.map(({ id, name, face, value, more }) => ({ name, face, value, more, me: id === person.id })) };
  }

  return { board };
}
