/*
 * A bad network in front of the server: delay, uneven delay, and lines that die without a word.
 *
 * node tools/bad_net.mjs <port> <to port> <one way ms>      then GET /cut on port + 1000 kills every open line quietly,
 * /delay?ms=90 changes the delay, /to?port=8081 sends new lines to another server
 */
import http from 'node:http';
import net from 'node:net';

export function createBadNet({ port, to, delay = 45, uneven = 0.4 }) {
  const lines = new Set();
  let oneWay = delay;
  let target = to;

  function carry(line, from, into) {
    let last = 0;
    from.on('data', data => {
      if (line.dead) return;
      const now = performance.now();
      last = Math.max(last, now + oneWay * (1 + Math.random() * uneven));
      setTimeout(() => { if (!line.dead && !into.destroyed) into.write(data); }, last - now);
    });
    from.on('close', () => {
      lines.delete(line);
      if (!line.dead) setTimeout(() => into.destroy(), oneWay);
    });
    from.on('error', () => {});
  }

  const front = net.createServer(client => {
    const server = net.connect(target, '127.0.0.1');
    const line = { dead: false };
    lines.add(line);
    client.setNoDelay(true);
    server.setNoDelay(true);
    carry(line, client, server);
    carry(line, server, client);
  }).listen(port);

  return {
    cut() {
      const count = lines.size;
      for (const line of lines) line.dead = true;
      lines.clear();
      return count;
    },
    setDelay(ms) { oneWay = ms; },
    sendTo(next) { target = next; },
    close() { front.close(); }
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  const [port, to, delay] = process.argv.slice(2).map(Number);
  const badNet = createBadNet({ port, to, delay });
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://here');
    if (url.pathname === '/cut') badNet.cut();
    if (url.pathname === '/delay') badNet.setDelay(Number(url.searchParams.get('ms')));
    if (url.pathname === '/to') badNet.sendTo(Number(url.searchParams.get('port')));
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' });
    res.end('ok');
  }).listen(port + 1000);
}
