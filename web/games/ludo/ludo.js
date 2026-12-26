import { createDie } from '../shared/die.js';
import { REDUCED, ordinal, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { INK, PAPER, pawnHtml, playerRowsHtml, renderPlayerRow, stampOn } from '../shared/players.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { COLORS, FINISH, HOME, HOME_COLUMN, META, STARS, START, TRACK, YARD, YARD_ORIGIN } from './board.js';
import { HOP_MS, legalTokens } from './engine.js';

export function mount(root, ctx) {
  const { table } = ctx;
  const STORE_KEY = 'ludo-v1';
  const STACK = {
    2: [[0, -0.2], [0, 0.2]],
    3: [[-0.17, -0.17], [-0.17, 0.17], [0.18, 0]],
    4: [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]]
  };
  const STEP_MS = REDUCED ? 60 : HOP_MS;

  const $ = id => root.getElementById(id);
  function defaultState() {
    return {
      setup: { count: 4, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      rules: { luckyDice: false, threeSixes: true, homeBonus: true, oneEnters: false },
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

  /* ---------- board ---------- */

  function star(cx, cy, radius, fill) {
    const points = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? radius * 0.45 : radius;
      points.push((cx + r * Math.cos(angle)).toFixed(3) + ',' + (cy + r * Math.sin(angle)).toFixed(3));
    }
    return `<polygon points="${points.join(' ')}" fill="${fill}" stroke="${INK}" stroke-width=".05" stroke-linejoin="round"/>`;
  }

  function square(r, c, fill) {
    return `<rect x="${c}" y="${r}" width="1" height="1" fill="${fill}" stroke="${INK}" stroke-width=".045"/>`;
  }

  function drawBoard() {
    const parts = ['<rect width="15" height="15" fill="#fffdf5"/>'];
    for (const color of COLORS) {
      const [y, x] = YARD_ORIGIN[color];
      const m = META[color];
      const wells = YARD[color].map(([r, c]) => `<circle cx="${c + 0.5}" cy="${r + 0.5}" r=".54" fill="${m.soft}" stroke="${INK}" stroke-width=".07"/>`).join('');
      parts.push(`<g class="yard" id="yard-${color}" stroke="${INK}" stroke-width=".08"><rect x="${x}" y="${y}" width="6" height="6" fill="${m.c}"/><rect x="${x + 0.8}" y="${y + 0.8}" width="4.4" height="4.4" rx=".3" fill="${PAPER}"/>${wells}</g>`);
    }
    TRACK.forEach(([r, c], index) => {
      const owner = COLORS.find(color => START[color] === index);
      parts.push(square(r, c, owner ? META[owner].c : PAPER));
      if (owner) parts.push(star(c + 0.5, r + 0.5, 0.32, PAPER));
      if (STARS.includes(index)) parts.push(star(c + 0.5, r + 0.5, 0.36, '#ffb81c'));
    });
    for (const color of COLORS) {
      HOME_COLUMN[color].forEach(([r, c]) => parts.push(square(r, c, META[color].c)));
    }
    parts.push(`<polygon points="6,6 7.5,7.5 6,9" fill="${META.red.c}"/>`);
    parts.push(`<polygon points="6,6 9,6 7.5,7.5" fill="${META.green.c}"/>`);
    parts.push(`<polygon points="9,6 9,9 7.5,7.5" fill="${META.yellow.c}"/>`);
    parts.push(`<polygon points="6,9 9,9 7.5,7.5" fill="${META.blue.c}"/>`);
    parts.push('<path d="M6 6L9 9M9 6L6 9M6 6h3v3h-3Z" fill="none" stroke="#1c1336" stroke-width=".07"/>');
    $('boardSvg').innerHTML = parts.join('');
  }

  /* ---------- players ---------- */

  function buildPanels() {
    $('dock').prepend(die.el);
    $('dock').insertAdjacentHTML('beforebegin', playerRowsHtml(COLORS, META, '<span class="dots"><i></i><i></i><i></i><i></i></span>'));
  }

  function renderPanel(color, active) {
    const G = game();
    const panel = $('panel-' + color);
    const player = G && G.players.find(p => p.color === color);
    const rank = player ? G.ranks.indexOf(color) : -1;
    renderPlayerRow(panel, player, { online: table, on: color === active, sub: rank >= 0 ? ordinal(rank + 1) : '' });
    $('yard-' + color).classList.toggle('off', !!G && !player);
    if (!player) return;
    const home = G.tokens[color].filter(p => p === HOME).length;
    panel.querySelectorAll('.dots i').forEach((dot, i) => dot.classList.toggle('f', i < home));
    panel.querySelector('.dots').setAttribute('aria-label', `${home} of 4 home`);
  }

  /* ---------- play ---------- */

  const game = () => table.game;
  const current = () => game().players[game().turn];

  const nameOf = color => game().players.find(p => p.color === color).name;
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

  function pick(color, i) {
    if (game() && color === current().color) table.act({ a: 'pick', i });
  }

  /* The tap is heard at once; the number comes from the table. */
  function expect(action) {
    if (action.a !== 'roll') return;
    sounds.play('dice');
    die.start();
  }

  async function showRoll({ value }) {
    if (!die.rolling()) sounds.play('dice');
    await die.roll(value);
  }

  function hop(el) {
    if (REDUCED) return;
    el.firstChild.animate({ translate: ['0 0', '0 -30%', '0 0'] }, { duration: STEP_MS, easing: 'ease-out' });
  }

  function sendHome(victims) {
    victims.forEach(v => {
      shown[v.color + v.i] = -1;
      tokenEls[v.color + v.i].classList.add('sent');
    });
    renderTokens();
    setTimeout(() => root.querySelectorAll('.tok.sent').forEach(t => t.classList.remove('sent')), 700);
  }

  async function showWalk({ color, i, path, victims }) {
    const key = color + i;
    const el = tokenEls[key];
    const to = path[path.length - 1];
    el.classList.add('moving');
    for (const progress of path) {
      shown[key] = progress;
      renderTokens();
      hop(el);
      sounds.play('piece', 0.6);
      await sleep(STEP_MS);
    }
    el.classList.remove('moving');
    if (victims.length) {
      await moments.big(el.firstChild, {
        sound: 'capture',
        impact() {
          stampOn($('board'), el, 'Cut!');
          sendHome(victims);
        }
      });
    }
    if (to === HOME) {
      stampOn($('board'), el, 'Home!');
      moments.small(el.firstChild, { sound: '' });
    }
  }

  async function play(step) {
    if (step.t === 'roll') await showRoll(step);
    if (step.t === 'walk') await showWalk(step);
  }

  function show(G, before) {
    const samePeople = before && before.players.map(p => p.color).join() === G.players.map(p => p.color).join();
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
      for (let i = 0; i < 4; i++) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'tok';
        el.style.setProperty('--c', m.c);
        el.innerHTML = pawnHtml + (table.kind === 'big' ? `<b class="tnum">${i + 1}</b>` : '');
        el.addEventListener('click', () => pick(p.color, i));
        box.appendChild(el);
        tokenEls[p.color + i] = el;
      }
    }
  }

  function placeOf(color, i) {
    const key = color + i;
    const progress = key in shown ? shown[key] : game().tokens[color][i];
    if (progress < 0) return { cell: YARD[color][i], kind: 'yard', progress };
    if (progress >= HOME) return { cell: FINISH[color][i], kind: 'home', progress };
    if (progress > 50) return { cell: HOME_COLUMN[color][progress - 51], kind: 'column', progress };
    return { cell: TRACK[(START[color] + progress) % 52], kind: 'track', progress };
  }

  function describe(color, i, place) {
    const base = `${META[color].label} token ${i + 1}`;
    if (place.kind === 'yard') return `${base}, in the yard`;
    if (place.kind === 'home') return `${base}, home`;
    return `${base}, ${HOME - place.progress} steps from home`;
  }

  function renderTokens() {
    const G = game();
    if (!G) return;
    const places = [];
    const groups = {};
    for (const p of G.players) {
      for (let i = 0; i < 4; i++) {
        const place = placeOf(p.color, i);
        place.color = p.color;
        place.i = i;
        places.push(place);
        if (place.kind === 'track' || place.kind === 'column') {
          const k = place.cell.join();
          groups[k] = groups[k] || [];
          groups[k].push(place);
        }
      }
    }
    const active = G.over ? null : current().color;
    const movable = !G.over && G.awaiting && myTurn() ? legalTokens(G, active, G.dice) : [];

    for (const place of places) {
      const el = tokenEls[place.color + place.i];
      let [r, c] = place.cell;
      let scale = 1;
      const group = groups[place.cell.join()];
      if (group && group.length > 1) {
        const n = Math.min(group.length, 4);
        const [dr, dc] = STACK[n][group.indexOf(place) % n];
        r += dr;
        c += dc;
        scale = 0.66;
      }
      if (place.kind === 'home') scale = 0.5;
      el.style.left = (c + 0.5) / 15 * 100 + '%';
      el.style.top = (r + 0.5) / 15 * 100 + '%';
      el.style.setProperty('--s', scale);
      const can = place.color === active && movable.includes(place.i);
      el.classList.toggle('can', can);
      el.classList.toggle('mine', place.color === active);
      el.tabIndex = can ? 0 : -1;
      el.setAttribute('aria-label', describe(place.color, place.i, place));
    }
  }

  function render() {
    const G = game();
    const active = G && !G.over ? current().color : null;
    COLORS.forEach(color => renderPanel(color, active));
    die.setReady(!!active && !G.awaiting && G.dice === null && myTurn());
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
    $('rLucky').checked = S.rules.luckyDice;
    $('rThree').checked = S.rules.threeSixes;
    $('rHome').checked = S.rules.homeBonus;
    $('rOne').checked = S.rules.oneEnters;
  }

  function showOver() {
    const G = game();
    showResults(root, {
      title: `${nameOf(G.ranks[0])} wins!`,
      colour: META[G.ranks[0]].c,
      rows: G.ranks.map(color => ({ name: nameOf(color), colour: META[color].c }))
    });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: META[G.ranks[0]].c });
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
    const ruleInputs = { rLucky: 'luckyDice', rThree: 'threeSixes', rHome: 'homeBonus', rOne: 'oneEnters' };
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
      if (t.matches('input, textarea, select')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        const isToken = t.classList.contains('tok');
        if (t.tagName === 'BUTTON' && !isToken) return;
        if (isToken && game().awaiting) return;
        e.preventDefault();
        roll();
        return;
      }
      if (/^[1-4]$/.test(e.key)) pick(current().color, +e.key - 1);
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
    if (isValid(loaded)) S = { ...defaultState(), ...loaded, rules: { ...defaultState().rules, ...loaded.rules } };

    drawBoard();
    buildPanels();
    bindEvents();
    table.attach({ play, show, expect, save });
    die.show(6);
    render();
    if (table.kind !== 'here') return;
    if (S.game) restore(S.game);
    else openSetup();
  }

  /* Games saved before the engine kept some of this beside the game. */
  function restore(G) {
    const dice = G.awaiting ? G.dice : null;
    table.restore({ dry: {}, rolled: {}, lastRoll: S.lastRoll || 6, rules: S.rules, ...G, dice });
    if (!G.over) table.resume();
  }

  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
