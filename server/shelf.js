/* Keeps numbers in this server's memory, with the commands of Valkey. For one server without a store. */

export function createShelf() {
  const things = new Map();
  const open = (key, make) => {
    if (!things.has(key)) things.set(key, make());
    return things.get(key);
  };
  const hash = key => open(key, () => new Map());
  const set = key => open(key, () => new Set());
  const list = key => open(key, () => []);

  return {
    async hset(key, field, value) {
      hash(key).set(field, String(value));
    },
    async hincrby(key, field, count) {
      const total = Number(hash(key).get(field) || 0) + Number(count);
      hash(key).set(field, String(total));
      return total;
    },
    hgetall: async key => Object.fromEntries(hash(key)),
    hexists: async (key, field) => (hash(key).has(field) ? 1 : 0),
    hlen: async key => hash(key).size,
    async hdel(key, ...fields) {
      return fields.filter(field => hash(key).delete(field)).length;
    },
    async sadd(key, member) {
      if (set(key).has(member)) return 0;
      set(key).add(member);
      return 1;
    },
    scard: async key => set(key).size,
    sismember: async (key, member) => (set(key).has(member) ? 1 : 0),
    async sintercard(count, one, other) {
      return [...set(one)].filter(member => set(other).has(member)).length;
    },
    async pfadd(key, member) {
      set(key).add(member);
    },
    pfcount: async (...keys) => new Set(keys.flatMap(key => [...set(key)])).size,
    async lpush(key, value) {
      list(key).unshift(value);
    },
    async ltrim(key, from, to) {
      things.set(key, list(key).slice(from, to + 1));
    },
    lrange: async (key, from, to) => list(key).slice(from, to < 0 ? undefined : to + 1),
    async expire() {},
    config: async (_, name) => [name, name === 'save' ? '' : 'no']
  };
}
