/* A server with a store that updates itself to a changed copy of web/ when it reads a line: node updating.mjs PORT STORE_PORT */
import { spawn } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pretendStore } from '../../tools/pretend_store.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [PORT, STORE] = process.argv.slice(2).map(Number);
const next = mkdtempSync(path.join(os.tmpdir(), 'khelo-next-'));
cpSync(path.join(ROOT, 'web'), next, { recursive: true });
appendFileSync(path.join(next, 'app/base.css'), '\n:root{--updated:yes}\n');
pretendStore(STORE);

const start = folder => spawn('node', ['server/server.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), PUBLIC_DIR: folder, STORE_URL: `redis://127.0.0.1:${STORE}` },
  stdio: ['ignore', 'ignore', 'inherit', 'ipc']
});

let running = start(path.join(ROOT, 'web'));

process.stdin.once('data', () => {
  running.once('exit', () => { running = start(next); });
  running.send('leave');
});

process.on('exit', () => {
  running.kill();
  rmSync(next, { recursive: true, force: true });
});
