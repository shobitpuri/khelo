import { accountsOn, ask, followAccount, me } from '../account.js';
import { followLive } from '../live.js';
import { noticeSettings, showNotice } from '../notices.js';
import { esc } from '../../games/shared/util.js';
import { faceHtml } from './parts.js';
import { showAwards } from './toast.js';
import { told } from './told.js';

/* The face on Home, what waits behind it, and the cards that tell at once. */

const LEAST_MS = 10000;
const NOTHING = { keeps: 0, unread: 0 };
const DOOR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.4 3.6-7 8-7s7.4 2.6 8 7"/></svg>';

const button = document.getElementById('homeMe');
let last = 0;
let waiting = NOTHING;

function dressHome() {
  const person = me();
  const count = person ? waiting.keeps + waiting.unread : 0;
  button.hidden = !accountsOn();
  button.classList.toggle('worn', !!person);
  button.innerHTML = (person ? faceHtml(person.face) : DOOR_ICON) + (count ? `<b class="menews">${count}</b>` : '');
  button.href = person && waiting.unread ? '#me/now' : '#me';
  document.title = document.title.replace(/^\(\d+\) /, '');
  if (count && document.visibilityState === 'hidden') document.title = `(${count}) ${document.title}`;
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

const goTo = page => () => { location.hash = `#me/${page}`; };

function hear({ t, notice, person }) {
  if (t === 'notice') {
    const { to = 'now', ...says } = told(notice);
    showNotice({ ...says, id: notice.id, open: goTo(to) });
    askNews(true);
  }
  if (t === 'came' && noticeSettings().friends) showNotice({ picture: faceHtml(person.face), title: esc(person.name), text: 'is online', open: goTo('now') });
}

export function startNews() {
  dressHome();
  followLive(hear);
  document.addEventListener('visibilitychange', dressHome);
  followAccount(() => {
    if (!me()) waiting = NOTHING;
    dressHome();
    askNews(true);
  });
}
