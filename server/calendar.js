/* Days and weeks where the owner lives. A day is written like 2026-12-29. */

const DAY_MS = 24 * 60 * 60 * 1000;

const utc = day => new Date(`${day}T00:00:00Z`);

export function clockIn(zone, now) {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const parts = Object.fromEntries(format.formatToParts(now).map(({ type, value }) => [type, value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

export const daysBefore = (day, count) => new Date(utc(day) - count * DAY_MS).toISOString().slice(0, 10);

export const mondayOf = day => daysBefore(day, (utc(day).getUTCDay() + 6) % 7);

/* The last days, oldest first, today included. */
export const lastDays = (day, count) => Array.from({ length: count }, (_, i) => daysBefore(day, count - 1 - i));
