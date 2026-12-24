const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 8080;
const PUBLIC_DIR = process.env.PUBLIC_DIR || path.join(__dirname, '..', 'web');
const ROOM_IDLE_MS = 2 * 60 * 60 * 1000;
const HEARTBEAT_MS = 25 * 1000;
const MAX_MESSAGE_BYTES = 256 * 1024;
const MAX_PLAYERS = 12;
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

const rooms = new Map();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2'
};
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.txt', '.webmanifest']);

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
}

function loadFile(full) {
  const ext = path.extname(full);
  const plain = fs.readFileSync(full);
  const gzip = COMPRESS.has(ext) ? zlib.gzipSync(plain, { level: 9 }) : null;
  return { plain, gzip, type: TYPES[ext] || 'application/octet-stream' };
}

function loadSite() {
  const site = new Map();
  for (const full of filesIn(PUBLIC_DIR)) {
    const urlPath = '/' + path.relative(PUBLIC_DIR, full).split(path.sep).join('/');
    site.set(urlPath, loadFile(full));
  }
  site.set('/', site.get('/index.html'));
  return site;
}

let site = loadSite();

function newCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
  } while (rooms.has(code));
  return code;
}

function send(socket, message) {
  if (socket && socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}

function touch(room) {
  room.lastActive = Date.now();
}

function playerList(room) {
  return [...room.players.values()].map(p => ({ id: p.id, name: p.name, online: !!p.socket }));
}

function createRoom(screenSocket) {
  const room = {
    code: newCode(),
    key: crypto.randomBytes(16).toString('hex'),
    screen: screenSocket,
    players: new Map(),
    lastActive: Date.now()
  };
  rooms.set(room.code, room);
  return room;
}

function handleHost(socket, message) {
  let room = rooms.get(String(message.code || '').toUpperCase());
  if (!room || room.key !== message.key) room = createRoom(socket);
  if (room.screen && room.screen !== socket) room.screen.close(4000, 'replaced');
  room.screen = socket;
  socket.room = room;
  socket.role = 'screen';
  touch(room);
  send(socket, { t: 'room', code: room.code, key: room.key, players: playerList(room) });
}

function handleJoin(socket, message) {
  const room = rooms.get(String(message.code || '').toUpperCase());
  if (!room) {
    send(socket, { t: 'error', reason: 'no-room' });
    return;
  }
  const id = String(message.id || '').slice(0, 64);
  const name = String(message.name || '').trim().slice(0, 16) || 'Player';
  if (!id) {
    send(socket, { t: 'error', reason: 'bad-id' });
    return;
  }
  let player = room.players.get(id);
  if (!player && room.players.size >= MAX_PLAYERS) {
    send(socket, { t: 'error', reason: 'room-full' });
    return;
  }
  if (!player) {
    player = { id, name, socket: null };
    room.players.set(id, player);
  }
  if (player.socket && player.socket !== socket) player.socket.close(4001, 'replaced');
  player.name = name;
  player.socket = socket;
  socket.room = room;
  socket.role = 'player';
  socket.playerId = id;
  touch(room);
  send(socket, { t: 'joined', code: room.code, screen: !!room.screen });
  send(room.screen, { t: 'join', id, name });
}

function handleFromScreen(socket, message) {
  const room = socket.room;
  touch(room);
  if (message.t === 'to') {
    const player = room.players.get(message.id);
    if (player) send(player.socket, { t: 'data', data: message.data });
  } else if (message.t === 'all') {
    for (const player of room.players.values()) send(player.socket, { t: 'data', data: message.data });
  } else if (message.t === 'close') {
    for (const player of room.players.values()) {
      send(player.socket, { t: 'error', reason: 'closed' });
      if (player.socket) player.socket.close(4003, 'closed');
    }
    room.screen = null;
    rooms.delete(room.code);
    socket.room = null;
  } else if (message.t === 'kick') {
    const player = room.players.get(message.id);
    if (player) {
      send(player.socket, { t: 'error', reason: 'removed' });
      if (player.socket) player.socket.close(4002, 'removed');
      room.players.delete(message.id);
    }
  }
}

function handleFromPlayer(socket, message) {
  const room = socket.room;
  touch(room);
  if (message.t === 'up') send(room.screen, { t: 'up', id: socket.playerId, data: message.data });
}

function handleClose(socket) {
  const room = socket.room;
  if (!room) return;
  if (socket.role === 'screen' && room.screen === socket) {
    room.screen = null;
    for (const player of room.players.values()) send(player.socket, { t: 'screen', online: false });
  }
  if (socket.role === 'player') {
    const player = room.players.get(socket.playerId);
    if (player && player.socket === socket) {
      player.socket = null;
      send(room.screen, { t: 'left', id: player.id });
    }
  }
}

function handleMessage(socket, raw) {
  let message;
  try {
    message = JSON.parse(raw);
  } catch (e) {
    return;
  }
  if (!message || typeof message.t !== 'string') return;
  if (message.t === 'host') return handleHost(socket, message);
  if (message.t === 'join') return handleJoin(socket, message);
  if (message.t === 'ping') return send(socket, { t: 'pong' });
  if (!socket.room) return;
  if (socket.role === 'screen' && socket.room.screen === socket) handleFromScreen(socket, message);
  if (socket.role === 'player') handleFromPlayer(socket, message);
}

function serveHttp(req, res) {
  const queryStart = req.url.indexOf('?');
  const pathname = queryStart === -1 ? req.url : req.url.slice(0, queryStart);
  const search = queryStart === -1 ? '' : req.url.slice(queryStart);
  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end();
    return;
  }
  const file = site.get(pathname);
  if (!file) {
    serveMissing(res, pathname, search);
    return;
  }
  const gzip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = gzip ? file.gzip : file.plain;
  const headers = {
    'Content-Type': file.type,
    'Content-Length': body.length,
    'Cache-Control': 'private, no-cache',
    'Vary': 'Accept-Encoding',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  };
  if (gzip) headers['Content-Encoding'] = 'gzip';
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

function serveMissing(res, pathname, search) {
  if (path.extname(pathname)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  res.writeHead(302, { Location: '/' + search });
  res.end();
}

const server = http.createServer(serveHttp);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES });

wss.on('connection', socket => {
  socket.alive = true;
  socket.on('pong', () => { socket.alive = true; });
  socket.on('message', raw => {
    try {
      handleMessage(socket, raw);
    } catch (e) {
      console.error('dropped bad message:', e.message);
      socket.terminate();
    }
  });
  socket.on('close', () => handleClose(socket));
  socket.on('error', () => {});
});

setInterval(() => {
  for (const socket of wss.clients) {
    if (!socket.alive) {
      socket.terminate();
      continue;
    }
    socket.alive = false;
    socket.ping();
  }
}, HEARTBEAT_MS);

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const connected = room.screen || [...room.players.values()].some(p => p.socket);
    if (!connected && now - room.lastActive > ROOM_IDLE_MS) rooms.delete(code);
  }
}, 60 * 1000);

process.on('SIGHUP', () => {
  site = loadSite();
});

process.on('SIGTERM', () => {
  server.close();
  process.exit(0);
});

server.listen(PORT, () => {
  console.log(`khelo listening on :${PORT}`);
});
