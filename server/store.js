import Valkey from 'iovalkey';

/*
 * Keeps every room outside the servers, so a room outlives the server that runs it.
 * One server owns a room at a time, on a short lease. A server that lost its lease can't write.
 */

const LEASE_MS = 4000;
const KEEP_S = 60 * 60;

const [LOST, KEPT, NOT_SAVED] = [0, 1, 2];

/* A lease nobody has (the store restarted) is taken again. */
const KEEP = `-- keep
local owner = redis.call('get', KEYS[1])
if owner and owner ~= ARGV[1] then return ${LOST} end
redis.call('set', KEYS[1], ARGV[1], 'PX', ARGV[2])
if ARGV[3] ~= '' then redis.call('set', KEYS[2], ARGV[3], 'EX', ARGV[4]) end
return redis.call('exists', KEYS[2]) == 1 and ${KEPT} or ${NOT_SAVED}`;

const LET_GO = `-- let go
if redis.call('get', KEYS[1]) ~= ARGV[1] then return 0 end
if ARGV[2] == 'forget' then redis.call('del', KEYS[2]) end
return redis.call('del', KEYS[1])`;

const ownerKey = code => `khelo:owner:${code}`;
const roomKey = code => `khelo:room:${code}`;

export function createStore({ url, address, id }) {
  const me = `${address} ${id}`;
  const valkey = new Valkey(url, { maxRetriesPerRequest: 1, connectTimeout: 2000, retryStrategy: tries => Math.min(2000, tries * 100) });
  valkey.defineCommand('keepRoom', { numberOfKeys: 2, lua: KEEP });
  valkey.defineCommand('letGoOfRoom', { numberOfKeys: 2, lua: LET_GO });
  let working = true;
  valkey.on('error', error => {
    if (working) console.error('the store does not answer:', error.message);
    working = false;
  });
  valkey.on('ready', () => { working = true; });

  return {
    working: () => working,

    /* For the numbers of the back room. */
    shelf: valkey,

    /* Mine from now on, with what was saved. Or somebody else's, with their address. */
    async claim(code) {
      const got = await valkey.set(ownerKey(code), me, 'PX', LEASE_MS, 'NX');
      if (!got) {
        const owner = await valkey.get(ownerKey(code));
        if (owner !== me) return { mine: false, owner: owner && owner.split(' ')[0] };
      }
      const saved = await valkey.get(roomKey(code));
      return { mine: true, saved: saved && JSON.parse(saved) };
    },

    /* Renews the lease, and saves the room when it is given. */
    async keep(code, room = null) {
      const result = await valkey.keepRoom(ownerKey(code), roomKey(code), me, LEASE_MS, room ? JSON.stringify(room) : '', KEEP_S);
      return { lost: result === LOST, saved: result === KEPT };
    },

    letGo: code => valkey.letGoOfRoom(ownerKey(code), roomKey(code), me, 'keep'),
    forget: code => valkey.letGoOfRoom(ownerKey(code), roomKey(code), me, 'forget'),
    close: () => valkey.quit().catch(() => {})
  };
}
