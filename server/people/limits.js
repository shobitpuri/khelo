/* Counts tries for all servers together, and forgets them after a while. */

export function createLimits({ db }) {
  async function add(key, minutes) {
    const { count } = await db.one(`insert into tries (key, count, until) values ($1, 1, now() + make_interval(mins => $2))
      on conflict (key) do update set count = case when tries.until < now() then 1 else tries.count + 1 end,
      until = case when tries.until < now() then excluded.until else tries.until end returning count`, [key, minutes]);
    return count;
  }

  return {
    /* True while there have been fewer than that many. */
    allows: async (key, most, minutes) => (await add(key, minutes)) <= most,
    forget: key => db.query('delete from tries where key = $1', [key]),
    tidy: () => db.query('delete from tries where until < now()')
  };
}
