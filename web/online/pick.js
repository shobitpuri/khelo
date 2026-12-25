import { deedHtml } from '../games/business/deed.js';
import { placeArt } from '../games/business/places.js';
import { esc } from './core.js';
import { buttonHtml, handler, phone, renderPhone } from './phone.js';

/* Lists on a remote, as small squares: cities, prizes and answers. Tap one to see it and act on it. */

const ROOM_FOR_ART = 12;

const change = next => handler(() => {
  Object.assign(phone, next);
  renderPhone();
});

export const openList = view => (view.lists && view.lists[phone.tab - 1]) || null;

export function tabsHtml(view) {
  const calling = phone.tab && view.turn;
  const tabs = view.lists.map(({ tab, small, items }, k) => `<button type="button" aria-pressed="${phone.tab === k + 1}" ${change({ tab: k + 1, picked: '' })}>${esc(tab)}${small ? '' : ` <b>${items.length}</b>`}</button>`);
  return `<div class="phtabs" role="group" aria-label="Show"><button type="button" aria-pressed="${!phone.tab}"${calling ? ' class="calling"' : ''} ${change({ tab: 0, picked: '' })}>${calling ? 'Your turn' : 'Play'}</button>${tabs.join('')}</div>`;
}

function tileHtml(item, art) {
  const style = `--c:${item.color}${item.tint ? `;--o:${item.tint}` : ''}`;
  const kind = [item.dim && 'dim', item.tint && 'taken'].filter(Boolean).join(' ');
  return `<button type="button" class="phtile ${kind}" style="${style}" aria-pressed="${item.key === phone.picked}" ${change({ picked: item.key })}>${art ? placeArt(item.label) : ''}<b>${esc(item.label)}</b><small>${esc(item.sub || '')}</small></button>`;
}

const buttonsHtml = buttons => (buttons.length ? `<div class="phbtns">${buttons.map(b => buttonHtml(b)).join('')}</div>` : '');

function cityHtml(item) {
  return `<button type="button" class="phback" ${change({ picked: '' })}>‹ Back</button><div class="phcity">${deedHtml(item.deed)}${buttonsHtml(item.buttons)}</div>`;
}

function detailHtml(list, item) {
  if (!item) return `<div class="phdetail"><p>${esc(list.hint)}</p></div>`;
  return `<div class="phdetail"><h3>${esc(item.label)}</h3><p>${esc(item.info)}</p>${buttonsHtml(item.buttons)}</div>`;
}

function tilesHtml(items) {
  const many = items.length > ROOM_FOR_ART;
  const art = !many && items.every(item => item.deed);
  return `<div class="phtiles${many ? ' many' : ''}">${items.map(item => tileHtml(item, art)).join('')}</div>`;
}

export function listHtml(list) {
  const note = list.note ? `<p class="phstatus">${esc(list.note)}</p>` : '';
  if (!list.items.length) return `${note}<p class="phstatus">${esc(list.empty)}</p>`;
  const picked = list.items.find(({ key }) => key === phone.picked);
  const body = picked && picked.deed ? cityHtml(picked) : tilesHtml(list.items) + (list.hint ? detailHtml(list, picked) : '');
  return `${note}${body}${list.button ? buttonsHtml([list.button]) : ''}`;
}
