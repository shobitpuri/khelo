import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackRoom } from './backroom.js';
import { createCounts } from './counts.js';
import { engines } from './engines.js';
import { createGateway } from './gateway.js';
import { createPeople } from './people/index.js';
import { createRooms } from './rooms.js';
import { createShelf } from './shelf.js';
import { loadSite, serveSite } from './site.js';
import { createStore } from './store.js';
import { think } from './thinkers.js';

const PORT = Number(process.env.PORT) || 8080;
const PUBLIC_DIR = process.env.PUBLIC_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
/* Where other servers reach this one, and the store that keeps rooms. Without a store, one server does everything. */
const ADDRESS = process.env.ADDRESS || `127.0.0.1:${PORT}`;
const { STORE_URL, DATABASE_URL, DATABASE_LINES, BACK_ROOM_PASSWORD, BACK_ROOM_PATH } = process.env;
const TIME_ZONE = process.env.TIME_ZONE || 'Asia/Kolkata';

/* A kept game is played now, or could be: accounts ask. */
const places = {
  isPlayed: (code, keep) => rooms.isPlayed(code, keep),
  goesOn: (game, version) => !!engines[game] && (engines[game].version || 1) === version
};

const people = createPeople({ url: DATABASE_URL, most: Number(DATABASE_LINES) || undefined, zone: TIME_ZONE, places });
const store = STORE_URL ? createStore({ url: STORE_URL, address: ADDRESS, id: crypto.randomUUID() }) : null;
let site = loadSite(PUBLIC_DIR);
const rooms = createRooms({ engines, think, store, people, version: () => site.version });

const games = Object.keys(engines);
const counts = createCounts({ shelf: store ? store.shelf : createShelf(), zone: TIME_ZONE, games });
const backRoom = createBackRoom({ counts, games, people: people.forOwner, password: BACK_ROOM_PASSWORD, route: BACK_ROOM_PATH });

const server = http.createServer((req, res) => {
  if (people.takes(req, res) || backRoom.takes(req, res)) return;
  serveSite(req, res, site, { leaving: rooms.leaving });
});
const gateway = createGateway({ server, rooms, people });

process.on('SIGHUP', () => {
  site = loadSite(PUBLIC_DIR);
});

/* Running games are handed to the next server. */
async function leave() {
  const handedOver = rooms.handOver();
  gateway.sendAway();
  await handedOver;
  server.close();
  await Promise.race([people.close(), new Promise(done => { setTimeout(done, 2000); })]);
  setTimeout(() => process.exit(0), 200);
}

process.on('SIGTERM', leave);
process.on('message', message => message === 'leave' && leave());

server.listen(PORT, () => {
  console.log(`khelo listening on :${PORT}${store ? ', with a store' : ''}`);
});
