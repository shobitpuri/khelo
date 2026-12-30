import { esc } from '../../games/shared/util.js';
import { ask } from '../account.js';
import { faceHtml, field, form, panel } from './parts.js';

/* Friends: both say yes. */

let told = '';

const button = (what, id, text, extra = '', label = '') => `<button type="button" class="mesmall ${extra}" data-do="${what}" data-id="${id}"${label ? ` aria-label="${label}"` : ''}>${text}</button>`;
const personHtml = ({ name, face }, small, buttons) => `<li>${faceHtml(face)}<span><b>${esc(name)}</b>${small ? `<small>${small}</small>` : ''}</span>${buttons}</li>`;
const listHtml = people => `<ul class="melist">${people.join('')}</ul>`;

function between({ name, games, mine, theirs }) {
  if (!games) return 'No games together yet';
  return `${games} ${games === 1 ? 'game' : 'games'} together. You ${mine}, ${esc(name)} ${theirs}`;
}

export const friends = {
  tab: 'Friends',
  title: 'Friends',
  load: () => ask('/friends'),
  html: ({ friends: list, asking, asked, recent }) => [
    asking.length ? panel('They ask you', listHtml(asking.map(person => personHtml(person, '', button('agree', person.id, 'Yes', 'main', `Yes, ${esc(person.name)} is a friend`) + button('end', person.id, 'No', '', `No to ${esc(person.name)}`))))) : '',
    panel('', list.length ? listHtml(list.map(person => personHtml(person, between(person), button('askEnd', person.id, '✕', '', `Take ${esc(person.name)} off my friends`)))) : '<p>With friends you share boards, and see how your games together went.</p>'),
    panel('Add a friend', form('add', field({ label: 'Their name on Khelo', name: 'name', most: 16 }), 'Ask', 'quiet') + (told ? `<p role="status"><b>${told}</b></p>` : '')),
    recent.length ? panel('You played with', listHtml(recent.map(person => personHtml(person, '', button('ask', person.id, 'Ask', '', `Ask ${esc(person.name)}`))))) : '',
    asked.length ? panel('You asked', listHtml(asked.map(person => personHtml(person, 'No answer yet', button('end', person.id, 'Take back'))))) : ''
  ].join(''),
  left: () => { told = ''; },
  forms: {
    async add({ name }) {
      const answer = await ask('/friends', { ask: name });
      told = answer.told.friends ? `${esc(answer.told.asked)} is your friend now.` : `Asked. ${esc(answer.told.asked)} can say yes on this page.`;
      return null;
    }
  },
  actions: {
    async agree({ dataset }) {
      await ask('/friends', { agree: Number(dataset.id) });
      return null;
    },
    async end({ dataset }) {
      await ask('/friends', { end: Number(dataset.id) });
      return null;
    },
    /* The second tap means it. */
    async askEnd(element) {
      if (element.dataset.sure) {
        await ask('/friends', { end: Number(element.dataset.id) });
        return null;
      }
      element.dataset.sure = 'yes';
      element.textContent = 'Remove?';
      return undefined;
    },
    async ask({ dataset }) {
      await ask('/friends', { askId: Number(dataset.id) });
      return null;
    }
  }
};
