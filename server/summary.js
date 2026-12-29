import { daysBefore } from './calendar.js';
import { DEVICES, HOWS } from './report.js';

/* Turns what was counted into what the owner's page shows. */

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const USUAL_WEEKS = 4;
const CHART_DAYS = 30;
const MOST_PLACES = 8;
const ENOUGH_GAMES = 10;
const ENOUGH_PEOPLE = 8;
const RARELY = 0.4;
const FAIR_PARTS = 1000;
const TOO_HARD = 0.5;
const TOO_EASY = 0.6;
const MUCH_BETTER = 1.3;

const share = (part, all) => (all ? part / all : null);
const highestFirst = (a, b) => b[1] - a[1];

/* Adds up one kind of field, like g:ludo and g:chess, over some days. */
function addUp(days, kind) {
  const totals = new Map();
  for (const { fields } of days) {
    for (const [field, value] of Object.entries(fields)) {
      if (field !== kind && !field.startsWith(`${kind}:`)) continue;
      const name = field.slice(kind.length + 1);
      totals.set(name, (totals.get(name) || 0) + Number(value));
    }
  }
  return totals;
}

const total = (days, field) => days.reduce((sum, { fields }) => sum + Number(fields[field] || 0), 0);

const hoursOf = days => HOURS.map(hour => total(days, `h:${hour}`));

/* The same weekday, in the last weeks that were counted. */
function usualDays(days, today) {
  const names = Array.from({ length: USUAL_WEEKS }, (_, k) => daysBefore(today, 7 * (k + 1)));
  const first = days.find(({ fields }) => fields.s);
  return days.filter(({ day }) => names.includes(day) && first && day >= first.day);
}

/* Today isn't over: compare it with the same part of a usual day. */
function soFar(usual, { hour, minute }) {
  return usual.slice(0, hour).reduce((sum, seconds) => sum + seconds, 0) + usual[hour] * minute / 60;
}

function timePlayed({ now, before, usual, range, time }) {
  const seconds = total(now, 's');
  if (range > 1) return { seconds, before: before.some(({ fields }) => fields.s) ? total(before, 's') : null };
  return { seconds, before: usual ? soFar(usual, time) : null };
}

const visitOf = days => share(total(days, 's'), total(days, 'visits'));

/* ---------- games ---------- */

/* A game that is still going on isn't left unfinished. */
function gamesOf(days, open) {
  const [seconds, starts, ends, long] = ['g', 'start', 'end', 'long'].map(kind => addUp(days, kind));
  const names = new Set([...seconds.keys(), ...starts.keys()]);
  return [...names].map(id => {
    const over = Math.max(0, (starts.get(id) || 0) - open.filter(game => game === id).length);
    return {
      id,
      seconds: seconds.get(id) || 0,
      starts: over,
      ends: Math.min(ends.get(id) || 0, over),
      takes: share(long.get(id) || 0, ends.get(id) || 0)
    };
  }).sort((a, b) => b.seconds - a.seconds);
}

function verdictOf(won, fair) {
  if (won < fair * TOO_HARD) return 'hard';
  return won > fair + (1 - fair) * TOO_EASY ? 'easy' : 'fair';
}

function rivalsOf(days) {
  const [games, won, fair] = ['vs', 'won', 'fair'].map(kind => addUp(days, kind));
  return [...games].sort(highestFirst).map(([name, count]) => {
    const [id, level] = name.split(':');
    const rate = (won.get(name) || 0) / count;
    const even = (fair.get(name) || 0) / count / FAIR_PARTS;
    return { id, level: Number(level), games: count, won: rate, fair: even, verdict: count >= ENOUGH_GAMES ? verdictOf(rate, even) : 'few' };
  });
}

/* ---------- coming back ---------- */

const returned = cohort => (cohort && cohort.people && cohort.back.length > 1 ? cohort.back[1] / cohort.people : null);

/* The newest week whose next week is over. */
function comingBack(cohorts) {
  const [before, last] = cohorts.slice(-4, -2);
  return { share: returned(last), before: returned(before) };
}

/* ---------- worth a look ---------- */

function notesOf({ games, rivals, loyal }) {
  const unfair = rivals.filter(({ verdict }) => ['hard', 'easy'].includes(verdict)).map(rival => ({ kind: rival.verdict, ...rival }));
  const unfinished = games.filter(({ starts, ends }) => starts >= ENOUGH_GAMES && ends / starts < RARELY).map(game => ({ kind: 'unfinished', ...game }));
  const known = loyal.filter(({ people }) => people >= ENOUGH_PEOPLE);
  const everyone = share(known.reduce((sum, { back }) => sum + back, 0), known.reduce((sum, { people }) => sum + people, 0));
  const [best] = known.map(({ game, people, back }) => ({ kind: 'loyal', id: game, share: back / people, usual: everyone })).sort((a, b) => b.share - a.share);
  return [...unfair, ...unfinished, ...(best && best.share > everyone * MUCH_BETTER ? [best] : [])];
}

const parts = (days, kind, names) => {
  const totals = addUp(days, kind);
  return names.map(name => [name, totals.get(name) || 0]);
};

export function summary({ days, range, time, people, peopleBefore, cohorts, loyal, open }) {
  const now = days.slice(-range);
  const before = days.slice(-2 * range, -range);
  const usuals = usualDays(days, time.day);
  const usual = usuals.length ? hoursOf(usuals).map(seconds => seconds / usuals.length) : null;
  const games = gamesOf(now, open);
  const rivals = rivalsOf(now);
  const counted = before.some(({ fields }) => fields.s);
  return {
    range,
    time,
    first: (days.find(({ fields }) => fields.s) || {}).day || null,
    played: timePlayed({ now, before, usual, range, time }),
    visit: { seconds: visitOf(now), before: visitOf(before) },
    people: { count: people, fresh: total(now, 'new'), before: counted ? peopleBefore : null },
    back: comingBack(cohorts),
    hours: hoursOf(now).map(seconds => seconds / range),
    usual: range === 1 ? usual : null,
    days: days.slice(-CHART_DAYS).map(({ day, fields }) => ({ day, seconds: Number(fields.s || 0) })),
    games,
    hows: parts(now, 'how', HOWS),
    devices: parts(now, 'on', DEVICES),
    places: [...addUp(now, 'at')].sort(highestFirst).slice(0, MOST_PLACES),
    cohorts: cohorts.filter(cohort => cohort.people),
    rivals,
    notes: notesOf({ games, rivals, loyal })
  };
}
