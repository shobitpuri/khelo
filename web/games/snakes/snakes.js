import { cpuPace } from '../shared/pace.js';
import { createDie } from '../shared/die.js';
import { REDUCED, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { INK, PAPER, pawnHtml, playerRowsHtml, renderPlayerRow } from '../shared/players.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { COLORS, LADDERS, META, ROW_TINTS, SNAKES, SNAKE_COLORS, cellXY } from './board.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {}, move() {} };
  const STORE_KEY = 'snakes-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const STACK = {
    2: [[-0.17, 0], [0.17, 0]],
    3: [[-0.17, -0.12], [0.17, -0.12], [0, 0.16]],
    4: [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]
  };
  const STEP_MS = REDUCED ? 60 : 140;

  const $ = id => root.getElementById(id);

  function defaultState() {
    return {
      setup: { count: 4, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      rules: { drama: false, sixToStart: false, bounce: false, threeSixes: true },
      sound: true,
      lastRoll: 6,
      game: null
    };
  }

  let S = defaultState();
  let busy = false;
  const shown = {};
  const tokenEls = {};

  /* ---------- sound and moments ---------- */

  const sounds = createSounds(() => S.sound && !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });
  const die = createDie(() => roll(false));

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
    return `<g stroke-linecap="round"><path d="${rails}${rungs}" stroke="${INK}" stroke-width=".17"/><path d="${rails}${rungs}" stroke="#e9c78f" stroke-width=".08"/></g>`;
  }

  function drawBoard() {
    const parts = [];
    for (let n = 1; n <= 100; n++) {
      const [x, y] = cellXY(n);
      const row = Math.floor((n - 1) / 10);
      const col = Math.floor(x);
      const fill = n === 100 ? '#ffb81c' : (row + col) % 2 ? ROW_TINTS[row % ROW_TINTS.length] : PAPER;
      parts.push(`<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" fill="${fill}"/>`);
    }
    for (const bottom in LADDERS) parts.push(drawLadder(+bottom, LADDERS[bottom]));
    Object.keys(SNAKES).forEach((head, i) => parts.push(drawSnake(head, i)));
    const [fx, fy] = cellXY(100);
    parts.push(`<path d="M${fx - 0.26} ${fy + 0.22}l-.04-.34.17.13.13-.22.13.22.17-.13-.04.34z" fill="${PAPER}" stroke="${INK}" stroke-width=".04"/>`);
    for (let n = 1; n <= 100; n++) {
      const [x, y] = cellXY(n);
      parts.push(`<text x="${x - 0.42}" y="${y - 0.2}" font-size=".26" font-weight="700" stroke="${PAPER}" stroke-width=".09" stroke-linejoin="round" paint-order="stroke" fill="${INK}" font-family="Mukta,sans-serif">${n}</text>`);
    }
    $('boardSvg').innerHTML = parts.join('');
  }

  /* ---------- rules ---------- */

  const game = () => S.game;
  const current = () => S.game.players[S.game.turn];

  function canAct() {
    const player = current();
    if (online.device) return player.id === online.me && !player.cpu;
    return !player.cpu;
  }

  function askTable(action) {
    const asked = S.game;
    busy = true;
    render();
    online.send(action);
    setTimeout(() => {
      if (S.game !== asked) return;
      busy = false;
      render();
    }, 2500);
  }

  function say(text) {
    S.game.msg = text;
  }

  function pathFor(from, roll) {
    const target = from + roll;
    const path = [];
    if (target <= 100) {
      for (let p = from + 1; p <= target; p++) path.push(p);
      return path;
    }
    if (!S.rules.bounce) return null;
    for (let p = from + 1; p <= 100; p++) path.push(p);
    for (let p = 99; p >= 100 - (target - 100); p--) path.push(p);
    return path;
  }

  function randomUnit() {
    try {
      return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    } catch (e) {
      return Math.random();
    }
  }

  function waitingToStart(color) {
    return S.rules.sixToStart && S.game.pos[color] === 0;
  }

  function rollWeight(color, value) {
    const G = game();
    let weight = 1;
    if (waitingToStart(color)) {
      if (value === 6) weight += 0.5 * (G.dry[color] || 0);
    } else {
      const path = pathFor(G.pos[color], value);
      if (!path) {
        weight *= 0.6;
      } else {
        const end = path[path.length - 1];
        if (LADDERS[end]) weight += 1.6 + (LADDERS[end] - end) / 40;
        else if (SNAKES[end]) weight += 0.6;
        if (end === 100) weight += 0.8;
      }
    }
    if (value === 6 && S.rules.threeSixes && G.sixes === 2) weight *= 0.5;
    if (value === S.lastRoll) weight *= 0.45;
    return weight;
  }

  function chooseRoll(color) {
    if (!S.rules.drama) return 1 + Math.floor(randomUnit() * 6);
    const weights = [1, 2, 3, 4, 5, 6].map(value => rollWeight(color, value));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let pick = randomUnit() * total;
    for (let value = 1; value <= 6; value++) {
      pick -= weights[value - 1];
      if (pick < 0) return value;
    }
    return 6;
  }

  function startGame(players) {
    const pos = {};
    players.forEach(p => { pos[p.color] = 0; });
    S.game = { players, pos, turn: 0, dice: null, sixes: 0, over: false, msg: '', dry: {} };
    say(`${players[0].name} goes first. Roll the dice.`);
    busy = false;
    buildTokens();
    closeAll();
    render();
    save();
  }

  function nextTurn() {
    const G = game();
    G.sixes = 0;
    G.dice = null;
    G.turn = (G.turn + 1) % G.players.length;
    say(`${current().name}'s turn. Roll the dice.`);
  }

  async function roll(byCpu) {
    const G = game();
    if (busy || !G || G.over || G.dice !== null) return;
    sounds.wake();
    if (byCpu !== true && !canAct()) return;
    if (online.device) {
      askTable({ a: 'roll' });
      return;
    }
    busy = true;
    const player = current();
    const color = player.color;
    const value = chooseRoll(color);
    const stuck = waitingToStart(color) && value !== 6;
    G.dry[color] = stuck ? (G.dry[color] || 0) + 1 : 0;
    G.dice = value;
    G.rolled = G.rolled || {};
    G.rolled[color] = (G.rolled[color] || 0) + 1;
    G.events = G.events || {};
    G.events[color] = null;
    S.lastRoll = value;
    G.sixes = value === 6 ? G.sixes + 1 : 0;
    render();
    online.move({ t: 'roll', value });
    await showRoll(value);

    if (S.rules.threeSixes && value === 6 && G.sixes >= 3) {
      say(`${player.name} rolled a third 6 in a row. It doesn't count, turn passes.`);
      render();
      await sleep(1400);
      nextTurn();
      finishStep();
      return;
    }

    if (stuck) {
      say(`${player.name} needs a 6 to start.`);
      render();
      await sleep(1100);
      nextTurn();
      finishStep();
      return;
    }

    const again = value === 6;
    const from = G.pos[color];
    const path = pathFor(from, value);
    if (!path) {
      say(`${player.name} needs exactly ${100 - from} to finish.${again ? ' Roll again.' : ''}`);
      render();
      await sleep(1200);
      if (again) G.dice = null; else nextTurn();
      finishStep();
      return;
    }

    say(`${player.name} rolled a ${value}.`);
    render();
    const landed = path[path.length - 1];
    const end = LADDERS[landed] || SNAKES[landed] || landed;
    const walk = { t: 'walk', color, path, end };
    online.move(walk);
    await showWalk(walk);
    if (game() !== G) return;

    let event = '';
    if (LADDERS[landed]) {
      event = `${player.name} climbed a ladder from ${landed} to ${end}!`;
      G.events[color] = { n: G.rolled[color], kind: 'ladder', text: `Ladder! Up from ${landed} to ${end}` };
      online.event({ big: 'LADDER!', mood: 'good', quiet: true, text: `${player.name} climbs from ${landed} to ${end}`, color: META[color].c, ids: [player.id] });
    }
    if (SNAKES[landed]) {
      event = `${player.name} got bitten on ${landed} and slid down to ${end}.`;
      G.events[color] = { n: G.rolled[color], kind: 'snake', text: `Snake! Down from ${landed} to ${end}` };
      online.event({ big: 'SNAKE!', mood: 'bad', quiet: true, text: `${player.name} slides from ${landed} to ${end}`, color: '#2f9e44', ids: [player.id] });
    }

    G.dice = null;

    if (end === 100) {
      G.over = true;
      say(`${player.name} wins!`);
      online.event({ big: 'WINNER!', text: `${player.name} reached 100`, color: META[color].c, ids: [player.id], win: true });
      finishStep();
      showOver();
      return;
    }

    if (again) {
      say(`${event || `${player.name} moved to ${end}.`} Roll again.`);
    } else {
      nextTurn();
    }
    finishStep();
  }

  async function showRoll(value) {
    sounds.play('dice');
    await die.roll(value);
  }

  function hop(el) {
    if (REDUCED) return;
    el.firstChild.animate({ translate: ['0 0', '0 -30%', '0 0'] }, { duration: STEP_MS, easing: 'ease-out' });
  }

  async function climb(color, el, top) {
    el.classList.add('climb');
    shown[color] = top;
    sounds.play('good');
    renderTokens();
    await sleep(REDUCED ? 100 : 760);
    el.classList.remove('climb');
  }

  async function slide(color, el, head) {
    sounds.play('bad');
    if (REDUCED) return;
    el.classList.add('slide');
    for (const point of SNAKE_PATHS[head].filter((p, i) => i % 2 === 0)) {
      shown[color] = point;
      renderTokens();
      await sleep(26);
    }
    el.classList.remove('slide');
  }

  async function showWalk({ color, path, end }) {
    const el = tokenEls[color];
    const landed = path[path.length - 1];
    for (const square of path) {
      shown[color] = square;
      renderTokens();
      hop(el);
      sounds.play('piece', 0.6);
      await sleep(STEP_MS);
    }
    if (LADDERS[landed]) await climb(color, el, end);
    if (SNAKES[landed]) await slide(color, el, landed);
    delete shown[color];
    S.game.pos[color] = end;
    renderTokens();
  }

  function finishStep() {
    busy = false;
    render();
    save();
  }

  /* ---------- computer players ---------- */

  let cpuTimer = 0;

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (online.device || !ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen() || !current().cpu || G.dice !== null) return;
    cpuTimer = setTimeout(() => {
      if (!anyOpen() && game() && !game().over && current().cpu) roll(true);
    }, 800 * cpuPace());
  }

  /* ---------- rendering ---------- */

  function buildTokens() {
    const box = $('tokens');
    for (const key in tokenEls) delete tokenEls[key];
    box.innerHTML = '';
    if (!S.game) return;
    for (const p of S.game.players) {
      const m = META[p.color];
      const el = document.createElement('div');
      el.className = 'tok';
      el.style.setProperty('--c', m.c);
      el.innerHTML = pawnHtml;
      box.appendChild(el);
      tokenEls[p.color] = el;
    }
  }

  function renderTokens() {
    const G = game();
    if (!G) return;
    const groups = {};
    const places = G.players.map(p => {
      const override = shown[p.color];
      const free = Array.isArray(override);
      const square = free ? null : (override !== undefined ? override : G.pos[p.color]);
      const place = { color: p.color, free, xy: free ? override : cellXY(square), key: free ? 'free' + p.color : 'sq' + Math.max(square, 1) };
      groups[place.key] = groups[place.key] || [];
      groups[place.key].push(place);
      return place;
    });
    const active = G.over ? null : current().color;
    for (const place of places) {
      let [x, y] = place.xy;
      let scale = 1;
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
    }
  }

  function render() {
    const G = game();
    const active = G && !G.over ? current().color : null;
    for (const color of COLORS) {
      const player = G && G.players.find(p => p.color === color);
      const square = player ? G.pos[color] : 0;
      renderPlayerRow($('panel-' + color), player, { online, on: color === active, sub: square ? `Square ${square}` : 'Not started' });
    }
    die.setReady(!!active && !busy && G.dice === null && canAct());
    if (G) $('stext').textContent = G.msg;
    renderTokens();
    scheduleCpu();
    online.changed();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'confirm', 'over'];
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
      if (S.game) closeAll(); else openSetup();
    });
    $('soundBtn').addEventListener('click', () => {
      S.sound = !S.sound;
      renderSound();
      sounds.wake();
      save();
    });
    $('newBtn').addEventListener('click', () => {
      if (S.game && !S.game.over) openOverlay('confirm'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(S.game.players.map(p => ({ ...p }))));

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
      if (anyOpen() || !S.game || S.game.over) return;
      const t = e.composedPath()[0];
      if (t.matches('input, textarea, select, button')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        roll();
      }
    });
  }

  /* ---------- online ---------- */

  const ONLINE_COLORS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: COLORS };

  online.adapter = {
    start(seats, options) {
      const colors = ONLINE_COLORS[seats.length];
      S.rules = { ...S.rules, ...(options.rules || {}) };
      startGame(seats.map((seat, i) => ({ id: seat.id, name: seat.name, cpu: seat.cpu, color: colors[i] })));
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
      const view = { status: G.msg, buttons: [] };
      const player = G.players.find(p => p.id === id);
      if (!player) return view;
      const color = player.color;
      const pos = G.pos[color];
      const waitingSix = !pos && S.rules.sixToStart;
      view.me = { name: player.name, color: META[color].c, sub: pos ? `${100 - pos} squares to 100` : waitingSix ? 'Roll a 6 to start' : 'Ready to start' };
      const mine = !G.over && current() === player;
      const myTurn = mine && !busy && !player.cpu && G.dice === null;
      view.turn = myTurn;
      if (myTurn) view.prompt = 'Your turn!';
      if (mine && G.dice !== null) view.prompt = `You rolled a ${G.dice}!`;
      let note = '';
      if (!mine && !G.over) note = `${current().name} is playing`;
      const dice = { kind: 'dice', key: 'snakes-' + color, roll: (G.rolled || {})[color] || 0, values: [mine && G.dice !== null ? G.dice : S.lastRoll || 6], live: myTurn, act: { a: 'roll' }, note };
      const journey = { kind: 'journey', key: 'snakes-' + color, color: META[color].c, title: 'Your square', square: pos, event: (G.events || {})[color] || null };
      view.board = { kind: 'stack', parts: [dice, journey] };
      return view;
    },
    act(id, action) {
      const G = game();
      if (!G || G.over || current().id !== id || current().cpu) return;
      if (action.a === 'roll') roll(false);
    }
  };

  online.adapter.options = [
    { key: 'drama', label: 'Drama dice', sub: 'More ladders and snakes', value: defaultState().rules.drama },
    { key: 'sixToStart', label: 'Roll a 6 to start', sub: '', value: defaultState().rules.sixToStart },
    { key: 'bounce', label: 'Bounce back from 100', sub: '', value: defaultState().rules.bounce },
    { key: 'threeSixes', label: 'Three 6s don\'t count', sub: '', value: defaultState().rules.threeSixes }
  ];
  online.adapter.snapshot = () => S;
  online.adapter.tableOnly = true;

  online.adapter.play = async move => {
    if (!S.game) return;
    if (move.t === 'roll') await showRoll(move.value);
    if (move.t === 'walk') await showWalk(move);
  };

  online.adapter.apply = state => {
    const before = S.game;
    const same = before && state.game && JSON.stringify(before.players.map(p => p.color)) === JSON.stringify(state.game.players.map(p => p.color));
    S = { ...state, sound: S.sound };
    busy = false;
    if (!S.game) return;
    if (!same) buildTokens();
    if (!S.game.over && !$('over').hidden) overlays.hideAll();
    if (!before) die.show(S.game.dice || S.lastRoll || 6);
    render();
    if (S.game.over && !(before && before.over)) showOver();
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
    if (isValid(loaded)) S = { ...defaultState(), ...loaded, rules: { ...defaultState().rules, ...loaded.rules } };

    drawBoard();
    $('dock').prepend(die.el);
    $('dock').insertAdjacentHTML('beforebegin', playerRowsHtml(COLORS, META));
    bindEvents();
    renderSound();
    die.show(S.lastRoll || 6);
    if (online.device) {
      S.sound = online.loud;
      S.game = null;
      renderSound();
      return;
    }

    if (S.game) {
      try {
        S.game.dice = null;
        buildTokens();
        render();
        if (S.game.over) showOver();
      } catch (e) {
        S.game = null;
      }
    }
    if (!S.game) {
      render();
      openSetup();
    }
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
