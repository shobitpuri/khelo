import { currentTempo } from '../shared/tempo.js';
import { REDUCED, asCpu, esc } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { INK, PAPER, badgeFor } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { placeOf } from '../shared/playon.js';
import { CELLS, NEIGHBORS, POINT_CELLS, destinations, homeCount } from './board.js';
import { COLORS, META, hopMs, jumpsIn, orderOf } from './engine.js';

export function mount(root, ctx) {
  const { table } = ctx;
  const STORE_KEY = 'checkers-v1';
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 2, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      rules: { playOn: true },
      game: null
    };
  }

  let S = defaultState();
  let selected = -1;
  let targets = new Map();
  let mover = null;

  const game = () => table.game;
  const current = () => game().players[game().turn];

  /* ---------- sound ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- play ---------- */

  function startGame(players) {
    closeAll();
    table.start({ players, rules: S.rules });
  }

  const canAct = () => !table.busy() && table.seat() === game().turn && !current().cpu;

  function letGo() {
    selected = -1;
    targets = new Map();
  }

  function slide(a, b, jumps, ms) {
    const duration = ms / currentTempo();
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

  async function play(hop, G) {
    if (hop.t !== 'hop') return;
    const { from, path } = hop;
    const owner = G.board[from];
    G.board[from] = -1;
    letGo();
    mover = { p: owner, x: CELLS[from].px, y: CELLS[from].py };
    render();
    for (let k = 1; k < path.length; k++) {
      await slide(CELLS[path[k - 1]], CELLS[path[k]], jumpsIn(hop), hopMs(hop));
      sounds.play('piece', 0.7);
    }
    mover = null;
  }

  function show(G, before) {
    if (!before || G.moves !== before.moves) letGo();
    if (!G.over && !$('over').hidden) overlays.hideAll();
    $('star').style.transform = facing(G);
    render();
    if (G.over && !(before && before.over)) setTimeout(showOver, REDUCED || !before ? 0 : 500);
  }

  function select(i) {
    const G = game();
    if (!G || G.over || !canAct() || anyOpen()) return;
    if (targets.has(i)) {
      sounds.wake();
      table.act({ a: 'move', from: selected, to: i });
      return;
    }
    if (G.board[i] === G.turn && i !== selected) {
      selected = i;
      targets = destinations(G.board, i);
    } else {
      letGo();
    }
    render();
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
      parts.push(`<circle class="hole" data-i="${i}" cx="${x}" cy="${y}" r=".46" fill="var(--paper-2)" stroke="${INK}" stroke-width=".08"/>`);
      if (targets.has(i)) {
        parts.push(`<circle class="target" data-i="${i}" cx="${x}" cy="${y}" r=".56" fill="var(--gold)" stroke="${INK}" stroke-width=".12"/>`);
      }
      if (owner >= 0) {
        const color = G.players[owner].color;
        const lifted = i === selected ? `<circle cx="${x}" cy="${y}" r=".95" fill="var(--gold)" stroke="${INK}" stroke-width=".12"/>` : '';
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
      const badge = badgeFor(p, table);
      const on = !G.over && i === G.turn;
      return `<section class="player${on ? ' on' : ''}" style="--c:${META[p.color].c}"><span class="chip"></span><b class="pname">${esc(p.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="sub">${placeOf(G, i) || `${homeCount(G, i)} of 10 home`}</span></span></section>`;
    }).join('');
    const p = current();
    let text;
    if (G.over) text = `${G.players[G.winner].name} wins!`;
    else if (p.cpu) text = `${G.msg ? G.msg + ' ' : ''}${asCpu(p.name)} is moving.`;
    else if (!canAct()) text = `${G.msg ? G.msg + ' ' : ''}${p.name}\u2019s turn.`;
    else if (selected >= 0) text = targets.size ? 'Tap a glowing hole to move there.' : 'That marble is boxed in. Pick another.';
    else text = `${G.msg ? G.msg + ' ' : ''}${p.name}, pick a marble to move.`;
    $('stext').textContent = text;
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'over'];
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

  function openSetup() {
    renderSetup();
    $('cancelSetup').hidden = !(game() && !game().over);
    openOverlay('setup');
  }

  function renderSetup() {
    const st = S.setup;
    $('countSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === st.count)));
    const active = st.players.slice(0, st.count);
    $('rows').innerHTML = colourRowsHtml(active, COLORS, META);
    $('rPlayOn').checked = S.rules.playOn;
  }

  function showOver() {
    const G = game();
    const rows = orderOf(G).map(pi => {
      const p = G.players[pi];
      return { name: p.name, colour: META[p.color].c, note: `${homeCount(G, pi)} of 10 home` };
    });
    showResults(root, { title: `${rows[0].name} wins!`, colour: rows[0].colour, rows });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: rows[0].colour });
  }

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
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
      if (game()) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().over && game().moves) openOverlay('ask'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(game().players.map(p => ({ name: p.name, color: p.color, cpu: p.cpu }))));
    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save });
    $('rPlayOn').addEventListener('change', event => {
      S.rules = { playOn: event.target.checked };
      save();
    });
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
        letGo();
        render();
      }
    });
  }

  /* On your own device, your marbles start at the bottom. */
  function facing({ players }) {
    const me = table.device && players.find(p => p.id === table.me);
    if (!me) return '';
    const cells = POINT_CELLS[me.start].map(i => CELLS[i]);
    const x = cells.reduce((sum, cell) => sum + cell.px, 0);
    const y = cells.reduce((sum, cell) => sum + cell.py, 0);
    return `rotate(${Math.round(90 - Math.atan2(y, x) * 180 / Math.PI)}deg)`;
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
    if (isValid(loaded)) S = { ...defaultState(), ...loaded };

    bindEvents();
    table.attach({ play, show, save });
    render();
    if (table.kind !== 'here') return;
    if (S.game) {
      table.restore(S.game);
      if (!S.game.over) table.resume();
    } else {
      openSetup();
    }
  }

  ctx.setup = openSetup;
  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
