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

const FAMILY = ['Nani', 'Chachu', 'Bittu', 'Pinky', 'Dadu', 'Bua', 'Guddu', 'Mausi', 'Raju', 'Munni', 'Mamu', 'Chiku'];

export const cpuName = seat => FAMILY[seat % FAMILY.length];

export const seatName = (player, seat) => player.name.trim() || (player.cpu ? cpuName(seat) : `Player ${seat + 1}`);

export function countTabsHtml(counts, current) {
  const rows = Math.ceil(counts.length / 6);
  const columns = Math.ceil(counts.length / rows);
  const tabs = counts.map(n => `<button type="button" data-n="${n}" aria-pressed="${n === current}">${n}</button>`).join('');
  return `<div class="seg" id="countSeg" style="grid-auto-flow:row;grid-template-columns:repeat(${columns},1fr)">${tabs}</div>`;
}

function swatchesHtml(seats, i, colours) {
  return colours.map(({ key, c, on, label }) => {
    const owner = seats.findIndex(s => s.color === key);
    const taken = owner >= 0 && owner !== i;
    const title = taken ? `Swap colours with player ${owner + 1}` : label;
    return `<button type="button" class="swatch${taken ? ' taken' : ''}" data-i="${i}" data-c="${key}" aria-pressed="${seats[i].color === key}" aria-label="${title}" title="${title}" style="--c:${c};--on:${on}"><span>${taken ? owner + 1 : ''}</span></button>`;
  }).join('');
}

export function kindHtml(cpu, data, { label, locked = false }) {
  const button = (value, text) => `<button type="button" data-kind="${value}" ${data} aria-pressed="${(value === 'cpu') === !!cpu}"${locked ? ' disabled' : ''}>${text}</button>`;
  return `<div class="kind" role="group" aria-label="${label} is played by">${button('human', 'Person')}${button('cpu', 'CPU')}</div>`;
}

function rowsHtml(seats, colours) {
  return seats.map((seat, i) => {
    const { c, on, label } = colours.find(({ key }) => key === seat.color);
    const player = `Player ${i + 1}`;
    return `<div class="prow" style="--c:${c};--on:${on}">
      <button type="button" class="pchip" data-i="${i}" aria-expanded="false" aria-label="${player} colour: ${label}">${i + 1}</button>
      <label class="sr" for="pname${i}">${player} name</label>
      <input id="pname${i}" data-i="${i}" maxlength="16" enterkeyhint="done" placeholder="${esc(seat.placeholder || seatName({ ...seat, name: '' }, i))}" value="${esc(seat.name)}">
      ${kindHtml(seat.cpu, `data-i="${i}"`, { label: player, locked: seat.locked })}
      <div class="sw" role="group" aria-label="${player} colour">${swatchesHtml(seats, i, colours)}</div>
    </div>`;
  }).join('');
}

export function seatRowsHtml(seats) {
  const shown = Math.max(6, seats.length, ...seats.map(s => s.color + 1));
  return rowsHtml(seats, PALETTE.slice(0, shown).map((option, key) => ({ key, ...option })));
}

export function colourRowsHtml(seats, keys, meta) {
  return rowsHtml(seats, keys.map(key => ({ key, ...meta[key] })));
}

export function swapColor(players, i, color) {
  const j = players.findIndex(p => p.color === color);
  if (j >= 0) players[j].color = players[i].color;
  players[i].color = color;
}

export function seatedPlayers({ count, players }) {
  return players.slice(0, count).map((p, i) => ({ name: seatName(p, i), color: p.color, cpu: !!p.cpu }));
}

function toggleColours(rows, chip) {
  const row = chip.closest('.prow');
  const open = !row.classList.contains('open');
  rows.querySelectorAll('.prow').forEach(other => {
    other.classList.toggle('open', open && other === row);
    other.querySelector('.pchip').setAttribute('aria-expanded', String(open && other === row));
  });
}

export function bindSeats(rows, { players, render, save, allow = () => true }) {
  const redraw = focus => {
    render();
    rows.querySelector(focus).focus();
    save();
  };

  rows.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { i, c, kind } = button.dataset;
    if (button.matches('.pchip')) toggleColours(rows, button);
    if (button.matches('.swatch')) {
      swapColor(players(), +i, typeof players()[0].color === 'number' ? +c : c);
      redraw(`.pchip[data-i="${i}"]`);
    }
    if (kind && allow(+i, kind === 'cpu')) {
      players()[+i].cpu = kind === 'cpu';
      redraw(`[data-kind="${kind}"][data-i="${i}"]`);
    }
  });

  rows.addEventListener('input', event => {
    players()[+event.target.dataset.i].name = event.target.value;
    save();
  });
}
