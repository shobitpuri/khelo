import { createDie } from '../shared/die.js';
import { hopTo } from '../shared/hop.js';
import { REDUCED, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { pawnHtml, playerRowsHtml, renderPlayerRow, stampOn } from '../shared/players.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { COLORS, LADDERS, META, SNAKES, cellXY } from './board.js';
import { SNAKE_PATHS, boardArt } from './art.js';
import { placeOf } from '../shared/playon.js';
import { CLIMB_MS, FRESH_RULES, HOP_MS, OPEN_MS, SLIDE_MS, orderOf, waitingToStart } from './engine.js';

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

  function drawBoard() {
    $('boardSvg').innerHTML = boardArt();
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
    const place = placeOf(G, G.players.findIndex(p => p.color === color));
    if (place) return place;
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
    $('rPlayOn').checked = S.rules.playOn;
  }

  function showOver() {
    const G = game();
    const ranked = orderOf(G).map(seat => G.players[seat]);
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
    const ruleInputs = { rDrama: 'drama', rStart: 'sixToStart', rBounce: 'bounce', rThree: 'threeSixes', rPlayOn: 'playOn' };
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
