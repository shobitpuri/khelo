import { cardHtml } from '../games/shared/cards.js';
import { WIDGET_KINDS, widgetHtml } from '../games/shared/widgets.js';
import { esc } from './core.js';
import { act, buttonHtml, handler, phone, renderPhone } from './phone.js';
import { closeSheet, sheet } from './sheets.js';

/* ---------- phone boards ---------- */

export function boardHtml(board) {
  if (board.kind === 'chess') return chessHtml(board);
  if (board.kind === 'points') return pointsHtml(board);
  if (board.kind === 'words') return wordsHtml(board);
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

export function selection(key) {
  if (phone.selKey !== key) {
    phone.selKey = key;
    phone.sel = -1;
  }
}

export const GLYPHS = { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' };

export function chessHtml(board) {
  selection(JSON.stringify(board.moves));
  const targets = board.moves.filter(m => m[0] === phone.sel);
  const cells = [];
  for (let k = 0; k < 64; k++) {
    const sq = board.flip ? 63 - k : k;
    const piece = board.squares[sq];
    const dark = ((sq >> 3) + (sq & 7)) % 2 === 1;
    const target = targets.find(m => m[1] === sq);
    const movable = board.moves.some(m => m[0] === sq);
    const classes = [dark ? 'dk' : '', board.last.includes(sq) ? 'last' : '', sq === phone.sel ? 'sel' : '', sq === board.check ? 'chk' : '', target ? 'to' : '', target && piece ? 'cap' : '', movable ? 'can' : ''].join(' ');
    const glyph = piece ? `<span class="pc ${piece === piece.toUpperCase() ? 'w' : 'b'}">${GLYPHS[piece.toLowerCase()]}\uFE0E</span>` : '';
    const file = 'abcdefgh'[sq & 7];
    const coord = (board.flip ? (sq >> 3) === 0 : (sq >> 3) === 7) ? `<span class="coord">${file}</span>` : '';
    cells.push(`<button type="button" class="${classes}" aria-label="${file}${8 - (sq >> 3)}" ${handler(() => tapChess(board, sq))}>${glyph}${coord}</button>`);
  }
  return `<div class="phboard chessb">${cells.join('')}</div>`;
}

export function tapChess(board, sq) {
  const move = board.moves.find(m => m[0] === phone.sel && m[1] === sq);
  if (move) {
    const from = phone.sel;
    phone.sel = -1;
    if (move[2]) promoSheet(kind => act({ a: 'move', from, to: sq, promo: kind }));
    else act({ a: 'move', from, to: sq });
    return;
  }
  phone.sel = board.moves.some(m => m[0] === sq) && phone.sel !== sq ? sq : -1;
  renderPhone();
}

export function promoSheet(done) {
  sheet(`<h2>Promote your pawn</h2><div class="phbtns">${[['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']].map(([kind, label]) => `<button class="phbtn${kind === 'q' ? '' : ' alt'}" type="button" data-kind="${kind}">${label}</button>`).join('')}</div>`, el => {
    el.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => {
      closeSheet();
      done(b.dataset.kind);
    }));
  });
}

