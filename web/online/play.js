import { engineOf, isLoaded, loadGame } from '../app/loader.js';
import { GAMES } from '../app/registry.js';
import { hideLoading, showLoading } from '../app/splash.js';
import { sleep } from '../games/shared/util.js';
import { deviceTable, dressDevice, hideDevice } from './device.js';
import { tableThere } from './table-there.js';

/* The game of the room on this device: the whole game, or a remote when there is a big screen. */

let remote = null;
let following = '';
let fetching = '';

async function fetchFirst(id, again) {
  if (fetching === id) return;
  fetching = id;
  showLoading(GAMES[id].title);
  await loadGame(id).catch(() => {});
  fetching = '';
  hideLoading();
  if (isLoaded(id)) again();
}

function openRemote(id, room) {
  const table = tableThere({ engine: engineOf(id), kind: 'remote', link: room.link, ctx: { announce: room.announce } });
  table.attach({ show: room.show, play: step => sleep(step.ms || 0) });
  return { id, table };
}

export function followGame(s, message, room) {
  const { id } = s.game;
  if (!isLoaded(id)) {
    fetchFirst(id, room.again);
    return;
  }
  const kind = s.table || engineOf(id).wholeBoard ? 'device' : 'remote';
  const fresh = message.fresh || following !== kind + id;
  following = kind + id;
  if (kind === 'device') {
    remote = null;
    deviceTable(id, s, room).follow(s.game, { ...message, fresh });
    return;
  }
  hideDevice();
  if (!remote || remote.id !== id) remote = openRemote(id, room);
  remote.table.follow(s.game, { ...message, fresh });
}

export function dressGame(s, lost) {
  dressDevice(s, lost);
}

export function stopGame() {
  remote = null;
  following = '';
  hideDevice();
}

export const isRemote = () => !!remote;

function burning({ until, total }) {
  const left = Math.max(0, (until - remote.table.clock()) / 1000);
  return { left: left.toFixed(1), total };
}

/* What the remote shows: the game as far as this device has seen it. */
export function remoteView() {
  const G = remote && remote.table.game;
  if (!G) return null;
  const seat = remote.table.seat();
  const view = engineOf(remote.id).remote(G, seat, remote.table.busy());
  if (view.board && view.board.timer) view.board.timer = burning(view.board.timer);
  return view;
}

export const remoteAct = action => remote && remote.table.act(action);

export function refused(n, s) {
  if (remote) remote.table.refused(n);
  else if (s && s.game && following) deviceTable(s.game.id, s).refused(n);
}
