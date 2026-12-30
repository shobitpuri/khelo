import pg from 'pg';
import { STEPS } from './schema.js';

/*
 * The database for accounts. Nothing else in Khelo needs it: it connects by itself, now or later,
 * and whoever asks while it is away gets an Away error at once.
 */

const MOST_LINES = 5;
const CONNECT_MS = 3000;
const LONGEST_MS = 8000;
const AGAIN_MS = 5000;
const LOCK = 5419;
const INT8 = 20;

pg.types.setTypeParser(INT8, Number);

export class Away extends Error {}

/* The line broke, or the server stops. Other errors are ours. */
const isAway = ({ code = '', message = '' }) => /^(08|57P|53)/.test(code) || /^E[A-Z]+$/.test(code) || /timeout|terminated|Connection|connect/i.test(message);

export function createDatabase({ url, most = MOST_LINES, log = console }) {
  const pool = new pg.Pool({ connectionString: url, max: most, connectionTimeoutMillis: CONNECT_MS, query_timeout: LONGEST_MS, allowExitOnIdle: true });
  const whenReady = [];
  let ready = false;
  let closed = false;
  let told = false;
  let timer = 0;

  pool.on('error', () => {});

  function lost(error) {
    if (!told) log.error('the database does not answer:', error.message);
    told = true;
  }

  async function run(work) {
    if (!ready) throw new Away('the database is not there yet');
    try {
      const result = await work();
      told = false;
      return result;
    } catch (error) {
      if (!isAway(error)) throw error;
      lost(error);
      throw new Away(error.message);
    }
  }

  const query = (text, values = []) => run(async () => (await pool.query(text, values)).rows);

  /* All of it, or nothing. */
  async function together(work) {
    const line = await pool.connect();
    let broken = null;
    const onBreak = error => { broken = error; };
    line.on('error', onBreak);
    try {
      await line.query('begin');
      const result = await work(async (text, values = []) => (await line.query(text, values)).rows);
      await line.query('commit');
      return result;
    } catch (error) {
      broken = broken || (isAway(error) ? error : null);
      await line.query('rollback').catch(problem => { broken = problem; });
      throw error;
    } finally {
      line.release(broken || undefined);
      line.off('error', onBreak);
    }
  }

  /* One server at a time makes the tables. */
  async function build() {
    await together(async ask => {
      await ask('select pg_advisory_xact_lock($1)', [LOCK]);
      await ask('create table if not exists steps (step int primary key, taken timestamptz not null default now())');
      const [{ count }] = await ask('select count(*) as count from steps');
      for (let step = count; step < STEPS.length; step++) {
        await ask(STEPS[step]);
        await ask('insert into steps (step) values ($1)', [step]);
      }
    });
  }

  async function start() {
    try {
      await build();
      ready = true;
      told = false;
      whenReady.splice(0).forEach(tell => tell());
    } catch (error) {
      lost(error);
      if (!closed) timer = setTimeout(start, AGAIN_MS);
      if (timer.unref) timer.unref();
    }
  }

  start();

  return {
    query,
    one: async (text, values) => (await query(text, values))[0] || null,
    together: work => run(() => together(work)),
    get ready() { return ready; },
    whenReady: () => (ready ? Promise.resolve() : new Promise(tell => { whenReady.push(tell); })),
    async close() {
      closed = true;
      clearTimeout(timer);
      await pool.end().catch(() => {});
    }
  };
}
