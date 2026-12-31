import { bySteps } from './arrows.js';
import { isCounting, setCounting } from './count.js';
import { labelArt } from './labels.js';
import { FONTS, THEMES, changeLook, fontNow, themeNow } from './look.js';
import { followAccount, me } from './account.js';
import { NOTES, WHEN, changeNotices, noticeSettings } from './notices.js';
import { playNote } from '../games/shared/sounds.js';

/* Theme, font and counting, for this device. Every tap shows at once. */

const page = document.getElementById('settings');
const COLOURS = ['red', 'gold', 'leaf', 'teal', 'navy', 'rani'];

function themeHtml(id) {
  const dots = COLOURS.map(colour => `<i style="--c:var(--label-${colour})"></i>`).join('');
  return `<button type="button" class="on-red" data-theme="${id}" data-look="theme" data-value="${id}" aria-pressed="${id === themeNow()}"><span class="setart">${labelArt('ludo')}</span><b>${THEMES[id].title}</b><span class="setdots">${dots}</span></button>`;
}

function fontHtml(id) {
  return `<button type="button" data-look="font" data-value="${id}" aria-pressed="${id === fontNow()}"><b data-font="${id}">Khelo</b><small>${FONTS[id]}</small></button>`;
}

function countHtml(on) {
  return `<button type="button" data-count="${on}" aria-pressed="${on === isCounting()}">${on ? 'On' : 'Off'}</button>`;
}

const YES_NO = { true: 'On', false: 'Off' };

function choiceHtml(name, title, choices) {
  const now = String(noticeSettings()[name]);
  const buttons = Object.entries(choices).map(([value, text]) => `<button type="button" data-notice="${name}" data-value="${value}" aria-label="${title}: ${text}" aria-pressed="${value === now}">${text}</button>`);
  return `<div class="setnotice"><h3>${title}</h3><div class="setfonts setwords">${buttons.join('')}</div></div>`;
}

/* They come with an account. */
function noticesHtml() {
  const first = choiceHtml('on', 'Show them', YES_NO);
  if (!noticeSettings().on) return first;
  return first + choiceHtml('note', 'Sound', NOTES) + choiceHtml('playing', 'While I play', WHEN) + choiceHtml('friends', 'When a friend comes online', YES_NO);
}

function render() {
  document.getElementById('setNotices').hidden = !me();
  page.querySelector('.setnotices').innerHTML = me() ? noticesHtml() : '';
  page.querySelector('.setthemes').innerHTML = Object.keys(THEMES).map(themeHtml).join('');
  page.querySelector('.setfonts').innerHTML = Object.keys(FONTS).map(fontHtml).join('');
  page.querySelector('.setcount').innerHTML = [true, false].map(countHtml).join('');
}

function chooseCounting(event) {
  const button = event.target.closest('[data-count]');
  if (!button) return;
  setCounting(button.dataset.count === 'true');
  render();
  page.querySelector(`[data-count="${button.dataset.count}"]`).focus();
}

function chooseNotice(event) {
  const button = event.target.closest('[data-notice]');
  if (!button) return;
  const { notice, value } = button.dataset;
  changeNotices({ [notice]: value in YES_NO ? value === 'true' : value });
  if (notice === 'note') playNote(value);
  render();
  page.querySelector(`[data-notice="${notice}"][data-value="${value}"]`).focus();
}

function choose(event) {
  const button = event.target.closest('[data-look]');
  if (!button) return;
  const { look, value } = button.dataset;
  changeLook({ [look]: value });
  render();
  page.querySelector(`[data-look="${look}"][data-value="${value}"]`).focus();
}

export function showSettings() {
  render();
  page.scrollTop = 0;
}

page.addEventListener('click', choose);
page.addEventListener('click', chooseCounting);
page.addEventListener('click', chooseNotice);
followAccount(() => page.hidden || render());
document.addEventListener('keydown', event => {
  if (page.hidden) return;
  if (event.key === 'Escape') document.getElementById('settingsBack').click();
  bySteps(event, page);
});
