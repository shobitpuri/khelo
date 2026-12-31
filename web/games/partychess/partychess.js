import { REDUCED, esc, ordinal, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { turnBoard } from '../shared/turn.js';
import { PIECE_VIEW, pieceArt } from '../shared/chesspieces.js';
import { showResults } from '../shared/results.js';
import { bindSeats, seatRowsHtml, seatedPlayers } from '../shared/seats.js';
import { ARRIVE_MS, COLOURS, DRAW_REASONS, engine, resultTitle, statusOf, colorOf as colourIn, nameOf as nameIn } from './engine.js';
import { GRID, WALL, cellAt, colOf, inCheck, kindOf, kingCell, legalMoves, ownerOf, ranking, rowOf } from './rules.js';

export function mount(root, ctx) {
  const { table } = ctx;
  const STORE_KEY = 'partychess-v1';
  const ART = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
  const PIECE_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const OUT_LABELS = { checkmate: 'Checkmated', captured: 'King captured', stuck: 'No legal move', resigned: 'Resigned' };
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 4, level: 2, players: COLOURS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      game: null
    };
  }

  let S = defaultState();
  let legal = [];
  let selected = -1;
  let arrived = null;
  let turned = 0;

  const game = () => table.game;
  const current = () => game().players[game().pos.turn];
  const colorOf = player => colourIn(game(), player);
  const nameOf = player => nameIn(game(), player);

  /* ---------- sound ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- game flow ---------- */

  function follow(G) {
    legal = G.over ? [] : legalMoves(G.pos);
    selected = -1;
  }

  function startGame(players, level) {
    turned = 0;
    closeAll();
    table.start({ players, level });
  }

  function commit({ from, to }) {
    selected = -1;
    sounds.wake();
    table.act({ a: 'move', from, to });
  }

  /* One move, the same on every screen. */
  async function play(step, G) {
    if (step.t !== 'move') return;
    Object.assign(G, step.set);
    follow(G);
    arrived = REDUCED ? null : step.move;
    render();
    sounds.play(step.capture ? 'capture' : 'piece');
    await sleep(REDUCED ? 0 : step.ms);
  }

  function show(G, before) {
    if (!before || before.moves.length !== G.moves.length) follow(G);
    if (!G.over && !$('over').hidden) overlays.hideAll();
    render();
    if (G.over && !(before && before.over)) setTimeout(showOver, REDUCED || !before ? 0 : 1200);
  }

  function takeBack() {
    if (!table.busy()) table.edit(engine.undo);
  }

  /* ---------- rendering ---------- */

  function viewSide() {
    const G = game();
    if (!G) return 0;
    if (table.device) return G.pos.sides[Math.max(table.seat(), 0)];
    const people = G.players.map((p, i) => i).filter(i => !G.players[i].cpu);
    const home = people.length === 1 ? G.pos.sides[people[0]] : 0;
    return (home + turned) % 4;
  }

  function pieceSvg(piece) {
    const owner = ownerOf(piece);
    const color = game().pos.alive[owner] ? colorOf(owner) : { c: '#a39a8d', d: '#6f675c' };
    return `<svg viewBox="${PIECE_VIEW}" class="pc" style="--pc:${color.c};--pc-deep:${color.d}" aria-hidden="true">${pieceArt(ART[kindOf(piece)])}</svg>`;
  }

  function cellLabel(piece, row, col) {
    const square = `Row ${row + 1}, column ${col + 1}`;
    if (!piece) return square;
    const owner = game().pos.alive[ownerOf(piece)] ? nameOf(ownerOf(piece)) : 'out of play';
    return `${square}, ${PIECE_NAMES[kindOf(piece)]}, ${owner}`;
  }

  function cellsInView(side) {
    const cells = [];
    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) cells.push(cellAt(side, col, GRID - 1 - row));
    }
    return cells;
  }

  function slideStyle(cells, i) {
    const from = cells.indexOf(arrived.from);
    const dx = ((from % GRID) - (i % GRID)) * 100;
    const dy = (Math.floor(from / GRID) - Math.floor(i / GRID)) * 100;
    return ` style="--dx:${dx}%;--dy:${dy}%"`;
  }

  const quarterTurn = (from, to) => [0, -90, 180, 90][(to - from + 4) % 4];
  let shownSide = null;

  function renderBoard() {
    const G = game();
    const board = $('pboard');
    if (!G) {
      board.innerHTML = '';
      return;
    }
    const { pos } = G;
    const targets = new Map(legal.filter(m => m.from === selected).map(m => [m.to, m]));
    const inDanger = new Set(pos.alive.map((alive, p) => (alive && inCheck(pos, p) ? kingCell(pos, p) : -1)));
    const trail = new Map();
    G.last.forEach((move, player) => {
      if (!move || !pos.alive[player]) return;
      trail.set(move.from, colorOf(player).c);
      trail.set(move.to, colorOf(player).c);
    });
    const cells = cellsInView(viewSide());
    board.innerHTML = cells.map((cell, i) => {
      const piece = pos.board[cell];
      if (piece === WALL) return '<div class="void" aria-hidden="true"></div>';
      const row = rowOf(cell);
      const col = colOf(cell);
      const classes = ['cell', (row + col) % 2 ? 'd' : 'l'];
      if (trail.has(cell)) classes.push('last');
      if (cell === selected) classes.push('sel');
      if (inDanger.has(cell)) classes.push('check');
      if (targets.has(cell)) classes.push(targets.get(cell).capture ? 'ring' : 'dot');
      const slides = arrived && arrived.to === cell;
      const art = piece ? `<span class="pw${slides ? ' arrive' : ''}"${slides ? slideStyle(cells, i) : ''}>${pieceSvg(piece)}</span>` : '';
      const tint = trail.has(cell) ? ` style="--t:${trail.get(cell)}"` : '';
      return `<div class="${classes.join(' ')}"${tint} data-cell="${cell}" role="img" aria-label="${esc(cellLabel(piece, row, col))}">${art}</div>`;
    }).join('');
    const side = viewSide();
    if (shownSide !== null && shownSide !== side) turnBoard(board, board.querySelectorAll('.pw svg'), quarterTurn(shownSide, side), arrived ? ARRIVE_MS : 0);
    shownSide = side;
    arrived = null;
  }

  function seatNote(player) {
    const { pos } = game();
    const loss = pos.out.find(o => o.player === player);
    if (loss) return OUT_LABELS[loss.reason];
    if (inCheck(pos, player)) return 'In check';
    const pieces = pos.board.filter(piece => piece > 0 && ownerOf(piece) === player).length;
    return `${pieces} ${pieces === 1 ? 'piece' : 'pieces'} left`;
  }

  function renderPlayers() {
    const G = game();
    if (!G) {
      $('players').innerHTML = '';
      return;
    }
    $('players').innerHTML = G.players.map((p, i) => {
      const color = colorOf(i);
      const classes = ['player', !G.over && i === G.pos.turn ? 'on' : '', G.pos.alive[i] ? '' : 'gone'].join(' ');
      const badge = badgeFor(p, table);
      return `<section class="${classes}" style="grid-area:p${i};--c:${color.c}"><span class="chip"></span><b class="pname">${esc(p.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="sub">${seatNote(i)}</span></span></section>`;
    }).join('');
  }

  function renderStatus() {
    const G = game();
    if (!G) {
      $('stext').textContent = 'Set up a game to begin.';
      return;
    }
    $('stext').textContent = statusOf(G);
    $('status').classList.toggle('alert', !G.over && inCheck(G.pos, G.pos.turn));
  }

  const stillIn = player => player >= 0 && game().pos.alive[player] && !game().players[player].cpu;

  function render() {
    const G = game();
    renderBoard();
    renderPlayers();
    renderStatus();
    $('undoBtn').disabled = !G || !G.moves.length;
    $('flipBtn').disabled = !G;
    $('resignBtn').disabled = !G || G.over || (table.device ? !stillIn(table.seat()) : !!current().cpu);
  }

  /* ---------- board input ---------- */

  const canPlay = () => !!game() && !game().over && !anyOpen() && table.seat() === game().pos.turn && !current().cpu;

  function tapCell(cell) {
    if (!canPlay()) return;
    const { pos } = game();
    const move = legal.find(m => m.from === selected && m.to === cell);
    if (move) {
      commit(move);
      return;
    }
    const piece = pos.board[cell];
    const mine = piece > 0 && ownerOf(piece) === pos.turn;
    selected = mine && cell !== selected ? cell : -1;
    renderBoard();
  }

  /* ---------- overlays ---------- */

  const overlays = createOverlays($, ['setup', 'rules', 'ask', 'over']);
  const openOverlay = id => {
    table.pause();
    overlays.open(id);
  };
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    table.resume();
  }

  function ask(title, text, label, run) {
    $('askTitle').textContent = title;
    $('askText').textContent = text;
    $('askYes').textContent = label;
    $('askYes').onclick = () => {
      closeAll();
      run();
    };
    openOverlay('ask');
  }

  function renderSetup() {
    const { count, level, players } = S.setup;
    const seats = players.slice(0, count);
    $('countSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === count)));
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === level)));
    $('rows').innerHTML = seatRowsHtml(seats);
    $('levelField').hidden = !seats.some(p => p.cpu);
  }

  function openSetup() {
    renderSetup();
    $('cancelSetup').hidden = !(game() && !game().over);
    openOverlay('setup');
  }

  function placeText(player, place) {
    const { winner } = game().pos.result;
    return winner < 0 && game().pos.alive[player] ? 'Draw' : ordinal(place + 1);
  }

  function showOver() {
    const G = game();
    if (!G || !G.over) return;
    const { result } = G.pos;
    const rows = ranking(G.pos).map((player, place) => ({
      name: nameOf(player),
      colour: colorOf(player).c,
      note: G.pos.alive[player] ? '' : seatNote(player),
      place: placeText(player, place)
    }));
    showResults(root, {
      title: resultTitle(G, result),
      text: result.winner < 0 ? DRAW_REASONS[result.reason] : 'The last king standing.',
      colour: result.winner < 0 ? '' : colorOf(result.winner).c,
      rows
    });
    openOverlay('over');
    if (result.winner >= 0) moments.win(root.querySelector('.s-winner'), { colour: colorOf(result.winner).c });
  }

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
    } catch (e) {}
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (saved && saved.setup && Array.isArray(saved.setup.players)) S = { ...defaultState(), ...saved };
    } catch (e) {}
  }

  /* ---------- events ---------- */

  function bindSetup() {
    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-n]');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    $('levelSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-level]');
      if (!b) return;
      S.setup.level = +b.dataset.level;
      renderSetup();
      save();
    });
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      startGame(seatedPlayers(S.setup), S.setup.level);
    });
    $('cancelSetup').addEventListener('click', closeAll);
  }

  function bindEvents() {
    root.querySelectorAll('#homeBtn, [data-home]').forEach(b => b.addEventListener('click', () => ctx.home()));
    $('pboard').addEventListener('click', e => {
      const cell = e.target.closest('[data-cell]');
      if (cell) tapCell(+cell.dataset.cell);
    });
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (game()) closeAll();
      else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      const G = game();
      if (G && !G.over && G.moves.length) ask('Start a new game?', 'The game in progress will end.', 'New game', openSetup);
      else openSetup();
    });
    $('undoBtn').addEventListener('click', takeBack);
    $('flipBtn').addEventListener('click', () => {
      turned = (turned + 1) % 4;
      render();
    });
    $('resignBtn').addEventListener('click', () => {
      ask(`${nameOf(table.seat())} resigns?`, 'Their pieces stay on the board as grey blockers. Everyone else plays on.', 'Resign', () => table.act({ a: 'resign' }));
    });
    $('askNo').addEventListener('click', closeAll);
    $('seeBoard').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(game().players, game().level));
    document.addEventListener('keydown', e => {
      if (!ctx.active() || e.key !== 'Escape') return;
      if (!$('rules').hidden) $('closeRules').click();
      else if (!$('ask').hidden || !$('over').hidden) closeAll();
      else if (selected >= 0) tapCell(selected);
    });
  }

  /* ---------- boot ---------- */

  ctx.setup = openSetup;
  ctx.boot = () => {
    load();
    bindSetup();
    bindEvents();
    table.attach({ play, show, save });
    render();
    if (table.kind !== 'here') return;
    if (!goOn()) openSetup();
  };

  function goOn() {
    if (!S.game) return false;
    table.restore(S.game);
    if (!S.game.over) table.resume();
    return true;
  }

  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
