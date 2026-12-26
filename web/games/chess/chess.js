import { cpuPace } from '../shared/pace.js';
import { REDUCED, asCpu, esc } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor, stampOn } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { kindHtml, seatName } from '../shared/seats.js';
import { turnBoard } from '../shared/turn.js';
import { pieceArt } from '../shared/chesspieces.js';
import { CLASSIC_ROW, DROPPABLE, FILES, START_COUNT, VALUES, cannotMate, colorOf, insufficientMaterial, kingInCheck, legalMoves, makeMove, opponent, positionKey, shuffledRow, squareName, startPosition, toSan } from './engine.js';
import { chooseMove, sameMove, scoreFor } from './ai.js';

const ARRIVE_MS = 240;

export function mount(root, ctx) {
  /* ---------- pieces ---------- */

  function pieceSvg(p) {
    const kind = p.toLowerCase();
    const side = colorOf(p);
    return `<svg viewBox="0 0 45 45" class="pc ${side}" aria-hidden="true">${pieceArt(kind)}</svg>`;
  }

  /* ---------- app state ---------- */

  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'chess-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const SIDES = ['w', 'b'];
  const NAMES = { w: 'White', b: 'Black' };
  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const DISCS = { w: '#fffaf0', b: '#2b1d12' };
  const $ = id => root.getElementById(id);

  function defaultState() {
    return { setup: { white: '', black: '', clock: 0, autoFlip: false, chess960: false, crazyhouse: false, cpu: { w: false, b: true }, level: 2 }, game: null };
  }

  let S = defaultState();
  let pos = startPosition();
  let legal = legalMoves(pos);
  let sans = [];
  let keys = [positionKey(pos)];
  let lastMove = null;
  let selected = -1;
  let animate = false;
  let drag = null;
  let pendingPromo = null;

  const game = () => S.game;
  const nameOf = side => (side === 'w' ? S.game.white : S.game.black);

  /* ---------- sound ---------- */

  const sounds = createSounds(() => !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- game flow ---------- */

  function rebuild() {
    const { row, chess960, crazyhouse } = game();
    pos = startPosition({ row, chess960, crazyhouse });
    legal = legalMoves(pos);
    sans = [];
    keys = [positionKey(pos)];
    lastMove = null;
    for (const saved of game().moves) {
      const m = legal.find(o => sameMove(o, saved));
      if (!m) break;
      sans.push(toSan(pos, m, legal));
      pos = makeMove(pos, m);
      legal = legalMoves(pos);
      keys.push(positionKey(pos));
      lastMove = m;
    }
  }

  function outcome() {
    if (!legal.length) {
      if (kingInCheck(pos, pos.turn)) {
        return { winner: opponent(pos.turn), reason: 'checkmate' };
      }
      return { winner: null, reason: 'stalemate' };
    }
    if (pos.half >= 100) return { winner: null, reason: 'fifty' };
    if (keys.filter(k => k === keys[keys.length - 1]).length >= 3) return { winner: null, reason: 'repetition' };
    if (!pos.pockets && insufficientMaterial(pos.board)) return { winner: null, reason: 'material' };
    return null;
  }

  function startGame(white, black, clockMin, autoFlip, cpu, level, { chess960 = false, crazyhouse = false } = {}) {
    clearTimeout(cpuTimer);
    S.game = {
      white,
      black,
      cpu: { w: !!(cpu && cpu.w), b: !!(cpu && cpu.b) },
      level: level || 2,
      chess960,
      crazyhouse,
      row: chess960 ? shuffledRow() : CLASSIC_ROW,
      moves: [],
      result: null,
      flipped: false,
      autoFlip,
      clockMin,
      clock: clockMin ? { w: clockMin * 60000, b: clockMin * 60000 } : null
    };
    selected = -1;
    rebuild();
    closeAll();
    render();
    save();
  }

  function commit(m) {
    if (online.device) {
      selected = -1;
      if (sideOf(online.me) === pos.turn) online.send({ a: 'move', from: m.from, to: m.to, promo: m.promo ? m.promo.toLowerCase() : undefined });
      renderBoard();
      return;
    }
    const G = game();
    sounds.wake();
    sans.push(toSan(pos, m, legal));
    pos = makeMove(pos, m);
    legal = legalMoves(pos);
    keys.push(positionKey(pos));
    lastMove = m;
    G.moves.push({ from: m.from, to: m.to, promo: m.promo || null });
    selected = -1;
    animate = !REDUCED;
    const result = outcome();
    if (result) {
      G.result = result;
      announceResult(result);
    } else if (kingInCheck(pos, pos.turn)) {
      online.event({ big: 'CHECK!', text: `${nameOf(opponent(pos.turn))} puts ${nameOf(pos.turn)} in check`, color: '#e03a3e', ids: [G.ids && G.ids[pos.turn]] });
    } else if (m.capture && m.capture.toLowerCase() === 'q') {
      online.event({ big: 'QUEEN TAKEN!', mood: 'bad', text: `${nameOf(opponent(pos.turn))} captures the queen`, color: '#8b45c7', ids: [G.ids && G.ids[pos.turn]] });
    }
    render();
    feel(m);
    save();
    if (result) setTimeout(showOver, REDUCED ? 0 : 1500);
  }

  function kingSpot() {
    const king = $('cboard').querySelector('.cell.check');
    if (!king) return null;
    const i = [...$('cboard').children].indexOf(king);
    return { style: { left: `${(i % 8 + 0.5) * 12.5}%`, top: `${(Math.floor(i / 8) + 0.5) * 12.5}%` } };
  }

  function feel(m) {
    sounds.play(m.capture ? 'capture' : 'piece');
    const king = kingSpot();
    if (!king) return;
    if (!game().result) return;
    sounds.play('big');
    stampOn($('cboard'), king, 'Checkmate!');
  }

  function tryMove(from, to) {
    const options = legal.filter(m => m.from === from && m.to === to);
    if (!options.length) return false;
    if (options[0].promo) {
      pendingPromo = options;
      showPromo();
    } else {
      commit(options[0]);
    }
    return true;
  }

  function takeBack() {
    const G = game();
    if (!G || !G.moves.length) return;
    clearTimeout(cpuTimer);
    G.moves.pop();
    G.result = null;
    selected = -1;
    rebuild();
    const oneHuman = G.cpu && G.cpu.w !== G.cpu.b;
    while (oneHuman && G.moves.length && G.cpu[pos.turn]) {
      G.moves.pop();
      rebuild();
    }
    render();
    save();
  }

  function announceResult(result) {
    const G = game();
    if (!result.winner) {
      online.event({ big: 'DRAW!', text: REASONS[result.reason], color: '#8b45c7', ids: [] });
      return;
    }
    const big = result.reason === 'checkmate' ? 'CHECKMATE!' : 'WINNER!';
    online.event({ big, text: resultText(result).text, color: result.winner === 'w' ? '#f5b800' : '#2b1d12', ids: [G.ids && G.ids[result.winner]], win: true });
  }

  function endGame(winner, reason) {
    const G = game();
    G.result = { winner, reason };
    announceResult(G.result);
    selected = -1;
    render();
    save();
    showOver();
  }

  /* ---------- computer turns ---------- */

  let cpuTimer = 0;
  let thinking = false;
  const cpuToMove = () => !!(game() && game().cpu && game().cpu[pos.turn]);

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (online.device || !ctx.active()) return;
    const G = game();
    if (!G || G.result || anyOpen() || thinking || !cpuToMove()) return;
    cpuTimer = setTimeout(cpuMove, 450 * cpuPace());
  }

  function cpuMove() {
    const G = game();
    if (!G || G.result || anyOpen() || !cpuToMove()) return;
    thinking = true;
    renderStatus();
    const plies = G.moves.length;
    setTimeout(() => {
      let move = null;
      if (game() === G && G.moves.length === plies && !G.result) move = chooseMove(pos, G.level, keys);
      thinking = false;
      if (move && game() === G && G.moves.length === plies && !G.result && !anyOpen()) commit(move);
      else render();
    }, 40);
  }

  /* ---------- clock ---------- */

  let lastTick = performance.now();
  let sinceSave = 0;

  function clockRunning() {
    const G = game();
    return G && G.clock && !G.result && G.moves.length > 0 && !anyOpen() && ctx.active();
  }

  function tick() {
    const now = performance.now();
    const elapsed = now - lastTick;
    lastTick = now;
    if (!clockRunning()) return;
    const G = game();
    G.clock[pos.turn] = Math.max(0, G.clock[pos.turn] - elapsed);
    if (online.device) {
      renderBars();
      return;
    }
    sinceSave += elapsed;
    if (G.clock[pos.turn] <= 0) {
      G.clock[pos.turn] = 0;
      const loser = pos.turn;
      if (!pos.pockets && cannotMate(pos.board, opponent(loser))) endGame(null, 'timeDraw');
      else endGame(opponent(loser), 'time');
      return;
    }
    if (sinceSave > 3000) {
      sinceSave = 0;
      save();
    }
    renderBars();
  }

  function clockText(ms) {
    const total = Math.ceil(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  /* ---------- rendering ---------- */

  function bottomSide() {
    const G = game();
    if (online.device && G && G.ids) return sideOf(online.me) || 'w';
    let side = 'w';
    if (G && G.cpu && G.cpu.w !== G.cpu.b) side = G.cpu.w ? 'b' : 'w';
    else if (G && G.autoFlip && !G.result) side = pos.turn;
    if (G && G.flipped) side = opponent(side);
    return side;
  }

  function displayIndex(sq, flipped) {
    return flipped ? 63 - sq : sq;
  }

  let shownFlipped = null;

  function arrival(m, i, flipped) {
    if (m.drop) return { arrive: ' landed', style: '' };
    const from = displayIndex(m.from, flipped);
    const dx = ((from & 7) - (i & 7)) * 100;
    const dy = ((from >> 3) - (i >> 3)) * 100;
    return { arrive: ' arrive', style: ` style="--dx:${dx}%;--dy:${dy}%"` };
  }

  function renderBoard() {
    const G = game();
    const flipped = bottomSide() === 'b';
    const targets = legal.filter(m => m.from === selected);
    const landed = lastMove && (lastMove.kingTo ?? lastMove.to);
    const checkSq = G && kingInCheck(pos, pos.turn) ? pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1;
    const cells = [];
    for (let i = 0; i < 64; i++) {
      const sq = flipped ? 63 - i : i;
      const r = sq >> 3;
      const f = sq & 7;
      const p = pos.board[sq];
      const classes = ['cell', (r + f) % 2 ? 'd' : 'l'];
      if (lastMove && (sq === lastMove.from || sq === landed)) classes.push('last');
      if (sq === selected) classes.push('sel');
      if (sq === checkSq) classes.push('check');
      const target = targets.find(m => m.to === sq);
      if (target) classes.push(target.capture ? 'ring' : 'dot');
      if (drag && drag.started && drag.from === sq) classes.push('lift');
      let coords = '';
      if (i >= 56) coords += `<span class="co f">${FILES[f]}</span>`;
      if (i % 8 === 0) coords += `<span class="co r">${8 - r}</span>`;
      let piece = '';
      if (p) {
        const moving = animate && lastMove && sq === landed;
        const { arrive, style } = moving ? arrival(lastMove, i, flipped) : { arrive: '', style: '' };
        const fallen = G && G.result && G.result.reason === 'checkmate' && sq === checkSq ? ' fallen' : '';
        piece = `<span class="pw${arrive}${fallen}"${style}>${pieceSvg(p)}</span>`;
      }
      const label = squareName(sq) + (p ? `, ${NAMES[colorOf(p)].toLowerCase()} ${PIECE_NAMES[p.toLowerCase()]}` : '');
      cells.push(`<div class="${classes.join(' ')}" data-sq="${sq}" role="gridcell" aria-label="${label}">${coords}${piece}</div>`);
    }
    $('cboard').innerHTML = cells.join('');
    if (shownFlipped !== null && shownFlipped !== flipped) turnBoard($('cboard'), $('cboard').querySelectorAll('.pw svg, .co'), 180, animate ? ARRIVE_MS : 0);
    shownFlipped = flipped;
    root.querySelectorAll('[data-drop]').forEach(b => b.classList.toggle('sel', b.dataset.drop === selected));
    animate = false;
  }

  function capturedBy(side) {
    const enemy = opponent(side);
    const counts = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    pos.board.forEach(p => {
      if (p && colorOf(p) === enemy && p.toLowerCase() !== 'k') counts[p.toLowerCase()] += 1;
    });
    const taken = [];
    for (const kind of ['q', 'r', 'b', 'n', 'p']) {
      const missing = Math.max(START_COUNT[kind] - counts[kind], 0);
      for (let k = 0; k < missing; k++) taken.push(enemy === 'w' ? kind.toUpperCase() : kind);
    }
    return taken;
  }

  function material(side) {
    return pos.board.reduce((sum, p) => sum + (p && colorOf(p) === side ? VALUES[p.toLowerCase()] : 0), 0);
  }

  function capsHtml(side) {
    const taken = capturedBy(side);
    const lead = material(side) - material(opponent(side));
    const caps = taken.map(pieceSvg).join('') + (lead > 0 ? `<em>+${lead}</em>` : '');
    return `<span class="caps" aria-label="Captured ${taken.length} pieces">${caps}</span>`;
  }

  function pocketHtml(side) {
    const slots = [...DROPPABLE].map(kind => {
      const piece = side === 'w' ? kind.toUpperCase() : kind;
      const count = pos.pockets[piece];
      return `<button type="button" class="slot${piece === selected ? ' sel' : ''}" data-drop="${piece}" aria-label="${NAMES[side]} ${PIECE_NAMES[kind]}s to drop: ${count}"${count ? '' : ' disabled'}>${pieceSvg(piece)}${count > 1 ? `<i>${count}</i>` : ''}</button>`;
    });
    return `<span class="pocket">${slots.join('')}</span>`;
  }

  function barHtml(side) {
    const G = game();
    const clock = G.clock ? `<span class="clock${G.clock[side] < 30000 ? ' low' : ''}">${clockText(G.clock[side])}</span>` : '';
    const badge = badgeFor({ id: G.ids && G.ids[side], cpu: G.cpu && G.cpu[side] }, online);
    return `<span class="chip" style="--c:${DISCS[side]}" aria-hidden="true"></span><b class="pname">${esc(nameOf(side))}</b>${badge ? `<span class="badge">${badge}</span>` : ''}
      ${pos.pockets ? `${clock}${pocketHtml(side)}` : `${capsHtml(side)}${clock}`}`;
  }

  function renderBars() {
    const G = game();
    if (!G) {
      $('barTop').innerHTML = '';
      $('barBottom').innerHTML = '';
      return;
    }
    const bottom = bottomSide();
    const top = opponent(bottom);
    $('barTop').innerHTML = barHtml(top);
    $('barBottom').innerHTML = barHtml(bottom);
    $('barTop').classList.toggle('on', !G.result && pos.turn === top);
    $('barBottom').classList.toggle('on', !G.result && pos.turn === bottom);
  }

  const REASONS = {
    checkmate: 'Checkmate.',
    stalemate: 'Stalemate: no legal move, but not in check.',
    fifty: '50 moves each without a capture or pawn move.',
    repetition: 'The same position came up three times.',
    material: 'Neither side has enough pieces left to checkmate.',
    agreed: 'Both players agreed to a draw.',
    resign: 'resigned.',
    time: 'ran out of time.',
    timeDraw: 'Time ran out, but the other side cannot checkmate.'
  };

  function resultText(result) {
    if (!result.winner) return { title: 'Draw', text: REASONS[result.reason] };
    const winner = nameOf(result.winner);
    const loser = nameOf(opponent(result.winner));
    if (result.reason === 'resign') return { title: `${winner} wins!`, text: `${loser} ${REASONS.resign}` };
    if (result.reason === 'time') return { title: `${winner} wins!`, text: `${loser} ${REASONS.time}` };
    return { title: `${winner} wins!`, text: `Checkmate. ${winner} wins with ${NAMES[result.winner]}.` };
  }

  function renderStatus() {
    const G = game();
    const status = $('status');
    status.classList.remove('alert');
    if (!G) {
      $('stext').textContent = 'Set up a game to begin.';
      return;
    }
    if (G.result) {
      const { title, text } = resultText(G.result);
      $('stext').textContent = `${title} ${text}`;
      return;
    }
    const side = pos.turn;
    if (kingInCheck(pos, side)) {
      status.classList.add('alert');
      $('stext').textContent = `Check! ${nameOf(side)} (${NAMES[side]}) must get out of check.`;
    } else {
      $('stext').textContent = cpuToMove() ? `${asCpu(nameOf(side))} is thinking.` : `${nameOf(side)} to move (${NAMES[side]}).`;
    }
  }

  function renderMoves() {
    if (!sans.length) {
      $('moves').innerHTML = '<li class="none">No moves yet. White starts.</li>';
      return;
    }
    const rows = [];
    for (let i = 0; i < sans.length; i += 2) {
      const cur = k => (k === sans.length - 1 ? ' class="cur"' : '');
      rows.push(`<li><span class="n">${i / 2 + 1}.</span><span${cur(i)}>${sans[i]}</span><span${cur(i + 1)}>${sans[i + 1] || ''}</span></li>`);
    }
    $('moves').innerHTML = rows.join('');
    $('moves').scrollTop = $('moves').scrollHeight;
  }

  function gameTitle(G) {
    if (G && G.crazyhouse) return G.chess960 ? 'Crazyhouse 960' : 'Crazyhouse';
    return G && G.chess960 ? 'Chess 960' : 'Chess';
  }

  function render() {
    const G = game();
    root.querySelector('.bar h1').textContent = gameTitle(G);
    $('table').classList.toggle('pockets', !!pos.pockets);
    renderBoard();
    renderBars();
    renderStatus();
    renderMoves();
    $('undoBtn').disabled = !G || !G.moves.length;
    $('drawBtn').disabled = !G || !!G.result || !G.moves.length || (!online.device && cpuToMove());
    $('resignBtn').disabled = !G || !!G.result;
    $('flipBtn').disabled = !G;
    scheduleCpu();
    online.changed();
  }

  /* ---------- board input ---------- */

  function squareFromPoint(x, y) {
    const el = root.elementFromPoint(x, y);
    const cell = el && el.closest('.cell');
    return cell ? +cell.dataset.sq : -1;
  }

  function canPlay() {
    const G = game();
    if (online.device) return G && !G.result && sideOf(online.me) === pos.turn && $('promo').hidden;
    return G && !G.result && !anyOpen() && !cpuToMove();
  }

  function pickUp(e, from) {
    const size = $('cboard').firstElementChild.getBoundingClientRect().width;
    selected = from;
    drag = { from, x: e.clientX, y: e.clientY, started: false, size };
    e.currentTarget.setPointerCapture(e.pointerId);
    renderBoard();
  }

  function onPocketDown(e) {
    const slot = e.target.closest('[data-drop]');
    if (!slot || !canPlay()) return;
    const piece = slot.dataset.drop;
    if (colorOf(piece) !== pos.turn) return;
    if (selected === piece) {
      selected = -1;
      renderBoard();
      return;
    }
    pickUp(e, piece);
  }

  function onPointerDown(e) {
    if (!canPlay()) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;
    const sq = +cell.dataset.sq;
    if (legal.some(m => m.from === selected && m.to === sq)) {
      tryMove(selected, sq);
      return;
    }
    const p = pos.board[sq];
    if (p && colorOf(p) === pos.turn) {
      pickUp(e, sq);
    } else {
      selected = -1;
      renderBoard();
    }
  }

  function onPointerMove(e) {
    if (!drag) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.started = true;
      const ghost = document.createElement('div');
      ghost.className = 'dragged';
      ghost.id = 'ghost';
      ghost.style.width = drag.size + 'px';
      ghost.style.height = drag.size + 'px';
      ghost.innerHTML = pieceSvg(pos.board[drag.from] || drag.from);
      root.querySelector('.gamebody').appendChild(ghost);
      renderBoard();
    }
    const ghost = $('ghost');
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
  }

  function endDrag(e, drop) {
    if (!drag) return;
    const started = drag.started;
    const from = drag.from;
    drag = null;
    const ghost = $('ghost');
    if (ghost) ghost.remove();
    if (!started) return;
    const to = drop ? squareFromPoint(e.clientX, e.clientY) : -1;
    if (to >= 0 && to !== from && tryMove(from, to)) return;
    renderBoard();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'promo', 'over'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    lastTick = performance.now();
    scheduleCpu();
  }


  function ask(title, text, buttons) {
    $('askTitle').textContent = title;
    $('askText').textContent = text;
    $('askBtns').innerHTML = buttons.map((b, i) => `<button type="button" class="${b.primary ? 'primary' : 'ghostbtn'}" data-k="${i}">${esc(b.label)}</button>`).join('');
    $('askBtns').onclick = e => {
      const el = e.target.closest('[data-k]');
      if (!el) return;
      closeAll();
      const run = buttons[+el.dataset.k].run;
      if (run) run();
    };
    openOverlay('ask');
  }

  function showPromo() {
    const side = pos.turn;
    $('promoBtns').innerHTML = 'qrbn'.split('').map(kind => {
      const p = side === 'w' ? kind.toUpperCase() : kind;
      const label = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[kind];
      return `<button type="button" data-p="${p}" aria-label="${label}">${pieceSvg(p)}</button>`;
    }).join('');
    openOverlay('promo');
    $('promoBtns').querySelector('button').focus();
  }

  let setupDraft = null;

  function openSetup() {
    const st = S.setup;
    setupDraft = { names: { w: st.white, b: st.black }, clock: st.clock, cpu: { ...st.cpu }, level: st.level || 2 };
    $('autoFlip').checked = st.autoFlip;
    $('chess960').checked = st.chess960;
    $('crazyhouse').checked = st.crazyhouse;
    renderClockSeg();
    renderKinds();
    $('cancelSetup').hidden = !(S.game && !S.game.result);
    openOverlay('setup');
  }

  function sideName(side, seat, name) {
    return seatName({ name, cpu: setupDraft.cpu[side] }, seat);
  }

  function renderKinds() {
    $('rows').innerHTML = SIDES.map((side, i) => `<div class="prow" style="--c:${DISCS[side]}">
      <span class="disc" aria-hidden="true"></span>
      <label class="sr" for="${side}Name">${NAMES[side]}</label>
      <input id="${side}Name" data-side="${side}" maxlength="16" enterkeyhint="done" placeholder="${sideName(side, i, '')}" value="${esc(setupDraft.names[side])}">
      ${kindHtml(setupDraft.cpu[side], `data-side="${side}"`, { label: NAMES[side] })}
    </div>`).join('');
    $('levelField').hidden = !setupDraft.cpu.w && !setupDraft.cpu.b;
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === setupDraft.level)));
  }

  function renderClockSeg() {
    $('clockSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.min === setupDraft.clock)));
  }

  function showOver() {
    const G = game();
    if (!G || !G.result) return;
    const { title, text } = resultText(G.result);
    const { winner } = G.result;
    showResults(root, { title, text, colour: winner ? DISCS[winner] : '' });
    openOverlay('over');
    if (winner) moments.win(root.querySelector('.s-winner'), { colour: '#ffb81c' });
  }

  const toast = createToast($('toast'));
  /* ---------- saving ---------- */

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(S));
    } catch (e) {}
  }

  function isValid(data) {
    return data && data.setup && typeof data.setup === 'object';
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  function bindEvents() {
    const board = $('cboard');
    const bars = [$('barTop'), $('barBottom')];
    board.addEventListener('pointerdown', onPointerDown);
    bars.forEach(bar => bar.addEventListener('pointerdown', onPocketDown));
    [board, ...bars].forEach(area => {
      area.addEventListener('pointermove', onPointerMove);
      area.addEventListener('pointerup', e => endDrag(e, true));
      area.addEventListener('pointercancel', e => endDrag(e, false));
    });

    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (S.game) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (S.game && !S.game.result && S.game.moves.length) {
        ask('Start a new game?', 'The game in progress will end and its moves will be lost.', [
          { label: 'New game', primary: true, run: openSetup },
          { label: 'Keep playing' }
        ]);
      } else {
        openSetup();
      }
    });
    $('undoBtn').addEventListener('click', takeBack);
    $('flipBtn').addEventListener('click', () => {
      if (!S.game) return;
      S.game.flipped = !S.game.flipped;
      render();
      save();
    });
    $('drawBtn').addEventListener('click', () => {
      if (online.device) {
        online.send({ a: 'draw' });
        return;
      }
      const G = game();
      if (!G || G.result) return;
      const offerer = pos.turn;
      if (G.cpu && G.cpu[opponent(offerer)]) {
        const humanScore = scoreFor(pos, 2);
        if (humanScore > 150) {
          endGame(null, 'agreed');
        } else {
          toast(`${asCpu(nameOf(opponent(offerer)))} declines the draw`);
        }
        return;
      }
      ask('Offer a draw?', `${nameOf(offerer)} offers a draw. ${nameOf(opponent(offerer))}, do you accept?`, [
        { label: 'Accept draw', primary: true, run: () => endGame(null, 'agreed') },
        { label: 'Decline and keep playing', run: () => toast(`${nameOf(opponent(offerer))} declined the draw`) }
      ]);
    });
    $('resignBtn').addEventListener('click', () => {
      const G = game();
      if (!G || G.result) return;
      if (online.device) {
        ask('Resign the game?', 'The other side wins.', [{ label: 'Resign', run: () => online.send({ a: 'resign' }) }, { label: 'Keep playing', primary: true }]);
        return;
      }
      const humans = ['w', 'b'].filter(side => !(G.cpu && G.cpu[side]));
      const choices = humans.map(side => ({ label: `${nameOf(side)} resigns (${NAMES[side]})`, run: () => endGame(opponent(side), 'resign') }));
      ask('Resign the game?', humans.length > 1 ? 'Choose who is resigning. The other player wins.' : 'The other side wins.', [
        ...choices,
        { label: 'Keep playing', primary: true }
      ]);
    });
    $('promoBtns').addEventListener('click', e => {
      const b = e.target.closest('[data-p]');
      if (!b || !pendingPromo) return;
      const m = pendingPromo.find(o => o.promo === b.dataset.p);
      pendingPromo = null;
      closeAll();
      commit(m);
    });
    $('promoCancel').addEventListener('click', () => {
      pendingPromo = null;
      selected = -1;
      closeAll();
      renderBoard();
    });
    $('seeBoard').addEventListener('click', closeAll);
    $('rematch').addEventListener('click', () => {
      const G = game();
      startGame(G.black, G.white, G.clockMin, G.autoFlip, { w: G.cpu && G.cpu.b, b: G.cpu && G.cpu.w }, G.level, G);
      toast(`${G.black} now plays White`);
    });
    $('changePlayers').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('swapBtn').addEventListener('click', () => {
      setupDraft.names = { w: setupDraft.names.b, b: setupDraft.names.w };
      setupDraft.cpu = { w: setupDraft.cpu.b, b: setupDraft.cpu.w };
      renderKinds();
    });
    $('rows').addEventListener('input', e => {
      setupDraft.names[e.target.dataset.side] = e.target.value;
    });
    $('setupForm').addEventListener('click', e => {
      const kind = e.target.closest('[data-kind]');
      if (kind) {
        setupDraft.cpu[kind.dataset.side] = kind.dataset.kind === 'cpu';
        renderKinds();
      }
      const level = e.target.closest('[data-level]');
      if (level) {
        setupDraft.level = +level.dataset.level;
        renderKinds();
      }
    });
    $('clockSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-min]');
      if (!b) return;
      setupDraft.clock = +b.dataset.min;
      renderClockSeg();
    });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      const { names, cpu, clock, level } = setupDraft;
      const autoFlip = $('autoFlip').checked;
      const variants = { chess960: $('chess960').checked, crazyhouse: $('crazyhouse').checked };
      S.setup = { white: names.w.trim(), black: names.b.trim(), clock, autoFlip, ...variants, cpu: { ...cpu }, level };
      startGame(sideName('w', 0, names.w), sideName('b', 1, names.b), clock, autoFlip, cpu, level, variants);
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key !== 'Escape') return;
      if (!$('promo').hidden) $('promoCancel').click();
      else if (!$('rules').hidden) $('closeRules').click();
      else if (!$('ask').hidden || !$('over').hidden) closeAll();
      else if (selected !== -1) {
        selected = -1;
        renderBoard();
      }
    });
  }

  /* ---------- online ---------- */

  let drawOffer = null;

  function sideOf(id) {
    const G = game();
    if (!G || !G.ids) return null;
    return G.ids.w === id ? 'w' : G.ids.b === id ? 'b' : null;
  }

  online.adapter = {
    start(seats, options) {
      drawOffer = null;
      startGame(seats[0].name, seats[1].name, (options.rules && options.rules.clock) || 0, false, { w: seats[0].cpu, b: seats[1].cpu }, options.level, options.rules);
      S.game.ids = { w: seats[0].id, b: seats[1].id };
      save();
    },
    setCpu(id, cpu) {
      const side = sideOf(id);
      if (!side) return;
      game().cpu[side] = cpu;
      if (cpu && drawOffer) drawOffer = null;
      render();
      save();
    },
    view(id) {
      const G = game();
      if (!G) return null;
      const view = { status: $('stext').textContent, buttons: [] };
      const side = sideOf(id);
      if (!side) return view;
      view.me = { name: nameOf(side), color: side === 'w' ? '#fffaf0' : '#2b1d12', sub: NAMES[side] };
      const live = !G.result && !G.cpu[side];
      const myTurn = live && pos.turn === side && !thinking && !anyOpen();
      view.turn = myTurn;
      if (myTurn) view.prompt = kingInCheck(pos, side) ? 'Check! Get your king out of danger' : 'Your move';
      view.board = {
        kind: 'chess',
        squares: pos.board,
        flip: side === 'b',
        last: lastMove ? [lastMove.from, lastMove.to] : [],
        check: kingInCheck(pos, pos.turn) ? pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1,
        moves: myTurn ? legal.map(m => [m.from, m.to, m.promo ? 1 : 0]) : []
      };
      if (live) {
        view.buttons = [
          { label: 'Offer a draw', alt: true, off: !G.moves.length || drawOffer === side, act: { a: 'draw' } },
          { label: 'Resign', warn: true, confirm: 'Resign this game? The other side wins.', act: { a: 'resign' } }
        ];
        view.columns = 2;
      }
      if (live && drawOffer === opponent(side)) {
        view.ask = {
          title: 'Draw offered',
          text: `${nameOf(drawOffer)} offers a draw. Do you accept?`,
          buttons: [{ label: 'Accept draw', act: { a: 'drawAnswer', yes: true } }, { label: 'Keep playing', alt: true, act: { a: 'drawAnswer', yes: false } }]
        };
      }
      return view;
    },
    act(id, action) {
      const G = game();
      const side = sideOf(id);
      if (!G || G.result || !side || G.cpu[side]) return;
      if (action.a === 'move' && pos.turn === side && !thinking && !anyOpen()) {
        const options = legal.filter(m => m.from === action.from && m.to === action.to);
        const move = options.find(m => !m.promo || m.promo.toLowerCase() === action.promo) || null;
        if (!move) return;
        drawOffer = null;
        commit(move);
      }
      if (action.a === 'resign') {
        drawOffer = null;
        endGame(opponent(side), 'resign');
      }
      if (action.a === 'draw' && G.moves.length && !drawOffer) {
        if (G.cpu[opponent(side)]) {
          if (scoreFor(pos, 2) * (side === pos.turn ? 1 : -1) > 150) endGame(null, 'agreed');
          else online.event({ toast: `${asCpu(nameOf(opponent(side)))} declines the draw` });
          return;
        }
        drawOffer = side;
        online.event({ toast: `${nameOf(side)} offers a draw` });
        render();
      }
      if (action.a === 'drawAnswer' && drawOffer === opponent(side)) {
        drawOffer = null;
        if (action.yes) endGame(null, 'agreed');
        else {
          online.event({ toast: `${nameOf(side)} declined the draw` });
          render();
        }
      }
    }
  };

  online.adapter.options = [
    { key: 'chess960', label: 'Chess 960', sub: 'The back row starts shuffled', value: false },
    { key: 'crazyhouse', label: 'Crazyhouse', sub: 'Drop the pieces you capture', value: false },
    { key: 'clock', label: 'Clock', sub: 'Minutes each', choices: [['Off', 0], ['5 min', 5], ['10 min', 10], ['15 min', 15]], value: 0 }
  ];
  online.adapter.snapshot = () => ({ game: S.game });
  online.adapter.play = () => Promise.resolve();

  let answered = '';

  function showDrawOffer(offer) {
    if (!offer) {
      answered = '';
      return;
    }
    if (answered === offer.text || !$('ask').hidden) return;
    answered = offer.text;
    ask(offer.title, offer.text, offer.buttons.map((b, i) => ({ label: b.label, primary: !i, run: () => online.send(b.act) })));
  }

  online.adapter.apply = (state, view) => {
    const before = S.game;
    const played = before ? before.moves.length : 0;
    S.game = state.game;
    if (!S.game) return;
    const moved = S.game.moves.length !== played || !before;
    if (moved) {
      rebuild();
      selected = -1;
    }
    animate = !REDUCED && S.game.moves.length === played + 1;
    if (!S.game.result && !$('over').hidden) overlays.hideAll();
    if (!moved && !S.game.result) {
      renderBars();
    } else {
      render();
    }
    if (animate || (moved && S.game.moves.length === played + 1)) feel(lastMove);
    showDrawOffer(view && view.ask);
    if (S.game.result && !(before && before.result)) setTimeout(showOver, REDUCED ? 0 : 1500);
  };

  /* ---------- boot ---------- */

  function start(data) {
    let loaded = isValid(data) ? data : null;
    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (e) {}
    }
    if (isValid(loaded)) S = { ...defaultState(), ...loaded, setup: { ...defaultState().setup, ...loaded.setup } };
    S.setup.cpu = { w: false, b: false, ...S.setup.cpu };

    bindEvents();
    if (online.device) {
      S.game = null;
    }
    if (online.device) {
      setInterval(tick, 200);
      return;
    }

    if (S.game) {
      try {
        rebuild();
        render();
        if (S.game.result) showOver();
      } catch (e) {
        S.game = null;
      }
    }
    if (!S.game) {
      render();
      openSetup();
    }
    setInterval(tick, 200);
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
