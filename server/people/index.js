import { createAccounts } from './accounts.js';
import { createApi, noAccounts, tokenOf } from './api.js';
import { createDatabase } from './database.js';
import { createLimits } from './limits.js';

/* Accounts and all they bring. Without a database there is none of it, and Khelo plays on. */

const TIDY_MS = 60 * 60 * 1000;

const NOTHING = {
  takes: () => false,
  whoIs: async () => null,
  forOwner: null,
  close: async () => {}
};

const isMine = url => /^\/me(\/|\?|$)/.test(url);

export function createPeople({ url }) {
  if (!url) return { ...NOTHING, takes: (req, res) => isMine(req.url) && (noAccounts.handle(req, res), true) };
  const db = createDatabase({ url });
  const accounts = createAccounts({ db });
  const limits = createLimits({ db });
  const api = createApi({ accounts, limits });
  const tidying = setInterval(() => limits.tidy().catch(() => {}), TIDY_MS);
  tidying.unref();

  return {
    db,
    takes(req, res) {
      if (!isMine(req.url)) return false;
      api.handle(req, res);
      return true;
    },
    /* The account on a new connection. A guest when anything goes wrong. */
    whoIs: async headers => {
      const token = tokenOf(headers);
      return token ? accounts.whoIs(token).catch(() => null) : null;
    },
    forOwner: accounts.forOwner,
    async close() {
      clearInterval(tidying);
      await db.close();
    }
  };
}
