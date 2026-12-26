import { CLUB_FEE, FINE, GROUPS, MULT, SALARY, SQUARES, fmt } from './board.js';
import { hotelArt, houseArt, placeArt } from './places.js';
import { esc } from '../shared/util.js';

/* The card of a square, the same on the board, on every device and on remotes. */

const VISITS = {
  start: () => `Collect ${fmt(SALARY)} every time you pass or land here.`,
  jail: () => `Landing here is just a visit. Prisoners pay ${fmt(FINE)}, use a card or roll a double to get out.`,
  rest: () => 'Landing here means you miss your next turn.',
  club: () => `Pay every other player ${fmt(CLUB_FEE)}.`,
  chance: () => 'Draw a Chance card and do what it says.',
  treasure: () => 'Draw a Treasure card and do what it says.',
  tax: sq => `Pay ${fmt(sq.amount)} to the bank.`
};

export function rentRows(i) {
  const sq = SQUARES[i];
  const base = sq.price / 10;
  if (sq.t === 'transport') return [['Rent', fmt(250)], ['With both', fmt(500)]];
  if (sq.t === 'utility') return [['Rent', '40 × dice'], ['With both', '100 × dice']];
  return [['Rent', base], ['Full set', base * 2], ['1 house', base * MULT[1]], ['2 houses', base * MULT[2]], ['3 houses', base * MULT[3]], ['4 houses', base * MULT[4]], ['Hotel', base * MULT[5]]].map(([label, rent]) => [label, fmt(rent)]);
}

export const buildings = houses => (houses === 5 ? hotelArt() : houseArt().repeat(houses));

function rentNow({ owner, mort, houses, set }) {
  if (!owner || mort) return -1;
  if (houses) return houses + 1;
  return set ? 1 : 0;
}

function headHtml(i, houses) {
  const sq = SQUARES[i];
  const price = sq.price ? `<span>${fmt(sq.price)}</span>` : '';
  const place = `<div class="deedart">${placeArt(sq.name)}${houses ? `<span class="built">${buildings(houses)}</span>` : ''}</div>`;
  return `${place}<div class="hd${sq.g ? '' : ' plain'}"><b>${esc(sq.name)}</b>${price}</div>`;
}

function ownerHtml({ owner, mort }) {
  if (!owner) return '<p class="holder">Nobody owns it yet</p>';
  return `<p class="holder"><i style="--c:${owner.color}"></i>${esc(owner.name)}${mort ? ' · mortgaged, no rent' : ''}</p>`;
}

function rentHtml(deed) {
  const now = rentNow(deed);
  const rows = rentRows(deed.i).map(([label, rent], k) => `<li${k === now ? ' class="now"' : ''}><span>${label}</span><b>${rent}</b></li>`);
  return `<ul class="rents">${rows.join('')}</ul>`;
}

function costHtml(i) {
  const sq = SQUARES[i];
  const house = sq.g ? `A house costs ${fmt(GROUPS[sq.g].house)}. ` : '';
  return `<p>${house}Mortgage for ${fmt(sq.price / 2)}.</p>`;
}

function shortHtml(deed) {
  const rows = rentRows(deed.i);
  const now = rentNow(deed);
  const shown = now >= 0 ? [rows[now]] : [rows[0], rows[rows.length - 1]];
  return `<p>${shown.map(([label, rent]) => `${label} <b>${rent}</b>`).join(' · ')}</p>`;
}

export function deedHtml(deed, { note = '', short = false } = {}) {
  const sq = SQUARES[deed.i];
  const frame = body => `<div class="deed${short ? ' short' : ''}" style="--g:${sq.g ? GROUPS[sq.g].c : 'var(--card)'}">${headHtml(deed.i, deed.houses)}<div class="deedtext">${note}${body}</div></div>`;
  if (VISITS[sq.t]) return frame(`<p>${VISITS[sq.t](sq)}</p>`);
  if (short) return frame(shortHtml(deed) + (note || !deed.owner ? '' : ownerHtml(deed)));
  return frame(rentHtml(deed) + costHtml(deed.i) + ownerHtml(deed));
}