export function pointsHtml(board) {
  selection(JSON.stringify(board.moves));
  const targets = new Set(phone.sel >= 0 ? board.moves[phone.sel] || [] : []);
  const goal = new Set(board.goal);
  const circles = board.cells.map(([x, y], i) => {
    const owner = board.owner[i];
    const mine = owner === board.mine;
    const movable = mine && board.moves[i];
    const fill = owner >= 0 ? board.colors[owner] : '#e2cda6';
    const ring = i === phone.sel ? '<circle r="1.02" fill="none" stroke="#2563e0" stroke-width=".28"/>'
      : targets.has(i) ? '<circle r=".9" fill="rgba(30,158,87,.35)" stroke="#1e9e57" stroke-width=".22"/>'
        : movable ? '<circle r=".98" fill="none" stroke="#2b1d12" stroke-width=".14"/>'
          : goal.has(i) && owner < 0 ? `<circle r=".72" fill="none" stroke="${board.colors[board.mine]}" stroke-width=".16" opacity=".8"/>` : '';
    const last = board.last.includes(i) ? '<circle r=".28" fill="#fff" opacity=".8"/>' : '';
    return `<g transform="translate(${x} ${y})" ${handler(() => tapPoint(board, i))}><circle r="1" fill="transparent"/><circle r=".72" fill="${fill}" stroke="rgba(0,0,0,.35)" stroke-width=".08"/>${last}${ring}</g>`;
  }).join('');
  return `<div class="phboard"><svg class="starb" viewBox="-13.5 -13.5 27 27"><g transform="rotate(${board.rotate})">${circles}</g></svg></div>`;
}

export function tapPoint(board, i) {
  if (phone.sel >= 0 && (board.moves[phone.sel] || []).includes(i)) {
    act({ a: 'move', from: phone.sel, to: i });
    phone.sel = -1;
    return;
  }
  phone.sel = board.moves[i] && phone.sel !== i ? i : -1;
  renderPhone();
}

export function wordsState(board) {
  const key = board.rack.join('') + '|' + board.cells.join(',') + '|' + board.active;
  if (!phone.words || phone.words.key !== key) {
    phone.words = { key, placed: [], order: board.rack.map((l, i) => i), pick: -1, swap: null, sent: '' };
  }
  return phone.words;
}

export function wordsHtml(board) {
  const w = wordsState(board);
  const placedAt = new Map(w.placed.map(t => [t.sq, t]));
  const last = new Set(board.last);
  const labels = { dl: '2L', tl: '3L', dw: '2W', tw: '3W' };
  const cells = board.cells.map((letter, sq) => {
    const tentative = placedAt.get(sq);
    if (letter) return `<button type="button" class="tile${last.has(sq) ? ' last' : ''}${letter === letter.toUpperCase() ? ' blank' : ''}" tabindex="-1">${letter.toUpperCase()}</button>`;
    if (tentative) return `<button type="button" class="tile new${board.rack[tentative.i] === '?' ? ' blank' : ''}" ${handler(() => wordsUnplace(board, sq))}>${tentative.l.toUpperCase()}</button>`;
    const premium = board.premium[sq];
    const mark = sq === 112 ? '★' : premium ? `<em>${labels[premium]}</em>` : '';
    return `<button type="button" class="${premium}" ${handler(() => wordsPlace(board, sq))}>${mark}</button>`;
  }).join('');
  const used = new Set(w.placed.map(t => t.i));
  const rack = w.order.map(i => {
    const letter = board.rack[i];
    const classes = ['tile', used.has(i) ? 'used' : '', w.pick === i ? 'sel' : '', w.swap && w.swap.has(i) ? 'swap' : ''].join(' ');
    return `<button type="button" class="${classes}" ${handler(() => wordsPick(board, i))}>${letter === '?' ? '' : letter.toUpperCase()}<sub>${board.values[letter] || ''}</sub></button>`;
  }).join('');
  return `<div class="phboard wordb">${cells}</div><div class="rack">${rack}</div>`;
}

