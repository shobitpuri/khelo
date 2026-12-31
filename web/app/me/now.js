import { esc } from '../../games/shared/util.js';
import { app } from '../../online/core.js';
import { ask, me } from '../account.js';
import { askNews } from './news.js';
import { agoText, faceHtml, link, panel, segHtml } from './parts.js';
import { doingText, told } from './told.js';

/* Who is here now, and what I missed. */

const SHOWN = [['everyone', 'Everyone'], ['friends', 'My friends'], ['nobody', 'Nobody']];
let notices = [];

const row = (picture, title, text, buttons = '') => `<li>${picture}<span><b>${title}</b><small>${text}</small></span>${buttons}</li>`;
const button = (what, id, text, label, extra = '') => `<button type="button" class="mesmall ${extra}" data-do="${what}" data-id="${id}" aria-label="${label}">${text}</button>`;
const online = face => `<span class="meonline">${faceHtml(face)}</span>`;

const friendHtml = ({ id, name, face, doing }) => row(online(face), esc(name), doingText(doing), button('play', id, 'Invite', `Play with ${esc(name)}`, 'main'));
const otherHtml = ({ id, name, face, asked }) => row(online(face), esc(name), 'On Khelo', asked ? '<small>Asked</small>' : button('askId', id, 'Add friend', `Ask ${esc(name)} to be a friend`));

function noticeHtml(notice, k) {
  const { picture, title, text, buttons } = told(notice);
  const acts = buttons.map(({ label, main }, b) => `<button type="button" class="mesmall ${main ? 'main' : ''}" data-do="act" data-k="${k}" data-b="${b}">${label}</button>`).filter((_, b) => buttons[b].main || notice.kind === 'ask');
  return `<li class="${notice.read ? '' : 'fresh'}">${picture}<span><b>${title}</b><small>${text}, ${agoText(notice.at)}</small></span>${acts.join('')}</li>`;
}

function onlineHtml({ friends, others }) {
  if (!friends.length && !others.length) return panel('Online now', `<p>Nobody else is here right now. ${link('friends', 'Add friends')}</p>`);
  const list = people => `<ul class="melist">${people.join('')}</ul>`;
  return panel(`Online now <small>${friends.length + others.length}</small>`, (friends.length ? `<h3>Friends</h3>${list(friends.map(friendHtml))}` : '') + (others.length ? `<h3>${friends.length ? 'Everyone else' : 'Everyone'}</h3>${list(others.map(otherHtml))}` : ''));
}

export const now = {
  tab: 'Now',
  title: 'What\u2019s new',
  async load() {
    const answer = await ask('/notices');
    ({ notices } = answer);
    if (notices.some(({ read }) => !read)) ask('/notices', { read: true }).then(() => askNews(true)).catch(() => {});
    return answer;
  },
  html: answer => onlineHtml(answer)
    + panel('Notifications', notices.length ? `<ul class="melist menotices">${notices.map(noticeHtml).join('')}</ul>` : '<p class="mequiet">Nothing yet. Invitations and friends show up here.</p>')
    + panel('Who sees that I\u2019m online?', `${segHtml('shown', SHOWN, me().shown || 'everyone')}<a class="m-go quiet" href="#settings">Notification settings</a>`),
  forms: {},
  actions: {
    /* A room of my own, and the invitation goes out by itself. */
    async play({ dataset }) {
      app.wantedFriend = Number(dataset.id);
      location.hash = '#table';
    },
    async askId({ dataset }) {
      await ask('/friends', { askId: Number(dataset.id) });
      return null;
    },
    async act({ dataset }) {
      await told(notices[dataset.k]).buttons[dataset.b].run();
      return null;
    },
    async shown({ dataset }) {
      await ask('/change', { shown: dataset.value });
      return null;
    }
  }
};
