import { esc } from '../../games/shared/util.js';
import { ask, me } from '../account.js';
import { leaveNothing } from '../sync.js';
import { showCode } from './door.js';
import { faceHtml, facesHtml, field, folded, form, panel, passwordField, segHtml, whenText } from './parts.js';

/* My account: name, picture, who sees me, password, devices, and leaving. */

const SEES = [['everyone', 'Everyone'], ['friends', 'My friends'], ['me', 'Nobody']];
let saved = false;

const deviceHtml = ({ id, device, seen, here }) => `<li><span><b>${esc(device)}</b><small>${here ? 'This device' : `Used ${whenText(seen)}`}</small></span>${here ? '' : `<button type="button" class="mesmall" data-do="outDevice" data-id="${id}" aria-label="Log out ${esc(device)}">Log out</button>`}</li>`;

function devicesHtml(devices) {
  const others = devices.length > 1 ? '<button type="button" class="m-go quiet" data-do="outOthers">Log out everywhere else</button>' : '';
  return panel('Devices', `<ul class="melist">${devices.map(deviceHtml).join('')}</ul>${others}`);
}

export const account = {
  tab: 'Account',
  title: 'Account',
  load: () => ask('/devices'),
  html: ({ devices }) => panel('', form('change', `<div class="mewho">${faceHtml(me().face)}${field({ label: 'Name', name: 'name', value: me().name, most: 16, auto: 'username' })}</div>${facesHtml(me().face)}`, saved ? 'Saved' : 'Save', 'quiet'))
    + panel('Who sees my scores?', segHtml('sees', SEES, me().sees))
    + devicesHtml(devices)
    + folded('Change my password', form('password', passwordField({ label: 'Password now', name: 'old' }) + passwordField({ label: 'New password', note: 'Your other devices are logged out.', fresh: true }), 'Change it', 'quiet'))
    + folded('New recovery code', form('recovery', '<p>Your old code stops working.</p>' + passwordField({ label: 'Password', name: 'check' }), 'Make a new code', 'quiet'))
    + folded('My data', '<p>Everything Khelo keeps about you, in one file.</p><a class="m-go quiet" href="/me/copy" download="khelo.json">Get a copy</a>')
    + folded('Delete my account', form('delete', '<p>Your name, scores, friends and kept games go for good. Games you kept with others stay with them. This can\u2019t be undone.</p>' + passwordField({ label: 'Password', name: 'last' }), 'Delete for good', 'danger'))
    + '<button type="button" class="m-go meout" data-do="out">Log out</button>',
  left: () => { saved = false; },
  forms: {
    async change(said) {
      await ask('/change', said);
      saved = true;
      return null;
    },
    async password(said) {
      await ask('/password', said);
      return null;
    },
    async recovery({ check }) {
      const answer = await ask('/recovery', { password: check });
      showCode(answer.recovery);
      return '';
    },
    async delete({ last }) {
      await ask('/delete', { password: last });
      return '';
    }
  },
  actions: {
    async sees({ dataset }) {
      await ask('/change', { sees: dataset.value });
      return null;
    },
    async outDevice({ dataset }) {
      await ask('/devices', { id: Number(dataset.id) });
      return null;
    },
    async outOthers() {
      await ask('/devices', { others: true });
      return null;
    },
    async out() {
      const forget = await leaveNothing();
      await ask('/out', {});
      forget();
      return '';
    }
  }
};
