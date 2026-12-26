import { matchBars } from '../games/shared/bars.js';
import { LABELS } from './labels.js';

/* How this device looks: a theme, a font, and each game's colour or one for all. index.html reads it before the first paint. */

const KEY = 'khelo-look';

export const THEMES = {
  matchbox: { title: 'Matchbox', font: 'painted' },
  kulfi: { title: 'Kulfi', font: 'round' },
  slate: { title: 'Slate', font: 'clean' }
};

export const FONTS = {
  painted: 'Painted',
  round: 'Round',
  clean: 'Clean',
  arial: 'Arial',
  segoe: 'Segoe',
  easy: 'Easy to read'
};

export const COLOURS = ['red', 'gold', 'leaf', 'teal', 'navy', 'rani'];

function saved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

let look = saved();

export const themeNow = () => (THEMES[look.theme] ? look.theme : 'matchbox');
export const fontNow = () => (FONTS[look.font] ? look.font : THEMES[themeNow()].font);
export const colourNow = () => (COLOURS.includes(look.colour) ? look.colour : '');
export const labelColour = id => colourNow() || LABELS[id].colour;

function wear() {
  const { dataset } = document.documentElement;
  dataset.theme = themeNow();
  dataset.font = fontNow();
  document.dispatchEvent(new Event('lookchanged'));
  matchBars();
}

export function changeLook(change) {
  look = { ...look, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch (e) {}
  wear();
}

addEventListener('storage', event => {
  if (event.key !== KEY) return;
  look = saved();
  wear();
});
