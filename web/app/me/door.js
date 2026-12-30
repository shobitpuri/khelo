import { ask } from '../account.js';
import { FACES } from '../faces.js';
import { esc } from '../../games/shared/util.js';
import { facesHtml, field, form, link, panel, passwordField } from './parts.js';

/* Outside the door: signing up, logging in, and a forgotten password. */

const anyFace = () => FACES[Math.floor(Math.random() * FACES.length)];
const PASSWORD_NOTE = 'At least 8 characters. Three words are easy to remember.';

let name = '';
let recovery = '';

const nameField = (extra = {}) => field({ label: 'Name', name: 'name', value: name, auto: 'username', most: 16, ...extra });

function keep(said) {
  name = said.name.trim();
}

export const newCode = () => recovery;
export const showCode = code => { recovery = code; };

export const welcome = {
  title: 'Your Khelo',
  html: () => panel('', `<ul class="megets"><li>Go on with a game another day</li><li>Your scores, achievements and friends</li><li>Your games on every device</li></ul>
    <p>Everything works without an account too.</p>
    <div class="mebuttons">${link('join', 'Make an account', 'm-go')}${link('in', 'Log in', 'm-go quiet')}</div>`)
};

export const join = {
  title: 'Make an account',
  html: () => panel('', form('join', nameField({ note: 'Others see it. It needn\u2019t be your real name.' }) + passwordField({ label: 'Password', note: PASSWORD_NOTE, fresh: true }) + facesHtml(anyFace()), 'Make my account')) + `<p class="measide">Have one already? ${link('in', 'Log in')}</p>`,
  forms: {
    async join(said) {
      keep(said);
      const answer = await ask('/join', said);
      showCode(answer.recovery);
      return '';
    }
  }
};

export const logIn = {
  title: 'Log in',
  html: () => panel('', form('in', nameField() + passwordField({ label: 'Password' }), 'Log in')) + `<p class="measide">${link('forgot', 'Forgot the password?')}</p><p class="measide">New here? ${link('join', 'Make an account')}</p>`,
  forms: {
    async in(said) {
      keep(said);
      await ask('/in', said);
      return '';
    }
  }
};

let asked = false;

export const forgot = {
  title: 'New password',
  html: () => panel('', form('reset', nameField() + field({ label: 'Code', name: 'code', auto: 'one-time-code', most: 40, note: 'Your recovery code, or the one the owner of Khelo gave you.' }) + passwordField({ label: 'New password', note: PASSWORD_NOTE, fresh: true }), 'Set the new password'))
    + panel('No code?', asked ? '<p role="status">Asked. The owner of Khelo can now make a code for you. Tell them it\u2019s you.</p>' : `<p>Ask the owner of Khelo. They can make a code for you.</p>${form('help', nameField(), 'Ask for help', 'quiet')}`),
  forms: {
    async reset(said) {
      keep(said);
      const answer = await ask('/reset', said);
      asked = false;
      showCode(answer.recovery);
      return '';
    },
    async help(said) {
      keep(said);
      await ask('/help', said);
      asked = true;
      return null;
    }
  }
};

/* Shown once: the server only keeps a print of it. */
export const code = {
  title: 'Your recovery code',
  html: () => panel('', `<p>With this code you can set a new password if you forget yours. Write it down now: it is shown only once.</p>
    <output class="mecode">${esc(recovery)}</output>
    <div class="mebuttons"><button class="m-go quiet" type="button" data-do="copy">Copy</button><button class="m-go" type="button" data-do="kept">I have it</button></div>`),
  actions: {
    async copy(button) {
      await navigator.clipboard.writeText(recovery).then(() => { button.textContent = 'Copied'; }, () => getSelection().selectAllChildren(document.querySelector('.mecode')));
      return undefined;
    },
    kept() {
      recovery = '';
      return '';
    }
  }
};
