/*
 * Weeks of made-up play, told through the same reports that devices send. For tests and for looking at the back room:
 * node tests/server/pretend_play.mjs [port] opens one with the password "only for looking".
 */
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBackRoom } from '../../server/backroom.js';
import { createCounts } from '../../server/counts.js';
import { createShelf } from '../../server/shelf.js';
import { loadSite, serveSite } from '../../server/site.js';
import { GAMES } from '../../web/app/registry.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const BEAT_S = 30;
const PLACES = ['Pune', 'Delhi', 'Mumbai', 'Bengaluru', 'Jaipur', 'Toronto', 'Dubai', 'Kochi', 'São Paulo'];
const FAVOURITES = ['mahjong', 'ludo', 'tambola', 'wordtiles', 'teendopaanch', 'snakes', 'poker', 'tippy', 'connect4', 'business', 'chess', 'clash', 'rmcs'];
const FINISHES = { business: 0.2, wordtiles: 0.45, poker: 0.6 };
const WINS = { chess: 0.08, wordtiles: 0.44, connect4: 0.92, poker: 0.3 };
const ALONE = ['mahjong', 'tippy'];
const SEEN = { mahjong: [46], ludo: [5, 16], tambola: [34], wordtiles: [86, 71], teendopaanch: [4, 6], snakes: [87], poker: [3, 10], tippy: [2], connect4: [12], business: [14], chess: [31], clash: [2], rmcs: [5] };

export function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
}

export const deviceId = n => n.toString(16).padStart(24, '0');

/* One game on one device, from its start to its end, or until they give up. */
export async function playGame({ counts, clock, chance, person, game, minutes, open = false, how = 'one', room = '' }) {
  const alone = ALONE.includes(game);
  const report = {
    id: deviceId(person), game, how, device: ['phone', 'phone', 'phone', 'laptop', 'tablet', 'tv'][person % 6], seconds: 0, since: 0,
    level: WINS[game] ? 2 : 0, people: how === 'one' ? 1 : 3, cpus: alone || how !== 'one' ? 0 : 1, room, seen: SEEN[game], visit: true, counts: true, started: true, ended: false, won: null
  };
  const place = PLACES[Math.floor((person % 17) ** 2 / 33)];
  await counts.count(report, place);
  for (let beat = 1; beat <= minutes * 2; beat++) {
    clock.now += BEAT_S * 1000;
    await counts.count({ ...report, started: false, visit: false, seconds: BEAT_S, since: beat * BEAT_S }, place);
  }
  if (open || chance() > (FINISHES[game] ?? 0.85)) return;
  await counts.count({ ...report, started: false, visit: false, ended: true, since: minutes * 60, won: chance() < (WINS[game] ?? 0.5) }, place);
}

export async function pretendWeeks({ counts, clock, days = 45, until = Date.now(), seed = 11 }) {
  const chance = seeded(seed);
  const start = until - days * DAY_MS;
  let people = 3;
  for (let day = 0; day < days; day++) {
    people += chance() < 0.75 ? 2 : 1;
    const games = 5 + Math.round(day / 5 + chance() * 6);
    for (let n = 0; n < games; n++) {
      clock.now = Math.min(until, start + day * DAY_MS + Math.min(23, 6 + 15 * Math.sqrt(chance())) * HOUR_MS);
      if (clock.now >= until - HOUR_MS) continue;
      const person = Math.floor(people * (1 - chance() ** 2));
      const game = FAVOURITES[Math.floor(FAVOURITES.length * chance() ** 1.7)];
      const how = ['one', 'one', 'own', 'big'][Math.floor(chance() * 4)];
      await playGame({ counts, clock, chance, person, game, minutes: 4 + Math.round(chance() * 22), how: ALONE.includes(game) ? 'one' : how, room: how === 'one' ? '' : 'BCDF' });
    }
  }
  clock.now = until;
}

async function openToLook(port) {
  const site = loadSite(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../web'));
  const games = Object.keys(GAMES);
  const clock = { now: Date.now() };
  const counts = createCounts({ shelf: createShelf(), zone: 'Asia/Kolkata', games, now: () => clock.now });
  await pretendWeeks({ counts, clock });
  const chance = seeded(3);
  const until = clock.now;
  for (const [person, game, minutes, how, room] of [[2, 'tambola', 72, 'big', 'BCDG'], [9, 'ludo', 24, 'own', 'BCDH'], [14, 'mahjong', 9, 'one', ''], [7, 'wordtiles', 17, 'one', ''], [5, 'teendopaanch', 41, 'own', 'BCDJ']]) {
    clock.now = until - minutes * 60000;
    await playGame({ counts, clock, chance, person, game, minutes, open: true, how, room });
  }
  const backRoom = createBackRoom({ counts, games, password: 'only for looking' });
  http.createServer((req, res) => backRoom.takes(req, res) || serveSite(req, res, site, { leaving: false })).listen(port);
  console.log(`http://127.0.0.1:${port}/back-room`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) openToLook(Number(process.argv[2]) || 8096);
