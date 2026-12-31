import { createAccounts } from './accounts.js';
import { createApi, noAccounts, tokenOf } from './api.js';
import { createBoards } from './boards.js';
import { createDatabase } from './database.js';
import { createFriends } from './friends.js';
import { createKeeps } from './keeps.js';
import { createLater } from './later.js';
import { createLimits } from './limits.js';
import { createLive } from './live.js';
import { createNotices } from './notices.js';
import { createOwner } from './owner.js';
import { createResults } from './results.js';
import { createSaves } from './saves.js';

/* Accounts and all they bring. Without a database there is none of it, and Khelo plays on. */

const TIDY_MS = 60 * 60 * 1000;

const NOTHING = {
  takes: () => false,
  hasToken: () => false,
  whoIs: async () => null,
  live: { async join() {}, leave() {}, async doing() {} },
  forOwner: null,
  onEnd() {},
  onKeep: async () => false,
  onKeepAt() {},
  onKeepGone() {},
  findKeep: async () => null,
  close: async () => {}
};

const isMine = url => /^\/me(\/|\?|$)/.test(url);

/* places tells about rooms: isPlayed(code, keep) and goesOn(game, version). */
export function createPeople({ url, most, zone, places }) {
  if (!url) return { ...NOTHING, takes: (req, res) => isMine(req.url) && (noAccounts.handle(req, res), true) };
  const db = createDatabase({ url, most });
  const accounts = createAccounts({ db });
  const limits = createLimits({ db });
  const results = createResults({ db, zone });
  const friends = createFriends({ db });
  const boards = createBoards({ db, friends, zone });
  const keeps = createKeeps({ db });
  const saves = createSaves({ db });
  const live = createLive({ db, friends });
  const notices = createNotices({ db, live });
  const later = createLater();
  const api = createApi({ accounts, limits, more: { results, friends, boards, keeps, saves, places, notices, live } });
  const tidying = setInterval(() => Promise.all([limits.tidy(), keeps.tidy(), notices.tidy()]).catch(() => {}), TIDY_MS);
  tidying.unref();

  return {
    db,
    live,
    takes(req, res) {
      if (!isMine(req.url)) return false;
      api.handle(req, res);
      return true;
    },
    hasToken: headers => !!tokenOf(headers),
    /* The account on a new connection. A guest when anything goes wrong. */
    whoIs: async headers => {
      const token = tokenOf(headers);
      return token ? accounts.whoIs(token).catch(() => null) : null;
    },
    forOwner: createOwner({ db }),

    /* ---------- what rooms tell ---------- */

    onEnd: match => { later.add(() => results.addMatch(match)); },
    /* True once it is really kept. While the database is away it waits in line. */
    async onKeep(keep) {
      try {
        return await keeps.save(keep);
      } catch (error) {
        later.add(() => keeps.save(keep));
        return false;
      }
    },
    /* `there`: the accounts that are in the room already. */
    onKeepAt(id, code, there = []) {
      later.add(() => keeps.at(id, code));
      if (code) notices.goesOn(id, code, there).catch(() => {});
    },
    onKeepGone: id => { later.add(() => keeps.forget(id)); },
    findKeep: (ids, id) => (ids.length && /^[0-9a-f-]{36}$/.test(id) ? keeps.open(ids, id).catch(() => null) : null),

    async close() {
      clearInterval(tidying);
      live.close();
      await later.go();
      await db.close();
    }
  };
}
