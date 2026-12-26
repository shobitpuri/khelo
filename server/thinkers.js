import os from 'node:os';
import { Worker } from 'node:worker_threads';

/* CPU players think here, away from the rooms, so nobody waits for them. */

const MOST = Math.max(1, Math.min(2, os.availableParallelism() - 1));
const MEMORY = { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16 };
const idle = [];
const waiting = [];
const asked = new Map();
let started = 0;
let lastJob = 0;

function giveUp(worker) {
  started -= 1;
  const job = asked.get(worker);
  asked.delete(worker);
  if (job) job.done(null);
  next();
}

function start() {
  started += 1;
  const worker = new Worker(new URL('./think-worker.js', import.meta.url), { resourceLimits: MEMORY });
  worker.unref();
  worker.on('message', ({ action }) => {
    const job = asked.get(worker);
    asked.delete(worker);
    idle.push(worker);
    job.done(action);
    next();
  });
  worker.on('error', error => {
    console.error('a thinker stopped:', error.message);
    giveUp(worker);
  });
  return worker;
}

function next() {
  if (!waiting.length) return;
  const worker = idle.pop() || (started < MOST ? start() : null);
  if (!worker) return;
  const job = waiting.shift();
  asked.set(worker, job);
  worker.postMessage(job.question);
}

export function think(game, G, seat) {
  return new Promise(done => {
    lastJob += 1;
    waiting.push({ question: { job: lastJob, game, G, seat }, done });
    next();
  });
}
