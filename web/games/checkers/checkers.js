import { cpuPace } from '../shared/pace.js';
import { REDUCED, asCpu, esc } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { INK, PAPER, badgeFor, stampOn } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { CELLS, NEIGHBORS, POINT_CELLS, SEATS, allMoves, destinations, hasWon, homeCount, remaining } from './board.js';
import { bestMove } from './ai.js';

export function mount(root, ctx) {
  const COLORS = ['red', 'green', 'yellow', 'blue', 'purple', 'orange'];
  const META = {
    red:    { label: 'Red',    c: '#e03a3e', d: '#a51f25', on: '#ffffff' },
    green:  { label: 'Green',  c: '#1e9e57', d: '#0f6b39', on: '#ffffff' },
    yellow: { label: 'Yellow', c: '#f5b800', d: '#b07f00', on: '#2b1d00' },
    blue:   { label: 'Blue',   c: '#2563e0', d: '#163f9c', on: '#ffffff' },
    purple: { label: 'Purple', c: '#8b45c7', d: '#5a2486', on: '#ffffff' },
    orange: { label: 'Orange', c: '#f0781e', d: '#a84a08', on: '#ffffff' }
  };
  const online = ctx.online || { active: false, changed() {}, event() {}, move() {}, hold() {} };
  const STORE_KEY = 'checkers-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 2, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      sound: true,
      game: null
    };
  }

  let S = defaultState();
  let busy = false;
  let selected = -1;
  let targets = new Map();
  let mover = null;

  const game = () => S.game;
  const current = () => S.game.players[S.game.turn];

  /* ---------- sound ---------- */

  const sounds = createSounds(() => S.sound && !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- play ---------- */

  function startGame(players) {
    clearTimeout(cpuTimer);
    const seats = SEATS[players.length];
    const board = Array(CELLS.length).fill(-1);
    const list = players.map((p, i) => ({ ...p, start: seats[i], goal: (seats[i] + 3) % 6 }));
    list.forEach((p, i) => POINT_CELLS[p.start].forEach(cell => { board[cell] = i; }));
    S.game = { players: list, board, turn: 0, moves: 0, over: false, winner: -1, last: null, lastMove: {}, msg: '' };
    selected = -1;
    targets = new Map();
    busy = false;
    closeAll();
    render();
    save();
  }

  function canAct() {
    const player = current();
    if (online.device) return player.id === online.me && !player.cpu;
    return !player.cpu;
  }

  function slide(a, b, jumps) {
    const duration = jumps ? 170 : 200;
    const lift = jumps ? 0.9 : 0.35;
    const start = performance.now();
    return new Promise(resolve => {
      const frame = now => {
        const t = Math.min((now - start) / duration, 1);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        mover.x = a.px + (b.px - a.px) * ease;
        mover.y = a.py + (b.py - a.py) * ease - Math.sin(Math.PI * t) * lift;
        moveMover();
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      if (REDUCED || document.hidden) resolve();
      else requestAnimationFrame(frame);
    });
  }

  const jumpsIn = ({ from, to, path }) => (path.length > 2 || !NEIGHBORS[from].includes(to) ? path.length - 1 : 0);

  async function showHop(hop) {
    const G = game();
    const { from, to, path } = hop;
    const owner = G.board[from];
    G.board[from] = -1;
    mover = { p: owner, x: CELLS[from].px, y: CELLS[from].py };
    render();
    for (let k = 1; k < path.length; k++) {
      await slide(CELLS[path[k - 1]], CELLS[path[k]], jumpsIn(hop));
      sounds.play('piece', 0.7);
    }
    mover = null;
    G.board[to] = owner;
    if (jumpsIn(hop) < 3) return;
    const at = (value, size) => `${(value / size + 0.5) * 100}%`;
    stampOn($('dock'), { style: { left: at(0, 1), top: at(0, 1) } }, `${jumpsIn(hop)} jumps!`);
    sounds.play('big');
  }

  async function makeMove(from, to, path) {
    if (online.device) {
      online.send({ a: 'move', from, to });
      selected = -1;
      targets = new Map();
      render();
      return;
    }
    const G = game();
    if (busy || !G || G.over) return;
    busy = true;
    selected = -1;
    targets = new Map();
    const p = G.turn;
    const hop = { t: 'hop', from, to, path };
    online.move(hop);
    online.hold(true);
    await showHop(hop);
    online.hold(false);
    if (game() !== G) return;
    G.last = { from, to, path };
    G.lastMove[p] = { from, to };
    G.moves += 1;
    const name = G.players[p].name;
    const jumps = jumpsIn(hop);
    if (hasWon(G, p)) {
      G.over = true;
      G.winner = p;
      G.msg = `${name} wins!`;
      online.event({ big: 'WINNER!', text: `${name} wins Chinese Checkers`, color: META[G.players[p].color].c, ids: [G.players[p].id], win: true });
      busy = false;
      render();
      save();
      setTimeout(showOver, REDUCED ? 0 : 500);
      return;
    }
    G.msg = jumps > 2 ? `${name} chained ${jumps} jumps!` : '';
    if (jumps > 2) online.event({ big: `${jumps} JUMPS!`, mood: 'good', text: `${name} chained ${jumps} jumps`, color: META[G.players[p].color].c, ids: [G.players[p].id] });
    nextTurn();
    busy = false;
    render();
    save();
  }

  function nextTurn() {
    const G = game();
    for (let k = 0; k < G.players.length; k++) {
      G.turn = (G.turn + 1) % G.players.length;
      if (allMoves(G.board, G.turn).length) return;
    }
  }

  function select(i) {
    const G = game();
    if (busy || !G || G.over || !canAct() || anyOpen()) return;
    if (targets.has(i)) {
      const path = targets.get(i);
      sounds.wake();
      makeMove(selected, i, path);
      return;
    }
    if (G.board[i] === G.turn && i !== selected) {
      selected = i;
      targets = destinations(G.board, i);
    } else {
      selected = -1;
      targets = new Map();
    }
    render();
  }

  /* ---------- computer turns ---------- */

  let cpuTimer = 0;

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (online.device || !ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen() || !current().cpu) return;
    cpuTimer = setTimeout(() => {
      const H = game();
      if (!H || H.over || busy || anyOpen() || !current().cpu) return;
      const move = bestMove(H, H.turn);
      if (move) makeMove(move.from, move.to, move.path);
    }, (REDUCED ? 250 : 550) * cpuPace());
  }

  /* ---------- rendering ---------- */

  function moveMover() {
    const el = $('mover');
    if (!el || !mover) return;
    el.setAttribute('transform', `translate(${mover.x.toFixed(3)} ${mover.y.toFixed(3)})`);
  }


  function render() {
    const G = game();
    const parts = [];
    const star = [];
    for (let k = 0; k < 6; k++) {
      const angle = -Math.PI / 2 + k * Math.PI / 3;
      star.push([Math.cos(angle) * 13.1, Math.sin(angle) * 13.1]);
      const inner = angle + Math.PI / 6;
      star.push([Math.cos(inner) * 7.6, Math.sin(inner) * 7.6]);
    }
    const outline = star.map(p => p.map(v => v.toFixed(2)).join(',')).join(' ');
    parts.push(`<clipPath id="inside"><polygon points="${outline}"/></clipPath><polygon points="${outline}" fill="${PAPER}"/>`);
    const tint = {};
    if (G) {
      G.players.forEach((p, i) => {
        tint[p.start] = { color: META[p.color].c, alpha: 0.3 };
        if (!(p.goal in tint)) tint[p.goal] = { color: META[p.color].c, alpha: 0.12 };
      });
      G.players.forEach(p => { tint[p.start] = { color: META[p.color].c, alpha: 0.3 }; });
    }
    CELLS.forEach((c, i) => {
      const t = tint[c.point];
      if (t) parts.push(`<circle cx="${c.px.toFixed(3)}" cy="${c.py.toFixed(3)}" r="1.02" fill="${t.color}" opacity="${t.alpha}" clip-path="url(#inside)"/>`);
    });
    parts.push(`<polygon points="${outline}" fill="none" stroke="${INK}" stroke-width=".3" stroke-linejoin="round"/>`);
    const lines = [];
    CELLS.forEach((c, i) => {
      for (const d of [0, 1, 2]) {
        const n = NEIGHBORS[i][d];
        if (n >= 0) lines.push(`M${c.px.toFixed(2)} ${c.py.toFixed(2)}L${CELLS[n].px.toFixed(2)} ${CELLS[n].py.toFixed(2)}`);
      }
    });
    parts.push(`<path d="${lines.join('')}" stroke="${INK}" stroke-opacity=".3" stroke-width=".07"/>`);
    const lastPath = G && G.last ? G.last.path : [];
    if (lastPath.length) {
      parts.push(`<polyline points="${lastPath.map(i => CELLS[i].px.toFixed(2) + ',' + CELLS[i].py.toFixed(2)).join(' ')}" fill="none" stroke="${INK}" stroke-opacity=".6" stroke-width=".18" stroke-dasharray=".35 .3" stroke-linecap="round"/>`);
    }
    CELLS.forEach((c, i) => {
      const owner = G ? G.board[i] : -1;
      const x = c.px.toFixed(3);
      const y = c.py.toFixed(3);
      parts.push(`<circle class="hole" data-i="${i}" cx="${x}" cy="${y}" r=".46" fill="#f3ead6" stroke="${INK}" stroke-width=".08"/>`);
      if (targets.has(i)) {
        parts.push(`<circle class="target" data-i="${i}" cx="${x}" cy="${y}" r=".56" fill="#ffb81c" stroke="${INK}" stroke-width=".12"/>`);
      }
      if (owner >= 0) {
        const color = G.players[owner].color;
        const lifted = i === selected ? `<circle cx="${x}" cy="${y}" r=".95" fill="#ffb81c" stroke="${INK}" stroke-width=".12"/>` : '';
        const mine = !G.over && owner === G.turn && canAct();
        parts.push(`${lifted}<circle class="marble" data-i="${i}" cx="${x}" cy="${y}" r=".68" fill="${META[color].c}" stroke="${INK}" stroke-width="${mine ? '.17' : '.1'}"/>`);
      }
    });
    if (mover && G) {
      const color = G.players[mover.p].color;
      parts.push(`<g id="mover" transform="translate(${mover.x.toFixed(3)} ${mover.y.toFixed(3)})"><circle r=".76" fill="${META[color].c}" stroke="${INK}" stroke-width=".17"/></g>`);
    }
    $('star').innerHTML = parts.join('');

    if (!G) {
      $('players').innerHTML = '';
      $('stext').textContent = 'Set up a game to begin.';
      return;
    }
    $('players').innerHTML = G.players.map((p, i) => {
      const badge = badgeFor(p, online);
      const on = !G.over && i === G.turn;
      return `<section class="player${on ? ' on' : ''}" style="--c:${META[p.color].c}"><span class="chip"></span><b class="pname">${esc(p.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="sub">${homeCount(G, i)} of 10 home</span></span></section>`;
    }).join('');
    const p = current();
    let text;
    if (G.over) text = `${G.players[G.winner].name} wins!`;
    else if (p.cpu) text = `${G.msg ? G.msg + ' ' : ''}${asCpu(p.name)} is moving.`;
    else if (!canAct()) text = `${G.msg ? G.msg + ' ' : ''}${p.name}\u2019s turn.`;
    else if (selected >= 0) text = targets.size ? 'Tap a glowing hole to move there.' : 'That marble is boxed in. Pick another.';
    else text = `${G.msg ? G.msg + ' ' : ''}${p.name}, pick a marble to move.`;
    $('stext').textContent = text;
    scheduleCpu();
    online.changed();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'over'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
  }


  function openSetup() {
    renderSetup();
    $('cancelSetup').hidden = !(S.game && !S.game.over);
    openOverlay('setup');
  }

  function renderSetup() {
    const st = S.setup;
    $('countSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === st.count)));
    const active = st.players.slice(0, st.count);
    $('rows').innerHTML = colourRowsHtml(active, COLORS, META);
  }

  function showOver() {
    const G = game();
    const ranked = G.players.map((p, i) => i).sort((a, b) => (b === G.winner) - (a === G.winner) || homeCount(G, b) - homeCount(G, a) || remaining(G, a) - remaining(G, b));
    const rows = ranked.map(pi => {
      const p = G.players[pi];
      return { name: p.name, colour: META[p.color].c, note: `${homeCount(G, pi)} of 10 home` };
    });
    showResults(root, { title: `${rows[0].name} wins!`, colour: rows[0].colour, rows });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: rows[0].colour });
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

  function isValid(data) {
    return data && data.setup && Array.isArray(data.setup.players);
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('star').addEventListener('click', e => {
      const el = e.target.closest('[data-i]');
      if (el) select(+el.dataset.i);
    });
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (S.game) closeAll(); else openSetup();
    });
    $('soundBtn').addEventListener('click', () => {
      S.sound = !S.sound;
      renderSound();
      sounds.wake();
      save();
    });
    $('newBtn').addEventListener('click', () => {
      if (S.game && !S.game.over && S.game.moves) openOverlay('ask'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(S.game.players.map(p => ({ name: p.name, color: p.color, cpu: p.cpu }))));
    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      startGame(seatedPlayers(S.setup));
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key !== 'Escape') return;
      if (!$('rules').hidden) $('closeRules').click();
      else if (!$('ask').hidden || !$('over').hidden) closeAll();
      else if (selected >= 0) {
        selected = -1;
        targets = new Map();
        render();
      }
    });
  }

  /* ---------- online ---------- */

  const ONLINE_GEOMETRY = CELLS.map(c => [Math.round(c.px * 100) / 100, Math.round(c.py * 100) / 100]);

  function onlineRotation(point) {
    const cells = POINT_CELLS[point];
    const x = cells.reduce((sum, i) => sum + CELLS[i].px, 0) / cells.length;
    const y = cells.reduce((sum, i) => sum + CELLS[i].py, 0) / cells.length;
    return Math.round(90 - Math.atan2(y, x) * 180 / Math.PI);
  }

  online.adapter = {
    start(seats) {
      const points = SEATS[seats.length];
      startGame(seats.map((seat, i) => ({ id: seat.id, name: seat.name, cpu: seat.cpu, color: COLORS[points[i]] })));
    },
    setCpu(id, cpu) {
      const player = S.game && S.game.players.find(p => p.id === id);
      if (!player) return;
      player.cpu = cpu;
      render();
      save();
    },
    view(id) {
      const G = game();
      if (!G) return null;
      const view = { status: $('stext').textContent, buttons: [] };
      const index = G.players.findIndex(p => p.id === id);
      if (index < 0) return view;
      const player = G.players[index];
      view.me = { name: player.name, color: META[player.color].c, sub: `${homeCount(G, index)} of 10 home` };
      const myTurn = !G.over && !busy && !player.cpu && G.turn === index;
      view.turn = myTurn;
      const moves = {};
      if (myTurn) {
        for (const move of allMoves(G.board, index)) (moves[move.from] = moves[move.from] || []).push(move.to);
        view.prompt = 'Tap a marble, then where it goes';
      }
      view.board = {
        kind: 'points',
        cells: ONLINE_GEOMETRY,
        owner: G.board,
        colors: G.players.map(p => META[p.color].c),
        mine: index,
        goal: POINT_CELLS[player.goal],
        rotate: onlineRotation(player.start),
        last: G.last ? [G.last.from, G.last.to] : [],
        moves
      };
      return view;
    },
    act(id, action) {
      const G = game();
      if (!G || G.over || busy || action.a !== 'move') return;
      const player = G.players[G.turn];
      if (player.id !== id || player.cpu || G.board[action.from] !== G.turn) return;
      const path = destinations(G.board, action.from).get(action.to);
      if (path) makeMove(action.from, action.to, path);
    }
  };

  online.adapter.snapshot = () => ({ game: S.game });

  online.adapter.play = async move => {
    if (S.game && move.t === 'hop') await showHop(move);
  };

  online.adapter.apply = state => {
    const before = S.game;
    S.game = state.game;
    if (!S.game) return;
    if (!before || S.game.moves !== before.moves) {
      selected = -1;
      targets = new Map();
    }
    if (!S.game.over && !$('over').hidden) overlays.hideAll();
    const me = S.game.players.find(p => p.id === online.me);
    $('star').style.transform = me ? `rotate(${onlineRotation(me.start)}deg)` : '';
    render();
    if (S.game.over && !(before && before.over)) setTimeout(showOver, REDUCED ? 0 : 500);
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
    if (isValid(loaded)) S = { ...defaultState(), ...loaded };

    bindEvents();
    if (online.device) {
      S.sound = online.loud;
      S.game = null;
    }
    renderSound();
    if (online.device) return;

    if (S.game) {
      render();
      if (S.game.over) showOver();
    } else {
      render();
      openSetup();
    }
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
