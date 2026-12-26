import { createDie } from '../shared/die.js';
import { hopTo } from '../shared/hop.js';
import { REDUCED, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { INK, PAPER, pawnHtml, playerRowsHtml, renderPlayerRow, stampOn } from '../shared/players.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { COLORS, LADDERS, META, ROW_TINTS, SNAKES, SNAKE_COLORS, cellXY } from './board.js';
import { CLIMB_MS, FRESH_RULES, HOP_MS, OPEN_MS, SLIDE_MS, waitingToStart } from './engine.js';

export function mount(root, ctx) {
  const { table } = ctx;
  const STORE_KEY = 'snakes-v1';
  const STACK = {
    2: [[-0.17, 0], [0.17, 0]],
    3: [[-0.17, -0.12], [0.17, -0.12], [0, 0.16]],
    4: [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]
  };
  const RUNGS = 3;
  const EDGE = { x: -0.06, y: 9.72, apart: 0.56, scale: 0.6 };

  const $ = id => root.getElementById(id);

  function defaultState() {
    return {
      setup: { count: 4, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      rules: { ...FRESH_RULES },
      sixByDefault: true,
      game: null
    };
  }

  let S = defaultState();
  const shown = {};
  const tokenEls = {};

  /* ---------- sound and moments ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });
  const die = createDie(() => roll());

  /* ---------- board drawing ---------- */

  function snakePoints(head, tail) {
    const [x1, y1] = cellXY(head);
    const [x2, y2] = cellXY(tail);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    const nx = -dy / length;
    const ny = dx / length;
    const waves = Math.max(1, Math.round(length / 2.2));
    const points = [];
    const count = 48;
    for (let i = 0; i <= count; i++) {
      const s = i / count;
      const swing = Math.sin(s * waves * Math.PI * 2) * 0.34 * (1 - s * 0.35);
      points.push([x1 + dx * s + nx * swing, y1 + dy * s + ny * swing]);
    }
    return points;
  }

  const SNAKE_PATHS = {};
  for (const head in SNAKES) SNAKE_PATHS[head] = snakePoints(+head, SNAKES[head]);

  function drawSnake(head, index) {
    const points = SNAKE_PATHS[head];
    const [body, spots] = SNAKE_COLORS[index % SNAKE_COLORS.length];
    const left = [];
    const right = [];
    points.forEach((p, i) => {
      const a = points[Math.max(i - 1, 0)];
      const b = points[Math.min(i + 1, points.length - 1)];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1;
      const width = 0.19 * (1 - i / points.length) + 0.04;
      left.push([p[0] - ty / tl * width, p[1] + tx / tl * width]);
      right.push([p[0] + ty / tl * width, p[1] - tx / tl * width]);
    });
    const outline = [...left, ...right.reverse()].map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(' ');
    const dots = points.filter((p, i) => i > 3 && i % 4 === 0 && i < points.length - 3)
      .map((p, i) => `<circle cx="${p[0].toFixed(3)}" cy="${p[1].toFixed(3)}" r="${(0.075 * (1 - i / 14) + 0.025).toFixed(3)}" fill="${spots}"/>`).join('');
    const [hx, hy] = points[0];
    const ux = points[0][0] - points[2][0];
    const uy = points[0][1] - points[2][1];
    const ul = Math.hypot(ux, uy) || 1;
    const dx = ux / ul;
    const dy = uy / ul;
    const eye = (side) => {
      const ex = hx + dx * 0.07 - dy * 0.11 * side;
      const ey = hy + dy * 0.07 + dx * 0.11 * side;
      return `<circle cx="${ex.toFixed(3)}" cy="${ey.toFixed(3)}" r=".075" fill="#fff"/><circle cx="${(ex + dx * 0.02).toFixed(3)}" cy="${(ey + dy * 0.02).toFixed(3)}" r=".04" fill="#1a1a1a"/>`;
    };
    const tip = [hx + dx * 0.4, hy + dy * 0.4];
    const tongue = `<path d="M${(hx + dx * 0.25).toFixed(3)} ${(hy + dy * 0.25).toFixed(3)}L${tip[0].toFixed(3)} ${tip[1].toFixed(3)}M${tip[0].toFixed(3)} ${tip[1].toFixed(3)}l${(dx * 0.08 - dy * 0.06).toFixed(3)} ${(dy * 0.08 + dx * 0.06).toFixed(3)}M${tip[0].toFixed(3)} ${tip[1].toFixed(3)}l${(dx * 0.08 + dy * 0.06).toFixed(3)} ${(dy * 0.08 - dx * 0.06).toFixed(3)}" stroke="${INK}" stroke-width=".05" stroke-linecap="round" fill="none"/>`;
    return `<g><polygon points="${outline}" fill="${body}" stroke="${INK}" stroke-width=".05" stroke-linejoin="round"/>${dots}${tongue}
      <ellipse cx="${hx.toFixed(3)}" cy="${hy.toFixed(3)}" rx=".27" ry=".27" fill="${body}" stroke="${INK}" stroke-width=".05"/>${eye(1)}${eye(-1)}</g>`;
  }

  function drawLadder(bottom, top) {
    const [x1, y1] = cellXY(bottom);
    const [x2, y2] = cellXY(top);
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const nx = -uy * 0.2;
    const ny = ux * 0.2;
    const ax = x1 - ux * 0.18;
    const ay = y1 - uy * 0.18;
    const bx = x2 + ux * 0.18;
    const by = y2 + uy * 0.18;
    const rails = `M${ax + nx} ${ay + ny}L${bx + nx} ${by + ny}M${ax - nx} ${ay - ny}L${bx - nx} ${by - ny}`;
    const rungCount = Math.floor((length + 0.36) / 0.36);
    let rungs = '';
    for (let i = 1; i < rungCount; i++) {
      const s = i / rungCount;
      const cx = ax + (bx - ax) * s;
      const cy = ay + (by - ay) * s;
      rungs += `M${(cx + nx).toFixed(3)} ${(cy + ny).toFixed(3)}L${(cx - nx).toFixed(3)} ${(cy - ny).toFixed(3)}`;
    }
    return `<g stroke-linecap="round"><path d="${rails}${rungs}" stroke="${INK}" stroke-width=".17"/><path d="${rails}${rungs}" stroke="var(--card)" stroke-width=".08"/></g>`;
  }

  function drawBoard() {
    const parts = [];
    for (let n = 1; n <= 100; n++) {
      const [x, y] = cellXY(n);
      const row = Math.floor((n - 1) / 10);
      const col = Math.floor(x);
      const fill = n === 100 ? 'var(--gold)' : (row + col) % 2 ? ROW_TINTS[row % ROW_TINTS.length] : PAPER;
      parts.push(`<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" fill="${fill}"/>`);
    }
    for (const bottom in LADDERS) parts.push(drawLadder(+bottom, LADDERS[bottom]));
    Object.keys(SNAKES).forEach((head, i) => parts.push(drawSnake(head, i)));
    const [fx, fy] = cellXY(100);
    parts.push(`<path d="M${fx - 0.26} ${fy + 0.22}l-.04-.34.17.13.13-.22.13.22.17-.13-.04.34z" fill="${PAPER}" stroke="${INK}" stroke-width=".04"/>`);
    for (let n = 1; n <= 100; n++) {
      const [x, y] = cellXY(n);
      parts.push(`<text x="${x - 0.42}" y="${y - 0.2}" font-size=".26" font-weight="700" stroke="${PAPER}" stroke-width=".09" stroke-linejoin="round" paint-order="stroke" fill="${INK}" font-family="var(--text)">${n}</text>`);
    }
    $('boardSvg').innerHTML = parts.join('');
  }

  /* ---------- play ---------- */

  const game = () => table.game;
  const current = () => game().players[game().turn];
  const myTurn = () => !table.busy() && table.seat() === game().turn && !current().cpu;

  function startGame(players) {
    closeAll();
    table.start({ players, rules: S.rules });
  }

  function roll() {
    if (!game() || anyOpen()) return;
    sounds.wake();
    table.act({ a: 'roll' });
  }

  /* The tap is heard at once; the number comes from the table. */
  function expect() {
    sounds.play('dice');
    die.start();
  }

  async function showRoll({ value }) {
    if (!die.rolling()) sounds.play('dice');
    await die.roll(value);
  }

  async function showOpening({ color }) {
    tokenEls[color].classList.remove('waiting');
    stampOn($('board'), tokenEls[color], 'In!');
    await hopTo(tokenEls[color], OPEN_MS, { move() {}, land: () => sounds.play('piece', 0.6) });
  }

  async function climb(color, el, top) {
    el.classList.add('climb');
    shown[color] = top;
    renderTokens();
    for (let rung = 0; rung < RUNGS; rung++) {
      sounds.play('piece', 0.4);
      await sleep(REDUCED ? 30 : CLIMB_MS / RUNGS);
    }
    el.classList.remove('climb');
  }

  async function slide(color, el, head) {
    if (REDUCED) return;
    el.classList.add('slide');
    const points = SNAKE_PATHS[head].filter((p, i) => i % 2 === 0);
    for (const point of points) {
      shown[color] = point;
      renderTokens();
      await sleep(SLIDE_MS / points.length);
    }
    el.classList.remove('slide');
  }

  async function showWalk({ color, path, end }) {
    const el = tokenEls[color];
    const landed = path[path.length - 1];
    for (const square of path) {
      await hopTo(el, HOP_MS, {
        move() {
          shown[color] = square;
          renderTokens();
        },
        land: () => sounds.play('piece', 0.6)
      });
    }
    if (LADDERS[landed]) await climb(color, el, end);
    if (SNAKES[landed]) await slide(color, el, landed);
    shown[color] = end;
    renderTokens();
  }

  async function play(step) {
    if (step.t === 'roll') await showRoll(step);
    if (step.t === 'open') await showOpening(step);
    if (step.t === 'walk') await showWalk(step);
  }

  function show(G, before) {
    const colours = state => state.players.map(p => p.color).join();
    const samePeople = before && colours(before) === colours(G);
    if (!samePeople) buildTokens();
    if (!before) die.show(G.dice || G.lastRoll);
    for (const key in shown) delete shown[key];
    if (die.rolling() && !table.busy()) {
      die.stop();
      die.show(G.lastRoll);
    }
    if (!G.over && !$('over').hidden) overlays.hideAll();
    render();
    if (G.over && !(before && before.over && samePeople)) showOver();
  }

  /* ---------- rendering ---------- */

  function buildTokens() {
    const box = $('tokens');
    for (const key in tokenEls) delete tokenEls[key];
    box.innerHTML = '';
    for (const p of game().players) {
      const m = META[p.color];
      const el = document.createElement('div');
      el.className = 'tok';
      el.style.setProperty('--c', m.c);
      el.innerHTML = pawnHtml;
      box.appendChild(el);
      tokenEls[p.color] = el;
    }
  }

  /* Before the first square, tokens line up on the edge of the board. */
  function spotOf(square, color) {
    if (square) return cellXY(square);
    const place = game().players.findIndex(p => p.color === color);
    return [EDGE.x, EDGE.y - place * EDGE.apart];
  }

  function placeText(G, color) {
    if (G.pos[color]) return `Square ${G.pos[color]}`;
    return waitingToStart(G, color) ? 'Needs a 6' : 'Ready to start';
  }

  function renderTokens() {
    const G = game();
    if (!G) return;
    const groups = {};
    const places = G.players.map(p => {
      const override = shown[p.color];
      const free = Array.isArray(override);
      const square = free ? null : (override !== undefined ? override : G.pos[p.color]);
      const place = { color: p.color, free, xy: free ? override : spotOf(square, p.color), outside: !free && !square, key: free || !square ? 'free' + p.color : 'sq' + square };
      groups[place.key] = groups[place.key] || [];
      groups[place.key].push(place);
      return place;
    });
    const active = G.over ? null : current().color;
    for (const place of places) {
      let [x, y] = place.xy;
      let scale = place.outside ? EDGE.scale : 1;
      const group = groups[place.key];
      if (group.length > 1) {
        const n = Math.min(group.length, 4);
        const [dx, dy] = STACK[n][group.indexOf(place) % n];
        x += dx;
        y += dy;
        scale = 0.72;
      }
      const el = tokenEls[place.color];
      el.style.left = x * 10 + '%';
      el.style.top = y * 10 + '%';
      el.style.setProperty('--s', scale);
      el.classList.toggle('mine', place.color === active);
      el.classList.toggle('waiting', waitingToStart(G, place.color));
    }
  }

  function render() {
    const G = game();
    const active = G && !G.over ? current().color : null;
    for (const color of COLORS) {
      const player = G && G.players.find(p => p.color === color);
      renderPlayerRow($('panel-' + color), player, { online: table, on: color === active, sub: player ? placeText(G, color) : '' });
    }
    die.setReady(!!active && G.dice === null && myTurn());
    if (G) $('stext').textContent = G.msg;
    renderTokens();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'confirm', 'over'];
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
    $('rDrama').checked = S.rules.drama;
    $('rStart').checked = S.rules.sixToStart;
    $('rBounce').checked = S.rules.bounce;
    $('rThree').checked = S.rules.threeSixes;
  }

  function showOver() {
    const G = game();
    const ranked = [...G.players].sort((a, b) => G.pos[b.color] - G.pos[a.color]);
    const whereabouts = square => (square ? `square ${square}` : 'not started');
    showResults(root, {
      title: `${ranked[0].name} wins!`,
      colour: META[ranked[0].color].c,
      rows: ranked.map(p => ({ name: p.name, colour: META[p.color].c, note: whereabouts(G.pos[p.color]) }))
    });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: META[ranked[0].color].c });
  }

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
    } catch (e) {}
  }

  function isValid(data) {
    return data && data.setup && Array.isArray(data.setup.players) && data.rules;
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (game()) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().over) openOverlay('confirm'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(game().players.map(p => ({ ...p }))));

    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save });
    const ruleInputs = { rDrama: 'drama', rStart: 'sixToStart', rBounce: 'bounce', rThree: 'threeSixes' };
    for (const id in ruleInputs) {
      $(id).addEventListener('change', e => {
        S.rules[ruleInputs[id]] = e.target.checked;
        save();
      });
    }
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      startGame(seatedPlayers(S.setup));
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('confirm').hidden) closeAll();
        return;
      }
      if (anyOpen() || !game() || game().over) return;
      const t = e.composedPath()[0];
      if (t.matches('input, textarea, select, button')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        roll();
      }
    });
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
    if (isValid(loaded)) S = { ...defaultState(), ...loaded, sixByDefault: true, rules: rulesFrom(loaded) };

    drawBoard();
    $('dock').prepend(die.el);
    $('dock').insertAdjacentHTML('beforebegin', playerRowsHtml(COLORS, META));
    bindEvents();
    table.attach({ play, show, expect, save });
    die.show(6);
    render();
    if (table.kind !== 'here') return;
    if (S.game) restore(S.game);
    else openSetup();
  }

  /* Before 4.0.1 the 6 to start was off for everyone who never chose. */
  function rulesFrom({ rules, sixByDefault }) {
    const chosen = { ...FRESH_RULES, ...rules };
    return sixByDefault ? chosen : { ...chosen, sixToStart: true };
  }

  /* Games saved before the engine kept some of this beside the game. */
  function restore(G) {
    table.restore({ rolled: {}, events: {}, lastRoll: S.lastRoll || 6, rules: S.rules, ...G, dice: null });
    if (!G.over) table.resume();
  }

  ctx.setup = openSetup;
  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
