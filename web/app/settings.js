import { bySteps } from './arrows.js';
import { labelArt } from './labels.js';
import { FONTS, THEMES, changeLook, fontNow, themeNow } from './look.js';

/* Theme and font, for this device. Every tap shows at once. */

const page = document.getElementById('settings');
const COLOURS = ['red', 'gold', 'leaf', 'teal', 'navy', 'rani'];

function themeHtml(id) {
  const dots = COLOURS.map(colour => `<i style="--c:var(--label-${colour})"></i>`).join('');
  return `<button type="button" class="on-red" data-theme="${id}" data-look="theme" data-value="${id}" aria-pressed="${id === themeNow()}"><span class="setart">${labelArt('ludo')}</span><b>${THEMES[id].title}</b><span class="setdots">${dots}</span></button>`;
}

function fontHtml(id) {
  return `<button type="button" data-look="font" data-value="${id}" aria-pressed="${id === fontNow()}"><b data-font="${id}">Khelo</b><small>${FONTS[id]}</small></button>`;
}

function render() {
  page.querySelector('.setthemes').innerHTML = Object.keys(THEMES).map(themeHtml).join('');
  page.querySelector('.setfonts').innerHTML = Object.keys(FONTS).map(fontHtml).join('');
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
document.addEventListener('keydown', event => {
  if (page.hidden) return;
  if (event.key === 'Escape') document.getElementById('settingsBack').click();
  bySteps(event, page);
});
