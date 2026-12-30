import WebSocket from 'ws';

/* Passes one device's messages on to the server that runs its room. */

export const PIPED = 'x-khelo-piped';
const AGAIN = 1012;

export function pipe(socket, address, hello, cookie = '') {
  const there = new WebSocket(`ws://${address}/ws`, { headers: { [PIPED]: '1', ...(cookie && { cookie }) }, handshakeTimeout: 2000 });
  const early = [hello];
  const close = () => {
    if (socket.readyState === socket.OPEN) socket.close(AGAIN, 'moved');
    there.terminate();
  };
  there.on('open', () => {
    early.forEach(message => there.send(message));
    early.length = 0;
  });
  there.on('message', data => {
    if (socket.readyState === socket.OPEN) socket.send(data.toString());
  });
  there.on('close', code => {
    if (socket.readyState === socket.OPEN) socket.close(code >= 4000 ? code : AGAIN, 'moved');
  });
  there.on('error', close);
  socket.on('close', () => there.terminate());
  return raw => {
    if (there.readyState === there.OPEN) there.send(raw);
    else early.push(raw);
  };
}
