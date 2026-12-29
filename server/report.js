/* What a device says about its play. Anyone can send anything, so only known words and small numbers get in. */

export const HOWS = ['one', 'own', 'big'];
export const DEVICES = ['phone', 'tablet', 'laptop', 'tv'];

const ID = /^[a-f0-9]{24}$/;
const ROOM = /^[A-Z]{4}$/;
const LONGEST_BEAT_S = 40;
const LONGEST_GAME_S = 12 * 60 * 60;
const MOST_SEEN = 9999;

const whole = (value, least, most) => (Number.isInteger(value) && value >= least && value <= most ? value : null);

function readSeen(seen) {
  if (!Array.isArray(seen) || seen.length > 2) return [];
  return seen.every(value => whole(value, 0, MOST_SEEN) !== null) ? seen : [];
}

export function readReport(text, games) {
  let said;
  try {
    said = JSON.parse(text);
  } catch (error) {
    return null;
  }
  if (!said || typeof said !== 'object') return null;
  const report = {
    id: ID.test(said.id) ? said.id : null,
    game: games.includes(said.game) ? said.game : null,
    how: HOWS.includes(said.how) ? said.how : null,
    device: DEVICES.includes(said.device) ? said.device : null,
    seconds: whole(said.seconds, 0, LONGEST_BEAT_S),
    since: whole(said.since, 0, LONGEST_GAME_S),
    level: whole(said.level, 0, 3),
    people: whole(said.people, 1, 12),
    cpus: whole(said.cpus, 0, 11)
  };
  if (Object.values(report).includes(null)) return null;
  return {
    ...report,
    room: ROOM.test(said.room) ? said.room : '',
    seen: readSeen(said.seen),
    visit: said.visit === true,
    counts: said.counts === true,
    started: said.started === true,
    ended: said.ended === true,
    won: typeof said.won === 'boolean' ? said.won : null
  };
}

const NOT_A_PLACE = /[^\p{L}\p{M} .'-]/gu;
const LONGEST_PLACE = 40;
const countries = new Intl.DisplayNames(['en'], { type: 'region' });

function countryOf(code) {
  return /^[A-Z]{2}$/.test(code || '') && !['XX', 'T1'].includes(code) ? countries.of(code) : '';
}

/* Cloudflare says the city, or only the country. Never an address. */
export function placeOf(headers) {
  const city = Buffer.from(String(headers['cf-ipcity'] || ''), 'latin1').toString('utf8');
  const place = city.replace(NOT_A_PLACE, '').trim().slice(0, LONGEST_PLACE);
  return place || countryOf(headers['cf-ipcountry']) || 'Unknown';
}
