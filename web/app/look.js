import { matchBars } from '../games/shared/bars.js';

/* How this device looks: a theme and a font. index.html reads it before the first paint. */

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

function wear() {
  const { dataset } = document.documentElement;
  dataset.theme = themeNow();
  dataset.font = fontNow();
  matchBars();
}

export function changeLook(change) {
  look = { ...look, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch (e) {}
  wear();
}

export function readLook() {
  look = saved();
  wear();
}

addEventListener('storage', event => event.key === KEY && readLook());
