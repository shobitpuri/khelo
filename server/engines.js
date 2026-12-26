import { isMainThread } from 'node:worker_threads';
import { GAMES } from '../web/app/registry.js';

/* Every game whose rules can run here, without a screen. */

const ids = Object.keys(GAMES);

export const engines = Object.fromEntries(await Promise.all(ids.map(async id => {
  const { engine } = await import(`../web/games/${id}/engine.js`);
  if (engine.load && isMainThread) await engine.load();
  return [id, engine];
})));
