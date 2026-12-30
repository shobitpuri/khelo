/* Who is logged in on this device. Without accounts on the server, nothing of this shows. */

const KEY = 'khelo-me';
const NO_LINE = 'No connection. Try again in a moment.';

function saved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

let now = saved();
const followers = new Set();

export const accountsOn = () => !!now.on;
export const me = () => now.me || null;
export const followAccount = follower => followers.add(follower);

function know(change) {
  const before = JSON.stringify(now);
  now = { ...now, ...change };
  if (JSON.stringify(now) === before) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch (e) {}
  followers.forEach(follower => follower());
}

/* What the server said no to. The text is for the player. */
export class Problem extends Error {}

export async function ask(path, said = null) {
  const how = said ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) } : {};
  const response = await fetch(`/me${path}`, { cache: 'no-store', ...how }).catch(() => { throw new Problem(NO_LINE); });
  const answer = await response.json().catch(() => ({}));
  if ('me' in answer) know({ me: answer.me });
  if (!response.ok) throw new Problem(answer.problem || NO_LINE);
  return answer;
}

/* Without an answer, this device goes on with what it knew. */
async function findOut() {
  const answer = await ask('').catch(() => null);
  if (answer) know({ on: answer.on });
}

let finding = null;

export function checkAccount() {
  finding = finding || findOut();
  return finding;
}

addEventListener('storage', event => {
  if (event.key !== KEY) return;
  now = saved();
  followers.forEach(follower => follower());
});
