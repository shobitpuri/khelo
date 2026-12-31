import { esc } from '../../games/shared/util.js';
import { FACES, faceOf } from '../faces.js';
import { LABELS, labelArt } from '../labels.js';
import { PORTRAITS, colourOfPortrait, portraitArt } from '../portraits.js';
import { GAMES } from '../registry.js';

/* What the account pages are made of. */

/* A small matchbox label, of a game or with an animal or a character on it. */
export function labelHtml(name, extra = '') {
  const drawn = PORTRAITS.includes(name);
  const colour = drawn ? colourOfPortrait(name) : LABELS[name].colour;
  return `<span class="melabel on-${colour} ${drawn ? 'drawn' : ''} ${extra}">${drawn ? portraitArt(name) : labelArt(name)}</span>`;
}

export const faceHtml = face => labelHtml(faceOf(face), 'meface');

export const panel = (title, inside, extra = '') => `<section class="mepanel ${extra}">${title ? `<h2>${title}</h2>` : ''}${inside}</section>`;

export const folded = (title, inside) => `<details class="mepanel"><summary>${title}</summary>${inside}</details>`;

export const link = (to, text, extra = '') => `<a class="melink ${extra}" href="#me${to ? `/${to}` : ''}">${text}</a>`;

export const form = (name, inside, button, extra = '') => `<form data-form="${name}" novalidate>${inside}<p class="meproblem" role="alert" hidden></p><button class="m-go ${extra}" type="submit">${button}</button></form>`;

export const field = ({ label, name, value = '', note = '', auto = 'off', most = 100 }) => `<label class="mefield"><b>${label}</b><input name="${name}" value="${esc(value)}" maxlength="${most}" autocomplete="${auto}" autocapitalize="off" autocorrect="off" spellcheck="false">${note ? `<small>${note}</small>` : ''}</label>`;

export const passwordField = ({ label, name = 'password', note = '', fresh = false }) => `<div class="mefield"><label for="me-${name}"><b>${label}</b></label><span class="mesecret"><input id="me-${name}" name="${name}" type="password" maxlength="200" autocomplete="${fresh ? 'new-password' : 'current-password'}" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" data-do="peek" aria-pressed="false" aria-label="Show ${label.toLowerCase()}">Show</button></span>${note ? `<small>${note}</small>` : ''}</div>`;

export const facesHtml = chosen => `<fieldset class="mefield"><legend><b>Picture</b></legend><div class="mefaces" tabindex="-1">${FACES.map(face => `<label><input type="radio" name="face" value="${face}" aria-label="${GAMES[face] ? GAMES[face].title : face}"${face === faceOf(chosen) ? ' checked' : ''}>${labelHtml(face)}</label>`).join('')}</div></fieldset>`;

export const segHtml = (what, choices, chosen) => `<div class="meseg" role="group">${choices.map(([value, text]) => `<button type="button" data-do="${what}" data-value="${value}" aria-pressed="${value === chosen}">${text}</button>`).join('')}</div>`;

const DAY = 24 * 60 * 60 * 1000;

export function whenText(at) {
  const day = value => Math.floor((value - new Date().getTimezoneOffset() * 60000) / DAY);
  const days = day(Date.now()) - day(new Date(at).getTime());
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined });
}

const MINUTE = 60 * 1000;

export function agoText(at) {
  const minutes = Math.floor((Date.now() - new Date(at).getTime()) / MINUTE);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return minutes < 12 * 60 ? `${Math.floor(minutes / 60)} h ago` : whenText(at);
}

export const clockText = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function timeText(seconds) {
  const minutes = Math.floor(seconds / 60);
  return minutes < 120 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

const VARIANTS = {
  solitaire: { 1: 'Draw one card', 3: 'Draw three cards' },
  marbles: { 1: 'Easy board', 2: 'Medium board', 3: 'Full board' }
};

export function variantText(game, variant) {
  if (game === 'queens') return `${variant} by ${variant}`;
  return (VARIANTS[game] && VARIANTS[game][variant]) || esc(variant);
}
