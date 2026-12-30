import { Away } from './database.js';

/* Work that waits in line while the database is away. Nothing in a game ever waits for it. */

const MOST = 1000;
const AGAIN_MS = 3000;

export function createLater({ log = console } = {}) {
  const line = [];
  let working = false;
  let timer = 0;

  async function go() {
    if (working) return;
    working = true;
    clearTimeout(timer);
    while (line.length) {
      try {
        await line[0]();
        line.shift();
      } catch (error) {
        if (error instanceof Away) {
          timer = setTimeout(go, AGAIN_MS);
          timer.unref();
          break;
        }
        log.error('accounts, later:', error);
        line.shift();
      }
    }
    working = false;
  }

  return {
    add(work) {
      if (line.length >= MOST) line.splice(working ? 1 : 0, 1);
      line.push(work);
      return go();
    },
    get waiting() { return line.length; },
    go
  };
}
