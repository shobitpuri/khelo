/* A real Postgres inside this process, for tests and for trying things out. It hears one line at a time: DATABASE_LINES=1.
   node tests/server/pretend_database.mjs 5433 [folder] */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

export async function pretendDatabase(port, folder) {
  const db = await PGlite.create(folder ? { dataDir: folder } : {});
  let server = null;
  const start = async () => {
    server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 });
    await server.start();
  };
  await start();
  return {
    url: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`,
    db,
    /* The database goes away, and comes back. */
    vanish: () => server.stop(),
    comeBack: start,
    async close() {
      await server.stop().catch(() => {});
      await db.close();
    }
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  const { url } = await pretendDatabase(Number(process.argv[2]) || 5433, process.argv[3]);
  console.log(url);
}
