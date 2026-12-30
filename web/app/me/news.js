import { accountsOn, ask, followAccount, me } from '../account.js';
import { faceHtml } from './parts.js';
import { showAwards } from './toast.js';

/* The face on Home, and what waits behind it: kept games, friends who ask, and new achievements. */

const LEAST_MS = 10000;
const NOTHING = { keeps: 0, asking: 0 };
const DOOR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.4 3.6-7 8-7s7.4 2.6 8 7"/></svg>';

const button = document.getElementById('homeMe');
let last = 0;
let waiting = NOTHING;

function dressHome() {
  const person = me();
  const count = person ? waiting.keeps + waiting.asking : 0;
  button.hidden = !accountsOn();
  button.classList.toggle('worn', !!person);
  button.innerHTML = (person ? faceHtml(person.face) : DOOR_ICON) + (count ? `<b class="menews">${count}</b>` : '');
  button.setAttribute('aria-label', person ? `${person.name}, your account${count ? `, ${count} new` : ''}` : 'Log in or make an account');
  document.getElementById('homeKept').hidden = !waiting.keeps;
  document.getElementById('box').classList.toggle('keeps', !!waiting.keeps);
}

export async function askNews(always = false) {
  if (!me() || (!always && Date.now() - last < LEAST_MS)) return;
  last = Date.now();
  const news = await ask('/news').catch(() => null);
  if (!news || !me()) return;
  waiting = news;
  dressHome();
  showAwards(news.awards);
}

export function startNews() {
  dressHome();
  followAccount(() => {
    if (!me()) waiting = NOTHING;
    dressHome();
    askNews(true);
  });
}
