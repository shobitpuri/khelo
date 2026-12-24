import { cpuPace } from '../shared/pace.js';
import { REDUCED, esc, ordinal } from '../shared/util.js';
import { createSound } from '../shared/sound.js';
import { confetti as launchConfetti } from '../shared/confetti.js';
import { createOverlays } from '../shared/overlays.js';
import { CELLS, INDEX, NEIGHBORS, POINT_CELLS, SEATS, TIPS, allMoves, destinations, hasWon, homeCount, remaining } from './board.js';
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
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'checkers-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 2, players: COLORS.map(color => ({ name: '', color, cpu: false })) },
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

  const sound = createSound(() => S.sound);
  const wakeAudio = sound.wakeAudio;

  const tone = sound.tone;

  const sfx = {
    pick() { tone(520, 0.06, 'triangle', 0.06); },
    hop(k) { tone(420 + k * 70, 0.08, 'triangle', 0.08); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.12)); }
  };

  /* ---------- play ---------- */

  function startGame(players) {
    clearTimeout(cpuTimer);
    const seats = SEATS[players.length];
    const board = Array(CELLS.length).fill(-1);
    const list = players.map((p, i) => ({ ...p, start: seats[i], goal: (seats[i] + 3) % 6 }));
    list.forEach((p, i) => POINT_CELLS[p.start].forEach(cell => { board[cell] = i; }));
    S.game = { players: list, board, turn: 0, moves: 0, over: false, winner: -1, last: null, lastMove: {}, msg: '' };
    S.game.msg = `${list[0].name} goes first.`;
    selected = -1;
    targets = new Map();
    busy = false;
    closeAll();
    render();
    save();
  }

  async function makeMove(from, to, path) {
    if (online.mirror) {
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
    G.board[from] = -1;
    mover = { p, x: CELLS[from].px, y: CELLS[from].py };
    render();
    for (let k = 1; k < path.length; k++) {
      const a = CELLS[path[k - 1]];
      const b = CELLS[path[k]];
      sfx.hop(k);
      if (REDUCED) {
        mover.x = b.px;
        mover.y = b.py;
      } else {
        const duration = path.length > 2 ? 170 : 200;
        const start = performance.now();
        await new Promise(resolve => {
          const frame = now => {
            const t = Math.min((now - start) / duration, 1);
            const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            mover.x = a.px + (b.px - a.px) * ease;
            mover.y = a.py + (b.py - a.py) * ease - Math.sin(Math.PI * t) * (path.length > 2 || Math.abs(b.px - a.px) > 2 ? 0.9 : 0.35);
            moveMover();
            if (t < 1) requestAnimationFrame(frame);
            else resolve();
          };
          requestAnimationFrame(frame);
        });
      }
    }
    mover = null;
    G.board[to] = p;
    G.last = { from, to, path };
    G.lastMove[p] = { from, to };
    G.moves += 1;
    const name = G.players[p].name;
    const jumps = path.length > 2 || !NEIGHBORS[from].includes(to) ? path.length - 1 : 0;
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
    if (jumps > 2) online.event({ big: `${jumps} JUMPS!`, text: `${name} chained ${jumps} jumps`, color: META[G.players[p].color].c, ids: [G.players[p].id] });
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
    if (busy || !G || G.over || current().cpu || anyOpen()) return;
    if (online.mirror && current().id !== online.me) return;
    if (targets.has(i)) {
      const path = targets.get(i);
      wakeAudio();
      makeMove(selected, i, path);
      return;
    }
    if (G.board[i] === G.turn && i !== selected) {
      selected = i;
      targets = destinations(G.board, i);
      sfx.pick();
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
    if (!ctx.active()) return;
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
    const defs = COLORS.map(key => `<radialGradient id="g-${key}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".22" stop-color="${META[key].c}"/><stop offset="1" stop-color="${META[key].d}"/></radialGradient>`).join('');
    parts.push(`<defs>${defs}</defs>`);
    const outline = [];
    for (let k = 0; k < 6; k++) {
      const tip = TIPS[k];
      const tipCell = INDEX[tip[0] + ',' + tip[2]];
      outline.push([CELLS[tipCell].px, CELLS[tipCell].py]);
    }
    const star = [];
    for (let k = 0; k < 6; k++) {
      const angle = -Math.PI / 2 + k * Math.PI / 3;
      star.push([Math.cos(angle) * 13.1, Math.sin(angle) * 13.1]);
      const inner = angle + Math.PI / 6;
      star.push([Math.cos(inner) * 7.6, Math.sin(inner) * 7.6]);
    }
    parts.push(`<polygon points="${star.map(p => p.map(v => v.toFixed(2)).join(',')).join(' ')}" fill="#fffaf0" stroke="#d9b27a" stroke-width=".45" stroke-linejoin="round"/>`);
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
      if (t) parts.push(`<circle cx="${c.px.toFixed(3)}" cy="${c.py.toFixed(3)}" r="1.02" fill="${t.color}" opacity="${t.alpha}"/>`);
    });
    const lines = [];
    CELLS.forEach((c, i) => {
      for (const d of [0, 1, 2]) {
        const n = NEIGHBORS[i][d];
        if (n >= 0) lines.push(`M${c.px.toFixed(2)} ${c.py.toFixed(2)}L${CELLS[n].px.toFixed(2)} ${CELLS[n].py.toFixed(2)}`);
      }
    });
    parts.push(`<path d="${lines.join('')}" stroke="#d8c9ae" stroke-width=".07"/>`);
    const lastPath = G && G.last ? G.last.path : [];
    if (lastPath.length) {
      parts.push(`<polyline points="${lastPath.map(i => CELLS[i].px.toFixed(2) + ',' + CELLS[i].py.toFixed(2)).join(' ')}" fill="none" stroke="#2b1d12" stroke-opacity=".28" stroke-width=".16" stroke-dasharray=".35 .3" stroke-linecap="round"/>`);
    }
    CELLS.forEach((c, i) => {
      const owner = G ? G.board[i] : -1;
      const x = c.px.toFixed(3);
      const y = c.py.toFixed(3);
      parts.push(`<circle class="hole" data-i="${i}" cx="${x}" cy="${y}" r=".46" fill="#e6d7bd" stroke="#c9b797" stroke-width=".08"/>`);
      if (targets.has(i)) {
        const color = META[current().color].c;
        parts.push(`<circle class="target" data-i="${i}" cx="${x}" cy="${y}" r=".5" fill="${color}" opacity=".85"/>`);
      }
      if (owner >= 0) {
        const color = G.players[owner].color;
        const ring = i === selected ? `<circle cx="${x}" cy="${y}" r=".86" fill="none" stroke="#2b1d12" stroke-width=".14" stroke-dasharray=".3 .2"/>` : '';
        const mine = !G.over && owner === G.turn && !current().cpu && (!online.mirror || current().id === online.me);
        parts.push(`${ring}<circle class="marble" data-i="${i}" cx="${x}" cy="${y}" r=".66" fill="url(#g-${color})" stroke="${mine ? '#2b1d12' : META[color].d}" stroke-width="${mine ? '.1' : '.06'}"/>`);
      }
    });
    if (mover && G) {
      const color = G.players[mover.p].color;
      parts.push(`<g id="mover" transform="translate(${mover.x.toFixed(3)} ${mover.y.toFixed(3)})"><circle r=".7" fill="url(#g-${color})" stroke="${META[color].d}" stroke-width=".06" style="filter:drop-shadow(0 .3px .4px rgba(0,0,0,.45))"/></g>`);
    }
    $('star').innerHTML = parts.join('');

    if (!G) {
      $('players').innerHTML = '';
      $('stext').textContent = 'Set up a game to begin.';
      return;
    }
    $('players').innerHTML = G.players.map((p, i) => {
      const m = META[p.color];
      const badge = p.cpu && !/cpu/i.test(p.name) ? '<span class="badge">CPU</span>' : '';
      const on = !G.over && i === G.turn;
      return `<div class="pl${on ? ' on' : ''}" style="--c:${m.c};--d:${m.d};--on:${m.on}"><span class="dot"></span><span><b>${esc(p.name)}${badge}</b><small>${homeCount(G, i)} of 10 home</small></span></div>`;
    }).join('');
    const p = current();
    let text;
    if (G.over) text = `${G.players[G.winner].name} wins!`;
    else if (p.cpu) text = `${G.msg ? G.msg + ' ' : ''}${/cpu/i.test(p.name) ? p.name : p.name + ' (CPU)'} is moving.`;
    else if (selected >= 0) text = targets.size ? 'Tap a glowing hole to move there.' : 'That marble is boxed in. Pick another.';
    else text = `${G.msg ? G.msg + ' ' : ''}${p.name}, pick a marble to move.`;
    $('stext').textContent = text;
    $('sdot').style.setProperty('--c', META[G.over ? G.players[G.winner].color : p.color].c);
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
    $('rows').innerHTML = active.map((p, i) => {
      const m = META[p.color];
      const swatches = COLORS.map(color => {
        const owner = active.findIndex(q => q.color === color);
        const taken = owner >= 0 && owner !== i;
        const title = taken ? `Swap colours with Player ${owner + 1}` : META[color].label;
        return `<button type="button" class="swatch${taken ? ' taken' : ''}" data-i="${i}" data-c="${color}" aria-pressed="${p.color === color}" aria-label="${title}" title="${title}" style="--c:${META[color].c};--d:${META[color].d};--on:${META[color].on}"><span>${taken ? owner + 1 : ''}</span></button>`;
      }).join('');
      return `<div class="prow" style="--c:${m.c};--d:${m.d};--on:${m.on}">
        <span class="pchip" aria-hidden="true">${i + 1}</span>
        <label class="sr" for="pname${i}">Player ${i + 1} name</label>
        <input id="pname${i}" data-i="${i}" maxlength="16" placeholder="${p.cpu ? `CPU ${i + 1}` : `Player ${i + 1}`}" value="${esc(p.name)}">
        <div class="sw" role="group" aria-label="Player ${i + 1} colour">${swatches}</div>
        <div class="kind" role="group" aria-label="Player ${i + 1} is played by"><button type="button" data-kind="human" data-i="${i}" aria-pressed="${!p.cpu}">Person</button><button type="button" data-kind="cpu" data-i="${i}" aria-pressed="${!!p.cpu}">CPU</button></div>
      </div>`;
    }).join('');
  }

  function showOver() {
    const G = game();
    const ranked = G.players.map((p, i) => i).sort((a, b) => (b === G.winner) - (a === G.winner) || homeCount(G, b) - homeCount(G, a) || remaining(G, a) - remaining(G, b));
    $('overTitle').textContent = `${G.players[G.winner].name} wins!`;
    $('podium').innerHTML = ranked.map((pi, place) => {
      const p = G.players[pi];
      const m = META[p.color];
      return `<li style="--c:${m.c};--on:${m.on}"><span class="place">${ordinal(place + 1)}</span><span class="pc"></span><b>${esc(p.name)}</b><small>${homeCount(G, pi)} of 10 home</small></li>`;
    }).join('');
    openOverlay('over');
    confetti();
    sfx.win();
  }

  function confetti() {
    launchConfetti($('confetti'), COLORS.map(c => META[c].c));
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
      wakeAudio();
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
    $('rows').addEventListener('click', e => {
      const swatch = e.target.closest('.swatch');
      if (swatch) {
        const players = S.setup.players;
        const i = +swatch.dataset.i;
        const j = players.findIndex(p => p.color === swatch.dataset.c);
        players[j].color = players[i].color;
        players[i].color = swatch.dataset.c;
        renderSetup();
        save();
      }
      const kind = e.target.closest('[data-kind]');
      if (kind) {
        S.setup.players[+kind.dataset.i].cpu = kind.dataset.kind === 'cpu';
        renderSetup();
        save();
      }
    });
    $('rows').addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      S.setup.players[+i].name = e.target.value;
      save();
    });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      wakeAudio();
      const players = S.setup.players.slice(0, S.setup.count).map((p, i) => ({
        name: p.name.trim() || (p.cpu ? `CPU ${i + 1}` : `Player ${i + 1}`),
        color: p.color,
        cpu: !!p.cpu
      }));
      startGame(players);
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

  online.adapter.snapshot = () => S;
  online.adapter.apply = state => {
    S = { ...state, sound: false };
    selected = -1;
    targets = new Map();
    closeAll();
    render();
    const me = S.game ? S.game.players.find(p => p.id === online.me) : null;
    $('star').style.transform = me ? `rotate(${onlineRotation(me.start)}deg)` : '';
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
    renderSound();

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
