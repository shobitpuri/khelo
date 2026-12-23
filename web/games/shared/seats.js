import { esc } from './util.js';

export const PALETTE = [
  { c: '#e03a3e', d: '#a8262a', on: '#fff', label: 'Red' },
  { c: '#1e9e57', d: '#13703c', on: '#fff', label: 'Green' },
  { c: '#f5b800', d: '#b88a00', on: '#2b1d00', label: 'Yellow' },
  { c: '#2563e0', d: '#1745a8', on: '#fff', label: 'Blue' },
  { c: '#8b45c7', d: '#622f8f', on: '#fff', label: 'Purple' },
  { c: '#f0781e', d: '#b25510', on: '#fff', label: 'Orange' },
  { c: '#0b7285', d: '#06505e', on: '#fff', label: 'Teal' },
  { c: '#d6467f', d: '#9c2f5a', on: '#fff', label: 'Pink' },
  { c: '#5c940d', d: '#406808', on: '#fff', label: 'Olive' },
  { c: '#8d5a3b', d: '#634027', on: '#fff', label: 'Brown' },
  { c: '#3fa7dd', d: '#2878a3', on: '#fff', label: 'Sky' },
  { c: '#495057', d: '#2f3438', on: '#fff', label: 'Grey' }
];

export function countTabsHtml(counts, current) {
  const rows = Math.ceil(counts.length / 6);
  const columns = Math.ceil(counts.length / rows);
  const tabs = counts.map(n => `<button type="button" data-n="${n}" aria-pressed="${n === current}">${n}</button>`).join('');
  return `<div class="seg" id="countSeg" style="grid-template-columns:repeat(${columns},1fr)">${tabs}</div>`;
}

function swatchesHtml(seats, i, shown) {
  return PALETTE.slice(0, shown).map((option, k) => {
    const owner = seats.findIndex(s => s.color === k);
    const taken = owner >= 0 && owner !== i;
    const title = taken ? `Swap colours with player ${owner + 1}` : option.label;
    return `<button type="button" class="swatch${taken ? ' taken' : ''}" data-i="${i}" data-c="${k}" aria-pressed="${seats[i].color === k}" aria-label="${title}" title="${title}" style="--c:${option.c};--d:${option.d};--on:${option.on}"><span>${taken ? owner + 1 : ''}</span></button>`;
  }).join('');
}

function kindHtml(seat, i) {
  const button = (value, label) => `<button type="button" data-kind="${value}" data-i="${i}" aria-pressed="${(value === 'cpu') === seat.cpu}"${seat.locked ? ' disabled' : ''}>${label}</button>`;
  return `<div class="kind" role="group" aria-label="Player ${i + 1} is played by">${button('human', 'Person')}${button('cpu', 'CPU')}</div>`;
}

export function seatRowsHtml(seats) {
  const shown = Math.max(6, seats.length, ...seats.map(s => s.color + 1));
  return seats.map((seat, i) => {
    const color = PALETTE[seat.color];
    return `<div class="prow" style="--c:${color.c};--d:${color.d};--on:${color.on}">
      <span class="pchip" aria-hidden="true">${i + 1}</span>
      <label class="sr" for="pname${i}">Player ${i + 1} name</label>
      <input id="pname${i}" data-i="${i}" maxlength="16" placeholder="${esc(seat.placeholder)}" value="${esc(seat.name)}">
      <div class="sw" role="group" aria-label="Player ${i + 1} colour">${swatchesHtml(seats, i, shown)}</div>
      ${kindHtml(seat, i)}
    </div>`;
  }).join('');
}

export function swapColor(players, i, color) {
  const j = players.findIndex(p => p.color === color);
  if (j >= 0) players[j].color = players[i].color;
  players[i].color = color;
}