export function wordsControls(board) {
  const w = wordsState(board);
  if (!board.active) return `<p class="phstatus">${board.bag} tiles left in the bag.</p>`;
  let preview = '';
  const sameAsSent = JSON.stringify(board.pending) === JSON.stringify(w.placed);
  if (w.placed.length && sameAsSent && board.preview) {
    preview = board.preview.ok
      ? `<p class="preview ok">${esc(board.preview.words.join(', '))} for ${board.preview.score}</p>`
      : `<p class="preview bad">${esc(board.preview.reason)}</p>`;
  }
  if (w.swap) {
    return `<p class="phstatus">Tap the tiles you want to swap.</p><div class="phbtns" style="grid-template-columns:1fr 1fr">
      <button class="phbtn" type="button" ${w.swap.size ? '' : 'disabled'} ${handler(() => act({ a: 'swap', tiles: [...w.swap] }))}>Swap ${w.swap.size || ''}</button>
      <button class="phbtn alt" type="button" ${handler(() => { w.swap = null; renderPhone(); })}>Cancel</button></div>`;
  }
  const playable = w.placed.length && sameAsSent && board.preview && board.preview.ok;
  return `${preview}<div class="phbtns" style="grid-template-columns:2fr 1fr 1fr">
    <button class="phbtn go" type="button" ${playable ? '' : 'disabled'} ${handler(() => act({ a: 'play', tiles: w.placed }))}>${playable ? `Play for ${board.preview.score}` : 'Play'}</button>
    <button class="phbtn alt" type="button" ${handler(() => wordsRecallOrShuffle(board))}>${w.placed.length ? 'Recall' : 'Shuffle'}</button>
    <button class="phbtn alt" type="button" ${handler(() => wordsMore(board))}>More</button></div>`;
}

export function wordsSend(board) {
  const w = wordsState(board);
  const json = JSON.stringify(w.placed);
  if (json === w.sent) return;
  w.sent = json;
  act({ a: 'preview', tiles: w.placed });
}

export function wordsPick(board, i) {
  const w = wordsState(board);
  if (!board.active) return;
  if (w.swap) {
    if (w.swap.has(i)) w.swap.delete(i);
    else w.swap.add(i);
  } else if (!w.placed.some(t => t.i === i)) {
    w.pick = w.pick === i ? -1 : i;
  }
  renderPhone();
}

export function wordsPlace(board, sq) {
  const w = wordsState(board);
  if (!board.active || w.swap || w.pick < 0) return;
  const i = w.pick;
  const finish = letter => {
    w.placed.push({ sq, i, l: letter });
    w.pick = w.order.find(k => !w.placed.some(t => t.i === k) && k !== i);
    if (w.pick === undefined) w.pick = -1;
    wordsSend(board);
    renderPhone();
  };
  if (board.rack[i] === '?') letterSheet(finish);
  else finish(board.rack[i]);
}

export function wordsUnplace(board, sq) {
  const w = wordsState(board);
  w.placed = w.placed.filter(t => t.sq !== sq);
  wordsSend(board);
  renderPhone();
}

export function wordsRecallOrShuffle(board) {
  const w = wordsState(board);
  if (w.placed.length) {
    w.placed = [];
    wordsSend(board);
  } else {
    for (let k = w.order.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [w.order[k], w.order[j]] = [w.order[j], w.order[k]];
    }
  }
  w.pick = -1;
  renderPhone();
}

export function wordsMore(board) {
  const w = wordsState(board);
  sheet(`<h2>Other moves</h2><div class="phbtns">
    <button class="phbtn" type="button" data-m="swap" ${board.canSwap ? '' : 'disabled'}>${board.canSwap ? 'Swap tiles' : 'Fewer than 7 tiles in the bag'}</button>
    <button class="phbtn warn" type="button" data-m="pass">Pass this turn</button>
    <button class="phbtn alt" type="button" data-m="close">Back</button></div>`, el => {
    el.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => {
      closeSheet();
      if (b.dataset.m === 'swap') {
        w.placed = [];
        wordsSend(board);
        w.swap = new Set();
        renderPhone();
      }
      if (b.dataset.m === 'pass') act({ a: 'pass' });
    }));
  });
}

export function letterSheet(done) {
  sheet(`<h2>Pick a letter for the blank</h2><div class="letters">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `<button type="button" data-l="${l}">${l}</button>`).join('')}</div>`, el => {
    el.querySelectorAll('[data-l]').forEach(b => b.addEventListener('click', () => {
      closeSheet();
      done(b.dataset.l.toLowerCase());
    }));
  });
}
