import { esc } from '../../games/shared/util.js';
import { joinUrl } from '../../online/core.js';
import { ask } from '../account.js';
import { GAMES } from '../registry.js';
import { faceHtml, labelHtml } from './parts.js';

/* What a notice says and what can be done about it: on the card, and in the list. */

const OPEN_MS = 60 * 60 * 1000;
const titleOf = game => (GAMES[game] ? GAMES[game].title : '');
const nameOf = ({ name }) => (name ? esc(name) : 'Somebody');
const join = room => () => { location.href = joinUrl(room); };

const KINDS = {
  ask: notice => ({ title: nameOf(notice), text: 'wants to be friends', to: 'friends', buttons: [{ label: 'No', run: () => ask('/friends', { end: notice.by }) }, { label: 'Yes', main: true, run: () => ask('/friends', { agree: notice.by }) }] }),
  yes: notice => ({ title: nameOf(notice), text: 'is your friend now', to: 'friends' }),
  invite: notice => ({ title: nameOf(notice), text: notice.game ? `invites you to ${titleOf(notice.game)}` : 'invites you to play', urgent: true, buttons: [{ label: 'Not now', run() {} }, { label: 'Join', main: true, run: join(notice.room) }] }),
  goon: notice => ({ title: titleOf(notice.game), text: notice.name ? `${nameOf(notice)} goes on with your game` : 'Your game goes on', urgent: true, buttons: [{ label: 'Not now', run() {} }, { label: 'Join', main: true, run: join(notice.room) }] })
};

/* A room doesn't stay open for ever. */
const isOver = ({ room, at }) => !!room && Date.now() - new Date(at).getTime() > OPEN_MS;

export function told(notice) {
  const { buttons = [], ...says } = (KINDS[notice.kind] || (() => ({ title: 'Khelo', text: '' })))(notice);
  return { ...says, picture: notice.kind === 'goon' && GAMES[notice.game] ? labelHtml(notice.game) : faceHtml(notice.face), buttons: isOver(notice) ? [] : buttons };
}

export const doingText = game => (titleOf(game) ? `Playing ${titleOf(game)}` : 'On Khelo');
