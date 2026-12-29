/*
 * Just enough of Valkey to test with: GET, SET with NX, PX and EX, DEL, the two scripts in server/store.js,
 * and what server/counts.js counts with.
 * node tools/pretend_store.mjs [port]
 */
import net from 'node:net';
import { pathToFileURL } from 'node:url';
import { createShelf } from '../server/shelf.js';

const CRLF = '\r\n';
const bulk = value => (value === null ? '$-1' + CRLF : `$${Buffer.byteLength(value)}${CRLF}${value}${CRLF}`);
const number = value => `:${value}${CRLF}`;

function encoded(value) {
  if (Array.isArray(value)) return `*${value.length}${CRLF}${value.map(encoded).join('')}`;
  if (value && typeof value === 'object') return encoded(Object.entries(value).flat());
  return typeof value === 'number' ? number(value) : bulk(value === undefined ? 'OK' : value);
}

/* One command is a list of strings, each with its length in front. */
function readCommand(buffer) {
  let at = 0;
  const line = () => {
    const end = buffer.indexOf(CRLF, at);
    if (end < 0) return null;
    const text = buffer.toString('utf8', at, end);
    at = end + 2;
    return text;
  };
  const head = line();
  if (head === null) return null;
  const parts = [];
  for (let left = Number(head.slice(1)); left > 0; left--) {
    const size = line();
    if (size === null || buffer.length < at + Number(size.slice(1)) + 2) return null;
    parts.push(buffer.toString('utf8', at, at + Number(size.slice(1))));
    at += Number(size.slice(1)) + 2;
  }
  return { parts, rest: buffer.subarray(at) };
}

export function pretendStore(port) {
  const values = new Map();
  const shelf = createShelf();
  const get = key => {
    const entry = values.get(key);
    if (entry && entry.until < Date.now()) values.delete(key);
    return values.has(key) ? values.get(key).value : null;
  };
  const put = (key, value, ms = Infinity) => values.set(key, { value, until: Date.now() + ms });
  const remove = key => (get(key) === null ? 0 : (values.delete(key), 1));

  const scripts = {
    keep([owner, room], [me, lease, text, seconds]) {
      if (get(owner) !== null && get(owner) !== me) return 0;
      put(owner, me, Number(lease));
      if (text) put(room, text, Number(seconds) * 1000);
      return get(room) === null ? 2 : 1;
    },
    'let go'([owner, room], [me, what]) {
      if (get(owner) !== me) return 0;
      if (what === 'forget') remove(room);
      return remove(owner);
    }
  };

  const commands = {
    INFO: () => bulk('redis_version:7.2.0\r\nloading:0\r\n'),
    GET: ([key]) => bulk(get(key)),
    DEL: ([key]) => number(remove(key)),
    EVALSHA: () => '-NOSCRIPT No matching script' + CRLF,
    SET([key, value, ...options]) {
      if (options.includes('NX') && get(key) !== null) return bulk(null);
      const px = options.indexOf('PX');
      put(key, value, px < 0 ? Infinity : Number(options[px + 1]));
      return '+OK' + CRLF;
    },
    EVAL([script, count, ...rest]) {
      const name = script.split('\n')[0].slice(3);
      return number(scripts[name](rest.slice(0, +count), rest.slice(+count)));
    }
  };

  const server = net.createServer(socket => {
    let buffer = Buffer.alloc(0);
    socket.on('error', () => {});
    socket.on('data', data => {
      buffer = Buffer.concat([buffer, data]);
      for (let found = readCommand(buffer); found; found = readCommand(buffer)) {
        buffer = found.rest;
        const [name, ...args] = found.parts;
        const command = commands[name.toUpperCase()];
        const counting = shelf[name.toLowerCase()];
        if (command) socket.write(command(args));
        else if (counting) counting(...args).then(value => socket.write(encoded(value)));
        else socket.write('+OK' + CRLF);
      }
    });
  }).listen(port);
  return { values, close: () => server.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) pretendStore(Number(process.argv[2]) || 6379);
