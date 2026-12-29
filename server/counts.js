import { clockIn, daysBefore, lastDays, mondayOf } from './calendar.js';
import { summary } from './summary.js';

/*
 * Counts how Khelo is played, for its owner. One hash per day, and sets of random device numbers per week.
 * No names and no addresses. Everything has a limit, because rooms share the same store.
 */

const DAY_S = 24 * 60 * 60;
const KEEP_DAY_S = 400 * DAY_S;
const KEEP_WEEK_S = 80 * DAY_S;
const FRESH_MS = 75 * 1000;
const TIDY_MS = 60 * 1000;
const MOST_KNOWN = 50000;
const MOST_IN_A_WEEK = 5000;
const MOST_IN_A_GAME = 1000;
const MOST_LIVE = 2000;
const MOST_PLACES = 600;
const FEED = 30;
const DAYS = 60;
const WEEKS = 7;
const FAIR_PARTS = 1000;

const keyOf = (...parts) => ['khelo', 'count', ...parts].join(':');

export function createCounts({ shelf, zone, games, now = Date.now }) {
  const add = (day, field, count = 1) => shelf.hincrby(keyOf('day', day), field, count);

  async function join(key, id, most) {
    if (await shelf.scard(key) >= most) return false;
    const fresh = await shelf.sadd(key, id);
    if (fresh) await shelf.expire(key, KEEP_WEEK_S);
    return !!fresh;
  }

  async function countPerson({ id, game }, day) {
    const week = mondayOf(day);
    const known = await shelf.sismember(keyOf('known'), id);
    if (!known) {
      if (await shelf.scard(keyOf('known')) >= MOST_KNOWN) return;
      await shelf.sadd(keyOf('known'), id);
      await join(keyOf('first', week), id, MOST_IN_A_WEEK);
      await add(day, 'new');
    }
    await Promise.all([
      join(keyOf('week', week), id, MOST_IN_A_WEEK),
      join(keyOf('played', game, week), id, MOST_IN_A_GAME),
      shelf.pfadd(keyOf('people', day), id),
      shelf.expire(keyOf('people', day), KEEP_WEEK_S)
    ]);
  }

  async function countPlace(day, place, seconds) {
    const field = `at:${place}`;
    const [known, fields] = await Promise.all([shelf.hexists(keyOf('day', day), field), shelf.hlen(keyOf('day', day))]);
    await add(day, known || fields < MOST_PLACES ? field : 'at:Unknown', seconds);
  }

  async function countTime({ game, how, device, seconds }, place, { day, hour }) {
    if (!seconds) return;
    await Promise.all([
      add(day, 's', seconds),
      add(day, `h:${hour}`, seconds),
      add(day, `g:${game}`, seconds),
      add(day, `how:${how}`, seconds),
      add(day, `on:${device}`, seconds),
      countPlace(day, place, seconds)
    ]);
  }

  /* One person against CPU players says how hard a level is. */
  function countRival({ game, level, people, cpus, won }, day) {
    if (people !== 1 || !cpus || won === null) return [];
    const rival = `${game}:${level}`;
    return [
      add(day, `vs:${rival}`),
      add(day, `won:${rival}`, won ? 1 : 0),
      add(day, `fair:${rival}`, Math.round(FAIR_PARTS / (people + cpus)))
    ];
  }

  async function tell(news) {
    await shelf.lpush(keyOf('feed'), JSON.stringify(news));
    await shelf.ltrim(keyOf('feed'), 0, FEED - 1);
  }

  /* In a room only the host's device counts games. */
  async function countGame(report, place, day) {
    const { game, started, ended, counts, since, people } = report;
    if (!counts) return;
    if (started) await Promise.all([add(day, `start:${game}`), tell({ at: now(), what: 'start', game, place, people })]);
    if (!ended) return;
    await Promise.all([
      add(day, `end:${game}`),
      add(day, `long:${game}`, since),
      ...countRival(report, day),
      tell({ at: now(), what: 'end', game, place, people, since })
    ]);
  }

  async function show(report, place) {
    const { id, game, how, device, people, cpus, level, since, room, seen, ended } = report;
    const key = keyOf('live');
    if (ended) {
      await shelf.hdel(key, id);
      return;
    }
    const [known, shown] = await Promise.all([shelf.hexists(key, id), shelf.hlen(key)]);
    if (known || shown < MOST_LIVE) await shelf.hset(key, id, JSON.stringify({ at: now(), game, how, device, people, cpus, level, since, room, seen, place }));
  }

  async function count(report, place) {
    const time = clockIn(zone, now());
    await countPerson(report, time.day);
    await Promise.all([
      report.visit ? add(time.day, 'visits') : null,
      countTime(report, place, time),
      countGame(report, place, time.day),
      show(report, place)
    ]);
    await shelf.expire(keyOf('day', time.day), KEEP_DAY_S);
  }

  /* ---------- what is going on now ---------- */

  async function playing() {
    const all = Object.entries(await shelf.hgetall(keyOf('live'))).map(([id, text]) => ({ id, ...JSON.parse(text) }));
    const gone = all.filter(({ at }) => now() - at > FRESH_MS).map(({ id }) => id);
    if (gone.length) await shelf.hdel(keyOf('live'), ...gone);
    return all.filter(({ id }) => !gone.includes(id));
  }

  /* Every device of a room is one game. */
  function tablesOf(devices) {
    const tables = new Map();
    for (const { id, room, place, ...device } of devices.sort((a, b) => b.at - a.at)) {
      const key = room || id;
      const table = tables.get(key) || { ...device, places: [] };
      if (!table.places.includes(place)) table.places.push(place);
      table.people = Math.max(table.people, device.people);
      table.since = Math.max(table.since, device.since);
      tables.set(key, table);
    }
    return [...tables.values()].sort((a, b) => b.people - a.people || b.since - a.since);
  }

  async function live() {
    const [devices, feed] = await Promise.all([playing(), shelf.lrange(keyOf('feed'), 0, FEED - 1)]);
    return { now: now(), tables: tablesOf(devices), feed: feed.map(text => JSON.parse(text)) };
  }

  setInterval(() => playing().catch(() => {}), TIDY_MS).unref();

  /* ---------- the numbers ---------- */

  async function comeback(week, today) {
    const later = Array.from({ length: WEEKS }, (_, k) => daysBefore(week, -7 * k)).filter(monday => monday <= today);
    const [people, ...back] = await Promise.all([
      shelf.scard(keyOf('first', week)),
      ...later.map(monday => shelf.sintercard(2, keyOf('first', week), keyOf('week', monday)))
    ]);
    return { week, people, back };
  }

  /* Of the people who played a game two weeks ago, how many came back the week after. */
  async function loyalty(game, week) {
    const played = keyOf('played', game, daysBefore(week, 14));
    const [people, back] = await Promise.all([shelf.scard(played), shelf.sintercard(2, played, keyOf('week', daysBefore(week, 7)))]);
    return { game, people, back };
  }

  async function isKept() {
    const said = await Promise.all(['appendonly', 'save'].map(name => shelf.config('GET', name))).catch(() => null);
    if (!said) return null;
    const [[, appends], [, saves]] = said;
    return appends === 'yes' || saves !== '';
  }

  async function numbers(range) {
    const time = clockIn(zone, now());
    const names = lastDays(time.day, DAYS);
    const week = mondayOf(time.day);
    const peopleIn = days => shelf.pfcount(...days.map(day => keyOf('people', day)));
    const [days, people, peopleBefore, cohorts, loyal, kept, devices] = await Promise.all([
      Promise.all(names.map(async day => ({ day, fields: await shelf.hgetall(keyOf('day', day)) }))),
      peopleIn(names.slice(-range)),
      peopleIn(names.slice(-2 * range, -range)),
      Promise.all(Array.from({ length: WEEKS - 1 }, (_, k) => comeback(daysBefore(week, 7 * (WEEKS - 2 - k)), time.day))),
      Promise.all(games.map(game => loyalty(game, week))),
      isKept(),
      playing()
    ]);
    const open = tablesOf(devices).map(({ game }) => game);
    return { ...summary({ days, range, time, people, peopleBefore, cohorts, loyal, open }), kept };
  }

  return { count, live, numbers };
}
