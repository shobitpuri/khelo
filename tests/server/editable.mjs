/* A server for tests that need a certain position: POST /edit/CODE with a script that changes G. */
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { engines } from '../../server/engines.js';
import { createGateway } from '../../server/gateway.js';
import { createPeople } from '../../server/people/index.js';
import { createRooms } from '../../server/rooms.js';
import { loadSite, serveSite } from '../../server/site.js';
import { think } from '../../server/thinkers.js';

const site = loadSite(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../web'));
const rooms = createRooms({ engines, think });

async function edit(req, res) {
  let script = '';
  for await (const part of req) script += part;
  const { room } = await rooms.find(req.url.slice(6));
  room.table.edit(new Function('G', script));
  res.end('ok');
}

const server = http.createServer((req, res) => (req.method === 'POST' ? edit(req, res) : serveSite(req, res, site, { leaving: false })));
createGateway({ server, rooms, people: createPeople({}) });
server.listen(Number(process.argv[2]));
