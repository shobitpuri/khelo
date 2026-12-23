import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const serverDir = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../server');
const require = createRequire(path.join(serverDir, 'server.js'));
const WebSocket = require('ws');
const PORT = 8097;

let failed = 0;

function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` (${detail})`}`);
  if (!ok) failed += 1;
}

function rawGet(target) {
  return new Promise(resolve => {
    const socket = net.connect(PORT, '127.0.0.1', () => {
      socket.write(`GET ${target} HTTP/1.1\r\nHost: test\r\nConnection: close\r\n\r\n`);
    });
    let answer = '';
    socket.on('data', chunk => { answer += chunk; });
    socket.on('close', () => resolve(answer));
    socket.on('error', () => resolve(''));
  });
}

function header(answer, name) {
  const line = answer.split('\r\n').find(text => text.toLowerCase().startsWith(name + ':'));
  return line ? line.slice(name.length + 1).trim() : '';
}

function sendBadMessage() {
  return new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    ws.on('open', () => ws.send('{"t":"join","id":"a","code":{"toString":1,"valueOf":1}}'));
    ws.on('close', () => resolve());
    ws.on('error', () => resolve());
  });
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function healthy() {
  await wait(300);
  return (await rawGet('/healthz')).startsWith('HTTP/1.1 200');
}

const server = spawn('node', ['server.js'], { cwd: serverDir, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
await wait(800);

try {
  await rawGet('//');
  check('a request for // does not stop the server', await healthy(), 'server stopped');

  await sendBadMessage();
  check('a bad WebSocket message does not stop the server', await healthy(), 'server stopped');

  const script = await rawGet('/app/main.js');
  check('files are sent with Cache-Control: private, no-cache', header(script, 'cache-control') === 'private, no-cache', header(script, 'cache-control'));

  const missing = await rawGet('/join?room=ABCD');
  check('a missing page goes home and keeps its query', header(missing, 'location') === '/?room=ABCD', header(missing, 'location'));
} finally {
  server.kill();
}

process.exit(failed ? 1 : 0);
