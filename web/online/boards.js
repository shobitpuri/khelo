import { cardHtml } from '../games/shared/cards.js';
import { WIDGET_KINDS, widgetHtml } from '../games/shared/widgets.js';
import { esc } from './core.js';
import { act, buttonHtml, handler, phone, renderPhone } from './phone.js';

/* ---------- phone boards ---------- */

export function boardHtml(board) {
  if (board.kind === 'cards') return cardsHtml(board);
  if (board.kind === 'ticket') return ticketHtml(board);
  if (WIDGET_KINDS.includes(board.kind)) return widgetHtml(board, handler, act);
  return '';
}

export function faceHtml(d, fresh) {
  return cardHtml(d, fresh ? 'fresh' : '');
}

function handHtml(buttons) {
  const rows = Math.max(1, Math.ceil(buttons.length / 9));
  const perRow = Math.ceil(buttons.length / rows);
  const fans = [];
  for (let start = 0; start < buttons.length; start += perRow) fans.push(`<div class="phfan">${buttons.slice(start, start + perRow).join('')}</div>`);
  return `<div class="phhand rows${rows}">${fans.join('')}</div>`;
}

function tableHtml(group, seen) {
  const size = group.cards.length === 1 ? 'one' : group.cards.length <= 4 ? 'few' : 'many';
  const glow = group.glow ? ` style="--glow:${group.glow}"` : '';
  const cards = group.cards.map(c => faceHtml(c, phone.seenTable && !seen.has(c.id))).join('');
  const caption = group.title ? `<small>${esc(group.title)}</small>` : '';
  return `<div class="phtable ${size}${group.glow ? ' glow' : ''}"${glow}>${cards ? `<div class="phrowcards">${cards}</div>` : ''}${caption}</div>`;
}

export function cardsHtml(board) {
  const hand = board.hand || { cards: [], pick: 'none' };
  const turn = !!(phone.state && phone.state.view && phone.state.view.turn);
  const key = JSON.stringify([hand.cards.map(c => c.id), turn]);
  if (phone.cardKey !== key) {
    phone.cardKey = key;
    phone.pickOne = null;
    phone.pickMany = new Set();
  }
  const parts = [];
  const seenTable = phone.seenTable || new Set();
  const seenHand = phone.seenHand || new Set();
  const tableIds = new Set();
  for (const group of board.table || []) {
    group.cards.forEach(c => tableIds.add(c.id));
    parts.push(tableHtml(group, seenTable));
  }
  phone.seenTable = tableIds;
  phone.seenHand = new Set(hand.cards.map(c => c.id));
  const buttons = hand.cards.map(card => {
    const selected = phone.pickOne === card.id || phone.pickMany.has(card.id);
    const fresh = seenHand.size && !seenHand.has(card.id);
    const classes = [selected ? 'sel' : '', card.off && turn ? 'dim' : '', fresh ? 'fresh' : ''].join(' ');
    return `<button type="button" class="${classes}" aria-label="${esc(card.name || card.t)}" ${handler(() => tapHandCard(hand, card))}>${faceHtml(card)}</button>`;
  });
  parts.push(handHtml(buttons));
  const chosen = hand.cards.find(card => card.id === phone.pickOne);
  if (chosen && chosen.moves && chosen.moves.length) parts.push(`<div class="phbtns">${chosen.moves.map(b => buttonHtml(b)).join('')}</div>`);
  if (board.multi && board.multi.length) {
    const ids = [...phone.pickMany];
    const buttons = board.multi.map(b => buttonHtml({ ...b, off: b.off || ids.length < (b.min || 1), act: { ...b.act, cards: ids } })).join('');
    parts.push(`<div class="phbtns${board.multiCols ? ' cols' : ''}" style="--n:${board.multiCols || 1}">${buttons}</div>`);
  }
  return parts.join('');
}

export function tapHandCard(hand, card) {
  if (hand.pick === 'many') {
    if (phone.pickMany.has(card.id)) phone.pickMany.delete(card.id);
    else if (phone.pickMany.size < (hand.max || 99)) phone.pickMany.add(card.id);
  } else if (hand.pick === 'one') {
    if (card.off) return;
    if (hand.quick && card.moves && card.moves.length === 1) {
      phone.pickOne = null;
      act(card.moves[0].act);
      return;
    }
    phone.pickOne = phone.pickOne === card.id ? null : card.id;
  }
  renderPhone();
}

export function ticketHtml(board) {
  const called = new Set(board.called);
  const marked = new Set(board.marked);
  const cells = board.cells.map(n => {
    if (!n) return '<span class="tc blank"></span>';
    const classes = ['tc', marked.has(n) ? 'mk' : '', called.has(n) ? 'cl' : ''].join(' ');
    return `<button type="button" class="${classes}" ${handler(() => act({ a: 'mark', n }))}>${n}</button>`;
  }).join('');
  const recent = board.called.slice(-6).reverse().map((n, k) => `<span class="${k ? '' : 'now'}">${n}</span>`).join('');
  return `<div class="phrecent">${recent || '<em>No numbers yet</em>'}</div><div class="phticket">${cells}</div>`;
}
