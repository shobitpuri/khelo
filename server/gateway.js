import { WebSocketServer } from 'ws';
import { PIPED, pipe } from './pipe.js';

/* Holds the connections and finds their rooms, here or on another server. */

const MOST_BYTES = 32 * 1024;
const SILENT_MS = 30 * 1000;
const MESSAGES_A_SECOND = 40;
const BURST = 120;
const ROOMS_AN_ADDRESS = 40;
const AN_HOUR_MS = 60 * 60 * 1000;
const AGAIN = 1012;
const WHO_MS = 1500;

export function createGateway({ server, rooms, people }) {
  const opened = new Map();
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MOST_BYTES });

  /* One address can't fill the server with rooms. */
  function mayOpen(line) {
    if (!line.address) return true;
    const count = opened.get(line.address) || 0;
    opened.set(line.address, count + 1);
    return count < ROOMS_AN_ADDRESS;
  }

  const newRoom = async line => (mayOpen(line) ? rooms.create() : null);

  /* Whose device this is. Another site's page can't use the cookie, and nobody waits long for the database. */
  function cookieOf({ headers }) {
    if (!people.hasToken(headers)) return '';
    if (headers[PIPED]) return headers.cookie;
    try {
      return new URL(headers.origin).host === headers.host ? headers.cookie : '';
    } catch (error) {
      return '';
    }
  }

  const soon = answer => Promise.race([answer, new Promise(done => { setTimeout(done, WHO_MS, null).unref(); })]);

  function refuse(line, reason) {
    line.post({ t: 'error', reason });
  }

  function text(value, most) {
    return typeof value === 'string' ? value.trim().slice(0, most) : '';
  }

  /* ---------- hello ---------- */

  /* A room on another server: this line only passes messages on. */
  function passOn(line, address, raw) {
    if (line.piped) line.socket.close(AGAIN, 'try again');
    else line.pass = pipe(line.socket, address, raw, line.cookie);
  }

  async function findRoom(line, message, raw) {
    const found = await rooms.find(text(message.code, 4).toUpperCase());
    if (found.elsewhere) passOn(line, found.elsewhere, raw);
    if (found.again) line.socket.close(AGAIN, 'try again');
    return found;
  }

  async function helloPerson(line, message, raw) {
    const { room, elsewhere, again } = message.open ? { room: await newRoom(line) } : await findRoom(line, message, raw);
    if (elsewhere || again || line.closed) return undefined;
    const id = text(message.id, 64);
    if (!room) return refuse(line, message.open ? 'busy' : 'no-room');
    if (!id) return refuse(line, 'bad-id');
    const account = await soon(line.account);
    if (line.closed) return undefined;
    const person = room.enter(line, { id, account, guest: !line.cookie, name: text(message.name, 16) || 'Player', watch: !!message.watch, page: text(message.page, 32), k: message.k || 0 });
    if (!person) return refuse(line, 'room-full');
    line.room = room;
    line.person = person;
    if (!account) line.account.then(late => late && !line.closed && room.recognise(person, late.id));
    return undefined;
  }

  async function helloScreen(line, message, raw) {
    const { room: known, elsewhere, again } = await findRoom(line, message, raw);
    if (elsewhere || again) return;
    const room = known && known.key === message.key ? known : await newRoom(line);
    if (line.closed) return;
    if (!room) return refuse(line, 'busy');
    line.room = room;
    line.screen = text(message.id, 64) || 'screen';
    line.post({ t: 'yours', code: room.code, key: room.key });
    room.enterScreen(line, { id: line.screen, page: text(message.page, 32), k: message.k || 0 });
  }

  /* Not in a room: a page of somebody who is logged in. */
  async function helloMe(line) {
    const account = await line.account;
    if (line.closed) return;
    if (!account) return refuse(line, 'guest');
    await people.live.join(line, account.id);
    if (line.closed) people.live.leave(line);
  }

  /* ---------- messages ---------- */

  function hello(line, message, raw) {
    if (line.greeted) return undefined;
    line.greeted = true;
    const answer = { screen: helloScreen, me: helloMe }[message.role] || helloPerson;
    return answer(line, message, raw).catch(error => dropped(line.socket, error));
  }

  function dropped(socket, error) {
    console.error('dropped a bad message:', error.message);
    socket.terminate();
  }

  function handle(line, message, raw) {
    const { room, person } = line;
    if (message.t === 'ping') return line.post({ t: 'pong', now: Date.now(), sent: message.sent });
    if (message.t === 'hello') return hello(line, message, raw);
    if (line.me && message.t === 'doing') return people.live.doing(line, text(message.game, 20));
    if (!room) return undefined;
    if (line.screen && message.t === 'bye') return room.closeScreen(line.screen);
    if (!person) return undefined;
    if (message.t === 'tell') return room.hear(person, message);
    if (message.t === 'react') return room.react(person, message.i);
    if (message.t === 'bye') return room.sayGoodbye(person);
    return undefined;
  }

  function allowed(line) {
    const now = Date.now();
    line.credit = Math.min(BURST, line.credit + (now - line.heard) * MESSAGES_A_SECOND / 1000);
    line.heard = now;
    line.credit -= 1;
    return line.credit > 0;
  }

  function read(line, raw) {
    if (!allowed(line)) return line.socket.close(4008, 'too many messages');
    const words = raw.toString();
    if (line.pass) return line.pass(words);
    let message;
    try {
      message = JSON.parse(words);
    } catch (error) {
      return undefined;
    }
    if (!message || typeof message.t !== 'string') return undefined;
    return handle(line, message, words);
  }

  function gone(line) {
    line.closed = true;
    if (line.me) people.live.leave(line);
    if (!line.room) return;
    if (line.screen) line.room.leaveScreen(line.screen, line);
    else line.room.leave(line.person, line);
  }

  wss.on('connection', (socket, request) => {
    const cookie = cookieOf(request);
    const line = {
      socket,
      cookie,
      account: cookie ? people.whoIs({ cookie }) : Promise.resolve(null),
      address: request.headers['cf-connecting-ip'],
      piped: !!request.headers[PIPED],
      heard: Date.now(),
      credit: BURST,
      post(message) {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
      },
      replaced(elsewhere) {
        socket.close(elsewhere ? 4001 : 4000, 'replaced');
      },
      close: code => socket.close(code)
    };
    socket.line = line;
    socket.on('message', raw => {
      try {
        read(line, raw);
      } catch (error) {
        dropped(socket, error);
      }
    });
    socket.on('close', () => gone(line));
    socket.on('error', () => {});
  });

  /* ---------- tidying up ---------- */

  const tidy = setInterval(() => {
    const now = Date.now();
    for (const socket of wss.clients) if (now - socket.line.heard > SILENT_MS) socket.terminate();
  }, 5000);
  tidy.unref();
  setInterval(() => opened.clear(), AN_HOUR_MS).unref();

  return {
    connections: () => wss.clients.size,
    /* Devices come back by themselves, to a server that is staying. */
    sendAway: () => wss.clients.forEach(socket => socket.close(AGAIN, 'moved'))
  };
}
