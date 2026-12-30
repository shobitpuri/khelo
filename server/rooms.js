import crypto from 'node:crypto';
import { createRoom } from './room.js';

/* Every room this server runs. With a store, rooms come from other servers and go on there. */

const MOST_ROOMS = 5000;
const EMPTY_ROOM_MS = 10 * 60 * 1000;
const TIDY_MS = 5000;
const RENEW_MS = 1000;
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

const randomCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]).join('');

export function createRooms({ engines, think, store = null, people = null, version = () => '' }) {
  const rooms = new Map();
  const oops = error => { if (store.working()) console.error('the store refused:', error.message); };
  const saving = new Map();
  const looking = new Map();
  let leaving = false;

  /* ---------- saving: one at a time per room, always the newest ---------- */

  async function save(room) {
    if (!store || leaving) return;
    const busy = saving.get(room.code);
    if (busy) {
      busy.again = true;
      return;
    }
    const job = { again: true };
    saving.set(room.code, job);
    while (job.again) {
      job.again = false;
      await keep(room, room.snapshot());
    }
    saving.delete(room.code);
  }

  async function keep(room, snapshot) {
    const kept = await store.keep(room.code, snapshot).catch(oops);
    if (!kept) return;
    if (kept.lost) drop(room);
    else if (!kept.saved) save(room);
  }

  /* Another server took this room over. */
  function drop(room) {
    if (rooms.get(room.code) !== room) return;
    rooms.delete(room.code);
    room.moveOut();
  }

  /* ---------- games that go on another day ---------- */

  async function isPlayed(code, id) {
    const { room, elsewhere } = await find(code);
    return !!elsewhere || !!(room && room.hasKeep(id));
  }

  /* A kept game for these accounts, or the code of the room that plays it already. */
  async function findKeep(accounts, id, here) {
    const kept = await people.findKeep(accounts, id);
    if (!kept) return null;
    const live = kept.code && kept.code !== here && await isPlayed(kept.code, id);
    return live ? { live: kept.code } : kept;
  }

  /* ---------- finding and opening ---------- */

  function open(code, saved = null) {
    const room = createRoom({ code, engines, think, version, saved, people, findKeep, onChange: () => save(room) });
    rooms.set(code, room);
    return room;
  }

  async function create() {
    if (leaving || rooms.size >= MOST_ROOMS) return null;
    for (;;) {
      const code = randomCode();
      if (rooms.has(code)) continue;
      if (!store) return open(code);
      const found = await store.claim(code).catch(oops);
      if (!found) return open(code);
      if (found.mine && !found.saved) return open(code);
      if (found.mine) await store.letGo(code).catch(oops);
    }
  }

  async function look(code) {
    const found = await store.claim(code).catch(oops);
    if (!found || (!found.mine && !found.owner)) return { again: true };
    if (!found.mine) return { elsewhere: found.owner };
    if (found.saved) return { room: open(code, found.saved) };
    await store.letGo(code).catch(oops);
    return {};
  }

  /* The room here, or the address of the server that runs it, or nothing. */
  async function find(code) {
    if (rooms.has(code)) return { room: rooms.get(code) };
    if (leaving) return { again: true };
    if (!store || !/^[A-Z]{4}$/.test(code)) return {};
    if (!looking.has(code)) looking.set(code, look(code).finally(() => looking.delete(code)));
    return looking.get(code);
  }

  /* ---------- tidying up ---------- */

  const tidying = setInterval(() => {
    for (const [code, room] of rooms) {
      if (room.connected() || Date.now() - room.lastActive < EMPTY_ROOM_MS) continue;
      room.close();
      rooms.delete(code);
      if (store) store.forget(code).catch(oops);
    }
  }, TIDY_MS);
  tidying.unref();

  const renewing = store && setInterval(() => {
    for (const room of rooms.values()) if (!saving.has(room.code)) keep(room, null);
  }, RENEW_MS);
  if (renewing) renewing.unref();

  return {
    rooms,
    create,
    find,
    isPlayed,
    get leaving() { return leaving; },

    /* The server stops: every room is saved and free for the next server. */
    async handOver() {
      leaving = true;
      clearInterval(renewing);
      await Promise.all([...rooms.values()].map(async room => {
        room.close();
        if (!store) return;
        await store.keep(room.code, room.snapshot()).catch(oops);
        await store.letGo(room.code).catch(oops);
      }));
    }
  };
}
