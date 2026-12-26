import { parentPort } from 'node:worker_threads';
import { engines } from './engines.js';

parentPort.on('message', async ({ job, game, G, seat }) => {
  const { load, think } = engines[game];
  if (load) await load();
  const action = await think(G, seat);
  parentPort.postMessage({ job, action });
});
