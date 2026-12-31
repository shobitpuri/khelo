import { REDUCED, esc, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor, stampOn } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { kindHtml, seatName } from '../shared/seats.js';
import { turnBoard } from '../shared/turn.js';
import { PIECE_VIEW, pieceArt } from '../shared/chesspieces.js';
import { ARRIVE_MS, NAMES, agree, engine, nameOf, resign, resultText, statusOf } from './engine.js';
import { DROPPABLE, FILES, START_COUNT, VALUES, colorOf, kingInCheck, legalMoves, opponent, squareName, startPosition } from './rules.js';

const CLOCK_MS = 250;

export function mount(root, ctx) {
  /* ---------- pieces ---------- */

  function pieceSvg(p) {
    const kind = p.toLowerCase();
    const side = colorOf(p);
    return `<svg viewBox="${PIECE_VIEW}" class="pc ${side}" aria-hidden="true">${pieceArt(kind)}</svg>`;
  }

  /* ---------- app state ---------- */

  const { table } = ctx;
  const STORE_KEY = 'chess-v1';
  const SIDES = ['w', 'b'];
  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const DISCS = { w: '#fffaf0', b: '#2b1d12' };
  const $ = id => root.getElementById(id);

  function defaultState() {
    return { setup: { white: '', black: '', clock: 0, autoFlip: false, chess960: false, crazyhouse: false, cpu: { w: false, b: true }, level: 2 }, game: null };
  }

  let S = defaultState();
  let pos = startPosition();
  let legal = legalMoves(pos);
  let lastMove = null;
  let flipped = false;
  let selected = -1;
  let animate = false;
  let drag = null;
  let pendingPromo = null;

  const game = () => table.game;
  const playerOf = side => game().players[side === 'w' ? 0 : 1];
  const isCpu = side => !!playerOf(side).cpu;
  const people = () => SIDES.filter(side => !isCpu(side));
  const mySide = () => SIDES[table.seat()] || '';

  /* ---------- sound ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- game flow ---------- */

  function follow(G) {
    pos = G.pos;
    legal = G.result ? [] : legalMoves(pos);
    lastMove = G.lastMove;
  }

  function startGame(players, level, rules) {
    flipped = false;
    closeAll();
    table.start({ players, level, rules });
  }

  function commit(m) {
    selected = -1;
    sounds.wake();
    table.act({ a: 'move', from: m.from, to: m.to, promo: m.promo || null });
  }

  /* One move, the same on every screen. */
  async function play(step, G) {
    if (step.t !== 'move') return;
    Object.assign(G, step.set);
    follow(G);
    selected = -1;
    animate = !REDUCED;
    render();
    sounds.play(step.capture ? 'capture' : 'piece');
    await sleep(REDUCED ? 0 : step.ms);
  }

  function show(G, before) {
    const moved = !before || before.moves.length !== G.moves.length;
    follow(G);
    if (moved) selected = -1;
    if (!G.result && !$('over').hidden) overlays.hideAll();
    render();
    showDrawOffer(G);
    if (G.result && !(before && before.result)) showResult(before);
  }

  function showResult(before) {
    const mated = game().result.reason === 'checkmate';
    if (before && mated) stampMate();
    setTimeout(showOver, REDUCED || !before ? 0 : mated ? 1500 : 600);
  }

  function kingSpot() {
    const king = $('cboard').querySelector('.cell.check');
    if (!king) return null;
    const i = [...$('cboard').children].indexOf(king);
    return { style: { left: `${(i % 8 + 0.5) * 12.5}%`, top: `${(Math.floor(i / 8) + 0.5) * 12.5}%` } };
  }

  function stampMate() {
    const king = kingSpot();
    if (!king) return;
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
    if (!table.busy()) table.edit(engine.undo);
  }

  const cpuToMove = () => !!game() && isCpu(pos.turn);

  /* ---------- clock ---------- */

  function timeLeft(side) {
    const { clock, timer } = game();
    if (!timer || side !== pos.turn) return clock[side];
    return Math.max(0, timer.until - table.clock());
  }

  function tick() {
    if (ctx.active() && game() && game().timer && !anyOpen()) renderBars();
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
    if (table.device) return mySide() || 'w';
    let side = 'w';
    if (G && people().length === 1) [side] = people();
    else if (G && G.rules.autoFlip && !G.result) side = pos.turn;
    return flipped ? opponent(side) : side;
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
    const left = G.clock ? timeLeft(side) : 0;
    const clock = G.clock ? `<span class="clock${left < 30000 ? ' low' : ''}">${clockText(left)}</span>` : '';
    const badge = badgeFor(playerOf(side), table);
    return `<span class="chip" style="--c:${DISCS[side]}" aria-hidden="true"></span><b class="pname">${esc(playerOf(side).name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}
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

  function renderStatus() {
    const G = game();
    $('status').classList.toggle('alert', !!G && !G.result && kingInCheck(pos, pos.turn));
    $('stext').textContent = G ? statusOf(G) : 'Set up a game to begin.';
  }

  function renderMoves() {
    const sans = game() ? game().sans : [];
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
    const { chess960, crazyhouse } = G ? G.rules : {};
    if (crazyhouse) return chess960 ? 'Crazyhouse 960' : 'Crazyhouse';
    return chess960 ? 'Chess 960' : 'Chess';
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
    $('drawBtn').disabled = !G || !!G.result || !G.moves.length || (!table.device && cpuToMove());
    $('resignBtn').disabled = !G || !!G.result || (table.device && !mySide());
    $('flipBtn').disabled = !G;
  }

  /* ---------- board input ---------- */

  function squareFromPoint(x, y) {
    const el = root.elementFromPoint(x, y);
    const cell = el && el.closest('.cell');
    return cell ? +cell.dataset.sq : -1;
  }

  const canPlay = () => !!game() && !game().result && !anyOpen() && table.seat() === SIDES.indexOf(pos.turn) && !cpuToMove();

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
  const openOverlay = id => {
    table.pause();
    overlays.open(id);
  };
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    table.resume();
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
    $('cancelSetup').hidden = !(game() && !game().result);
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
    const { title, text } = resultText(G);
    const { winner } = G.result;
    showResults(root, { title, text, colour: winner ? DISCS[winner] : '' });
    openOverlay('over');
    if (winner) moments.win(root.querySelector('.s-winner'), { colour: 'var(--gold)' });
  }

  const toast = createToast($('toast'));

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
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
      if (game()) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().result && game().moves.length) {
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
      if (!game()) return;
      flipped = !flipped;
      render();
    });
    $('drawBtn').addEventListener('click', askDraw);
    $('resignBtn').addEventListener('click', askResign);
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
      const { players: [white, black], level, rules } = game();
      startGame([black, white], level, rules);
      toast(`${black.name} now plays White`);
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
      const players = SIDES.map((side, i) => ({ name: sideName(side, i, names[side]), cpu: cpu[side] }));
      startGame(players, level, { ...variants, clock, autoFlip });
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

  /* ---------- draws and resigning ---------- */

  const twoAtOneScreen = () => !table.device && people().length === 2;

  function askDraw() {
    if (!twoAtOneScreen()) {
      table.act({ a: 'draw' });
      return;
    }
    const other = nameOf(game(), opponent(pos.turn));
    ask('Offer a draw?', `${nameOf(game(), pos.turn)} offers a draw. ${other}, do you accept?`, [
      { label: 'Accept draw', primary: true, run: () => table.edit(agree) },
      { label: 'Decline and keep playing', run: () => toast(`${other} declined the draw`) }
    ]);
  }

  function askResign() {
    const keep = { label: 'Keep playing', primary: true };
    if (!twoAtOneScreen()) {
      ask('Resign the game?', 'The other side wins.', [{ label: 'Resign', run: () => table.act({ a: 'resign' }) }, keep]);
      return;
    }
    const choices = SIDES.map(side => ({ label: `${nameOf(game(), side)} resigns (${NAMES[side]})`, run: () => table.edit((G, tools) => resign(G, side, tools)) }));
    ask('Resign the game?', 'Choose who is resigning. The other player wins.', [...choices, keep]);
  }

  let offered = '';

  /* The other player asks for a draw: answer it, or it goes away by itself. */
  function showDrawOffer({ offer }) {
    const mine = table.device && offer && offer === opponent(mySide());
    const now = mine ? offer : '';
    if (now === offered) return;
    offered = now;
    if (!now) {
      if (!$('ask').hidden) closeAll();
      return;
    }
    const answer = yes => () => table.act({ a: 'answer', yes });
    ask('Draw offered', `${nameOf(game(), offer)} offers a draw. Do you accept?`, [
      { label: 'Accept draw', primary: true, run: answer(true) },
      { label: 'Keep playing', run: answer(false) }
    ]);
  }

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
    setInterval(tick, CLOCK_MS);
    table.attach({ play, show, save });
    render();
    if (table.kind !== 'here') return;
    if (!goOn()) openSetup();
  }

  /* A saved game goes on, unless an older version saved it. */
  function goOn() {
    if (!S.game || !S.game.at) return false;
    table.restore(S.game);
    if (!S.game.result) table.resume();
    return true;
  }

  ctx.setup = openSetup;
  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
