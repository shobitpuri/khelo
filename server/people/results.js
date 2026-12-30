import { reached } from '../../web/engine/awards.js';

/* What was played, and what it adds up to: numbers and achievements. Nobody is ranked by skill: it stays a family game. */

const HISTORY = 40;

export function createResults({ db, zone = 'Asia/Kolkata' }) {
  /* ---------- numbers ---------- */

  async function gamesOf(id) {
    const rows = await db.query(`select p.game, count(*) as plays, count(*) filter (where p.result = 1 and p.players > 1) as wins, count(*) filter (where p.result = 0) as draws,
      sum(p.seconds) as seconds, count(*) filter (where p.players = 1 and p.result = 1) as cleared
      from plays p where p.person = $1 group by p.game`, [id]);
    return Object.fromEntries(rows.map(({ game, ...counts }) => [game, { ...counts, seconds: Number(counts.seconds) }]));
  }

  /* The longest row of wins, and of days. Puzzles alone don't count as wins in a row. */
  async function rowsOf(id) {
    const results = await db.query('select result from plays where person = $1 and players > 1 and result is not null order by at, id', [id]);
    let row = 0;
    let streak = 0;
    for (const { result } of results) {
      row = result === 1 ? row + 1 : 0;
      streak = Math.max(streak, row);
    }
    const found = await db.one(`select coalesce(max(length), 0) as days, coalesce(max(length) filter (where last >= (now() at time zone $2)::date - 1), 0) as today from (
        select count(*) as length, max(day) as last from (
          select day, day - (row_number() over (order by day))::int as start from (select distinct (at at time zone $2)::date as day from plays where person = $1) d
        ) s group by start) rows`, [id, zone]);
    return { streak, row, days: found.days, today: found.today };
  }

  async function numbersOf(id) {
    const [games, rows, others] = await Promise.all([
      gamesOf(id),
      rowsOf(id),
      db.one(`select count(*) filter (where accounts > 1) as together, count(*) filter (where accounts >= 4) as crowded,
        (select count(distinct o.person) from plays m join plays o on o.match = m.match and o.person <> m.person where m.person = $1) as rivals,
        (select count(*) from friends where agreed is not null and $1 in (asker, friend)) as friends
        from plays where person = $1`, [id])
    ]);
    const all = Object.values(games);
    const sum = what => all.reduce((total, game) => total + game[what], 0);
    return { games, plays: sum('plays'), wins: sum('wins'), draws: sum('draws'), seconds: sum('seconds'), ...rows, ...others };
  }

  /* ---------- achievements ---------- */

  async function giveAwards(id) {
    const ids = reached(await numbersOf(id));
    if (!ids.length) return [];
    const fresh = await db.query('insert into awards (person, award) select $1, unnest($2::text[]) on conflict do nothing returning award', [id, ids]);
    return fresh.map(({ award }) => award);
  }

  const awardsOf = id => db.query('select award, at from awards where person = $1', [id]);

  /* The ones nobody has shown yet. */
  async function freshAwards(id) {
    const rows = await db.query('update awards set seen = true where person = $1 and not seen returning award', [id]);
    return rows.map(({ award }) => award);
  }

  /* ---------- a game in a room ---------- */

  /*
   * One game that ended: { room, round, game, seconds, level, seats: [{ account, name, cpu, left, place, result }] }.
   * An account counts once, and a seat that a CPU finished never wins.
   */
  async function addMatch({ room, round, game, seconds, level, seats }) {
    const wanted = [...new Set(seats.map(({ account }) => account).filter(Boolean))];
    if (!wanted.length) return;
    const there = await db.query('select id from people where id = any($1::bigint[])', [wanted]);
    const known = new Set(there.map(({ id }) => id));
    const players = seats.filter(({ account }, k) => known.has(account) && seats.findIndex(seat => seat.account === account) === k);
    if (!players.length) return;
    const isNew = await db.together(async ask => {
      const shown = seats.map(({ account, name, cpu, left, place }) => ({ account: account || 0, name: account ? '' : name, cpu: !!cpu, left: !!left, place }));
      const [match] = await ask('insert into matches (room, round, game, seconds, seats) values ($1, $2, $3, $4, $5) on conflict do nothing returning id', [room, round, game, seconds, JSON.stringify(shown)]);
      if (!match) return false;
      for (const { account, left, place, result } of players) {
        await ask(`insert into plays (person, match, key, game, how, seconds, players, accounts, level, place, result) values ($1, $2, $3, $4, 'room', $5, $6, $7, $8, $9, $10)`,
          [account, match.id, `${room} ${round}`, game, seconds, seats.length, players.length, seats.some(({ cpu }) => cpu) ? level : 0, place, left && result >= 0 ? null : result]);
      }
      return true;
    });
    if (isNew) for (const { account } of players) await giveAwards(account);
  }

  /* ---------- a game on one screen: the device says how it went, so only friends see it ---------- */

  async function addOwn(id, { key, game, seconds, players, level, place, result, variant, points, ago }) {
    await db.query(`insert into plays (person, key, game, how, at, seconds, players, level, place, result, variant, points)
      values ($1, $2, $3, 'own', now() - make_interval(secs => $4), $5, $6, $7, $8, $9, $10, $11) on conflict do nothing`,
      [id, `own ${key}`, game, ago, seconds, players, level, place, result, variant, points]);
    return giveAwards(id);
  }

  /* ---------- history ---------- */

  async function namesOf(ids) {
    const rows = await db.query('select id, name from people where id = any($1::bigint[])', [[...new Set(ids.filter(Boolean))]]);
    return new Map(rows.map(({ id, name }) => [id, name]));
  }

  const historyOf = id => db.query(`select p.game, p.at, p.seconds, p.players, p.level, p.place, p.result, p.how, m.seats
    from plays p left join matches m on m.id = p.match where p.person = $1 order by p.at desc, p.id desc limit $2`, [id, HISTORY]);

  /* The best points for each kind of puzzle. */
  const bestsOf = id => db.query(`select distinct on (game, variant) game, variant, points, seconds from plays
    where person = $1 and points is not null order by game, variant, points desc, seconds`, [id]);

  return { numbersOf, giveAwards, awardsOf, freshAwards, addMatch, addOwn, namesOf, historyOf, bestsOf };
}
