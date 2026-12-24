import { cpuPace } from '../shared/pace.js';
import { REDUCED, asCpu, esc, ordinal } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { turnBoard } from '../shared/turn.js';
import { pieceArt } from '../shared/chesspieces.js';
import { showResults } from '../shared/results.js';
import { PALETTE, bindSeats, seatRowsHtml, seatedPlayers } from '../shared/seats.js';
import { GRID, QUEEN, WALL, cellAt, colOf, inCheck, kindOf, kingCell, legalMoves, ownerOf, play, ranking, replay, resign, rowOf, startPosition } from './engine.js';
import { chooseMove } from './ai.js';

const ARRIVE_MS = 260;

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'partychess-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const ART = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
  const PIECE_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const OUT_LABELS = { checkmate: 'Checkmated', captured: 'King captured', stuck: 'No legal move', resigned: 'Resigned' };
  const DRAW_REASONS = {
    stalemate: 'Stalemate: no legal move, but not in check.',
    material: 'Nobody has enough pieces left to checkmate.',
    repetition: 'The same position came up three times.',
    fifty: '50 rounds without a capture or pawn move.'
  };
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    const colors = [0, 3, 2, 1];
    return {
      setup: { count: 4, level: 2, players: colors.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      sound: true,
      game: null
    };
  }

  let S = defaultState();
  let legal = [];
  let selected = -1;
  let arrived = null;
  let thinking = false;
  let cpuTimer = 0;

  const game = () => S.game;
  const current = () => S.game.players[S.game.pos.turn];
  const colorOf = player => PALETTE[S.game.players[player].color];
  const nameOf = player => S.game.players[player].name;
  const seatOf = id => (S.game ? S.game.players.findIndex(p => p.id === id) : -1);

  /* ---------- sound ---------- */

  const sounds = createSounds(() => S.sound && !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- game flow ---------- */

  function setPosition(pos) {
    const G = game();
    G.pos = pos;
    G.over = !!pos.result;
    legal = G.over ? [] : legalMoves(pos);
    selected = -1;
    arrived = null;
  }

  function startGame(players, level) {
    clearTimeout(cpuTimer);
    S.game = { players, level, moves: [], last: players.map(() => null), turned: 0, over: false, pos: null };
    setPosition(startPosition(players.length));
    closeAll();
    render();
    save();
  }

  function commit(move) {
    if (online.device) {
      selected = -1;
      online.send({ a: 'move', from: move.from, to: move.to });
      renderBoard();
      return;
    }
    const G = game();
    const before = G.pos;
    sounds.wake();
    G.moves.push({ from: move.from, to: move.to });
    G.last[before.turn] = { from: move.from, to: move.to };
    setPosition(play(before, move));
    arrived = REDUCED ? null : move;
    announce(before, move);
    finishTurn();
    feel(before, move);
  }

  function leaveGame(player) {
    const G = game();
    const before = G.pos;
    G.moves.push({ resign: player });
    setPosition(resign(before, player));
    announce(before, null);
    finishTurn();
    feel(before, null);
  }

  function feel(before, move) {
    sounds.play(move && before.board[move.to] ? 'capture' : 'piece');
  }

  function finishTurn() {
    render();
    save();
    if (game().over) setTimeout(showOver, REDUCED ? 0 : 1500);
  }

  function outText({ player, reason }) {
    if (reason === 'checkmate') return `${nameOf(player)} is checkmated and out.`;
    if (reason === 'captured') return `${nameOf(player)}'s king is captured. They are out.`;
    if (reason === 'stuck') return `${nameOf(player)} has no legal move and is out.`;
    return `${nameOf(player)} resigned.`;
  }

  function announce(before, move) {
    const { pos, players } = game();
    const fallen = pos.out.slice(before.out.length);
    for (const loss of fallen) {
      online.event({ big: loss.reason === 'checkmate' ? 'CHECKMATE!' : 'OUT!', text: outText(loss), color: colorOf(loss.player).c, ids: [players[loss.player].id] });
    }
    if (pos.result) {
      announceResult(pos.result);
      return;
    }
    if (fallen.length) return;
    if (inCheck(pos, pos.turn)) {
      online.event({ big: 'CHECK!', text: `${nameOf(pos.turn)} is in check`, color: colorOf(pos.turn).c, ids: [current().id] });
      return;
    }
    if (move && kindOf(move.capture) === QUEEN && before.alive[ownerOf(move.capture)]) {
      const victim = ownerOf(move.capture);
      online.event({ big: 'QUEEN TAKEN!', mood: 'bad', text: `${nameOf(before.turn)} captures ${nameOf(victim)}'s queen`, color: colorOf(before.turn).c, ids: [players[victim].id] });
    }
  }

  function announceResult(result) {
    if (result.winner < 0) {
      online.event({ big: 'DRAW!', text: DRAW_REASONS[result.reason], color: '#8b45c7', ids: [] });
      return;
    }
    online.event({ big: 'WINNER!', text: resultTitle(result), color: colorOf(result.winner).c, ids: [game().players[result.winner].id], win: true });
  }

  function resultTitle(result) {
    return result.winner < 0 ? 'Draw' : `${nameOf(result.winner)} wins!`;
  }

  function lastMoves(moves, positions) {
    const last = game().players.map(() => null);
    moves.forEach((move, i) => {
      if (!('resign' in move)) last[positions[i].turn] = { from: move.from, to: move.to };
    });
    return last;
  }

  function takeBack() {
    const G = game();
    if (!G || !G.moves.length) return;
    clearTimeout(cpuTimer);
    const positions = replay(G.players.length, G.moves);
    const noPeople = G.players.every(p => p.cpu);
    let keep = G.moves.length - 1;
    while (keep > 0 && !noPeople && G.players[positions[keep].turn].cpu) keep -= 1;
    G.moves = G.moves.slice(0, keep);
    G.last = lastMoves(G.moves, positions);
    setPosition(positions[keep]);
    render();
    save();
  }

  /* ---------- computer turns ---------- */

  const cpuToMove = () => !!game() && !game().over && current().cpu;

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (online.device || !ctx.active() || !cpuToMove() || anyOpen() || thinking) return;
    cpuTimer = setTimeout(cpuMove, (REDUCED ? 100 : 450) * cpuPace());
  }

  function cpuMove() {
    if (!ctx.active() || !cpuToMove() || anyOpen()) return;
    const pos = game().pos;
    thinking = true;
    const move = chooseMove(pos, game().level);
    thinking = false;
    commit(move);
  }

  /* ---------- rendering ---------- */

  function viewSide() {
    const G = game();
    if (!G) return 0;
    if (online.device) return G.pos.sides[Math.max(seatOf(online.me), 0)];
    const people = G.players.map((p, i) => i).filter(i => !G.players[i].cpu);
    const home = people.length === 1 ? G.pos.sides[people[0]] : 0;
    return (home + G.turned) % 4;
  }

  function pieceSvg(piece) {
    const owner = ownerOf(piece);
    const color = game().pos.alive[owner] ? colorOf(owner) : { c: '#a39a8d', d: '#6f675c' };
    return `<svg viewBox="0 0 45 45" class="pc" style="--c:${color.c};--d:${color.d}" aria-hidden="true">${pieceArt(ART[kindOf(piece)])}</svg>`;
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
      const badge = badgeFor(p, online);
      return `<section class="${classes}" style="grid-area:p${i};--c:${color.c}"><span class="chip"></span><b class="pname">${esc(p.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="sub">${seatNote(i)}</span></span></section>`;
    }).join('');
  }

  function statusText() {
    const { pos, over } = game();
    if (over) return pos.result.winner < 0 ? `Draw. ${DRAW_REASONS[pos.result.reason]}` : resultTitle(pos.result);
    const checked = inCheck(pos, pos.turn);
    if (current().cpu) return `${asCpu(nameOf(pos.turn))} is thinking.`;
    if (checked) return `Check! ${nameOf(pos.turn)} must save the king.`;
    return `${nameOf(pos.turn)} to move.`;
  }

  function renderStatus() {
    const G = game();
    if (!G) {
      $('stext').textContent = 'Set up a game to begin.';
      return;
    }
    $('stext').textContent = statusText();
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
    $('resignBtn').disabled = !G || G.over || (online.device ? !stillIn(seatOf(online.me)) : cpuToMove());
    scheduleCpu();
    online.changed();
  }

  /* ---------- board input ---------- */

  function canPlay() {
    const G = game();
    if (!G || G.over || current().cpu) return false;
    if (online.device) return current().id === online.me;
    return !anyOpen();
  }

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
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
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
    $('cancelSetup').hidden = !(S.game && !S.game.over);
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
      title: resultTitle(result),
      text: result.winner < 0 ? DRAW_REASONS[result.reason] : 'The last king standing.',
      colour: result.winner < 0 ? '' : colorOf(result.winner).c,
      rows
    });
    openOverlay('over');
    if (result.winner >= 0) moments.win(root.querySelector('.s-winner'), { colour: colorOf(result.winner).c });
  }

  function renderSound() {
    $('soundBtn').setAttribute('aria-pressed', String(S.sound));
    $('soundLbl').textContent = S.sound ? 'Sound on' : 'Sound off';
    $('waves').toggleAttribute('hidden', !S.sound);
    $('mute').toggleAttribute('hidden', S.sound);
  }

  /* ---------- saving ---------- */

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(S));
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
      if (S.game) closeAll();
      else openSetup();
    });
    $('soundBtn').addEventListener('click', () => {
      S.sound = !S.sound;
      renderSound();
      sounds.wake();
      save();
    });
    $('newBtn').addEventListener('click', () => {
      const G = game();
      if (G && !G.over && G.moves.length) ask('Start a new game?', 'The game in progress will end.', 'New game', openSetup);
      else openSetup();
    });
    $('undoBtn').addEventListener('click', takeBack);
    $('flipBtn').addEventListener('click', () => {
      game().turned = (game().turned + 1) % 4;
      render();
      save();
    });
    $('resignBtn').addEventListener('click', () => {
      const player = online.device ? seatOf(online.me) : game().pos.turn;
      ask(`${nameOf(player)} resigns?`, 'Their pieces stay on the board as grey blockers. Everyone else plays on.', 'Resign', () => (online.device ? online.send({ a: 'resign' }) : leaveGame(player)));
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

  /* ---------- online ---------- */

  online.adapter = {
    start(seats, options) {
      const colors = defaultState().setup.players.map(p => p.color);
      startGame(seats.map((seat, i) => ({ id: seat.id, name: seat.name, cpu: seat.cpu, color: colors[i] })), options.level);
    },
    setCpu(id, cpu) {
      const player = seatOf(id);
      if (player < 0) return;
      game().players[player].cpu = cpu;
      render();
      save();
    },
    view(id) {
      const G = game();
      if (!G) return null;
      const view = { status: $('stext').textContent, buttons: [] };
      const player = seatOf(id);
      if (player < 0) return view;
      view.me = { name: nameOf(player), color: colorOf(player).c, sub: seatNote(player) };
      const live = !G.over && G.pos.alive[player] && !G.players[player].cpu;
      view.turn = live && G.pos.turn === player;
      if (view.turn) view.prompt = inCheck(G.pos, player) ? 'Check! Get your king out of danger' : 'Your move';
      if (live) view.buttons = [{ label: 'Resign', warn: true, confirm: 'Resign this game? Everyone else plays on.', act: { a: 'resign' } }];
      return view;
    },
    act(id, action) {
      const G = game();
      const player = seatOf(id);
      if (!G || G.over || player < 0 || !G.pos.alive[player] || G.players[player].cpu) return;
      if (action.a === 'resign') leaveGame(player);
      if (action.a !== 'move' || G.pos.turn !== player) return;
      const move = legal.find(m => m.from === action.from && m.to === action.to);
      if (move) commit(move);
    },
    snapshot: () => ({ game: S.game }),
    play: () => Promise.resolve(),
    apply(state) {
      const before = S.game;
      S.game = state.game;
      if (!S.game) return;
      const moved = !before || S.game.moves.length !== before.moves.length;
      const last = S.game.moves[S.game.moves.length - 1];
      const next = before && S.game.moves.length === before.moves.length + 1;
      const step = next && !('resign' in last) ? last : null;
      if (!S.game.over && !$('over').hidden) overlays.hideAll();
      if (moved) setPosition(S.game.pos);
      arrived = REDUCED ? null : step;
      render();
      if (next) feel(before.pos, step);
      if (S.game.over && !(before && before.over)) setTimeout(showOver, REDUCED ? 0 : 1500);
    }
  };

  /* ---------- boot ---------- */

  ctx.boot = () => {
    load();
    bindSetup();
    bindEvents();
    if (online.device) {
      S.sound = online.loud;
      S.game = null;
    }
    renderSound();
    if (online.device) return;
    if (S.game) setPosition(S.game.pos);
    render();
    if (!S.game) openSetup();
    else if (S.game.over) showOver();
  };
  ctx.resume = () => render();
}
