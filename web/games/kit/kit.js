import { cardHtml } from '../shared/cards.js';
import { colourOf } from '../shared/people.js';
import { REDUCED, esc } from '../shared/util.js';
import '../shared/match.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { keepOnScreen } from '../shared/stamps.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { countUp } from '../shared/remote.js';
import { WIDGET_KINDS, keepFocus, restoreFocus, shapeHtml, watchInputs, widgetHtml } from '../shared/widgets.js';
import { youGrammar } from '../shared/wording.js';
import { showResults } from '../shared/results.js';
import { manyButtons, toggled } from '../shared/choices.js';
import { PALETTE, bindSeats, countTabsHtml, cpuName, seatRowsHtml } from '../shared/seats.js';

const CARDS_IN_A_ROW = 9;

/* The card table: everything a kit game shares. The rules are in the game's engine. */

export function createKit(root, ctx, { engine, GAME, STORE_KEY, renderCenter, drawCenter, play = () => Promise.resolve(), seatInfo }) {
  const { table } = ctx;
  const $ = id => root.getElementById(id);

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- state ---------- */

  function defaultState() {
    return { setup: defaultSetup(), game: null };
  }

  const newSeen = () => ({ center: new Set(), counts: [], hand: new Set(), moment: undefined });
  const newPick = () => ({ key: '', one: null, many: new Set() });

  let S = defaultState();
  let pick = newPick();
  let panelHandlers = [];

  const game = () => table.game;
  const viewer = () => (game() ? table.seat() : -1);
  const viewOf = pi => engine.remote(game(), pi, table.busy());

  function matchHtml({ until, total }) {
    const left = Math.max(0, (until - table.clock()) / 1000);
    return `<khelo-match left="${left.toFixed(1)}" total="${total}"></khelo-match>`;
  }

  /* Whether the player at this screen may tap the table itself. */
  const canTap = G => table.kind !== 'big' && !G.over && G.turn === viewer() && !G.players[G.turn].cpu;

  const humanCount = () => (game() ? game().players.filter(p => !p.cpu).length : 0);
  const colorOf = pi => colourOf(game(), pi);

  function save() {
    if (table.kind !== 'here') return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
    } catch (e) {}
  }

  function isValid(data) {
    return !!(data && data.setup);
  }

  function seatCounts() {
    if (GAME.counts) return GAME.counts;
    return Array.from({ length: GAME.max - GAME.min + 1 }, (_, k) => GAME.min + k);
  }

  function defaultSetup() {
    const counts = seatCounts();
    const wanted = 1 + GAME.defaultCpus;
    return {
      count: counts.includes(wanted) ? wanted : counts[0],
      players: Array.from({ length: GAME.max }, (_, i) => ({ name: '', color: i % PALETTE.length, cpu: i > 0 && !GAME.people })),
      level: 2,
      rules: {}
    };
  }

  function fixSetup(setup) {
    const fresh = defaultSetup();
    if (!setup || !Array.isArray(setup.players) || setup.players.length !== GAME.max) return { ...fresh, level: (setup && setup.level) || 2, rules: (setup && setup.rules) || {} };
    if (!seatCounts().includes(setup.count)) setup.count = fresh.count;
    if (!engine.passAround) setup.players.forEach((p, i) => { p.cpu = i > 0; });
    if (GAME.people) setup.players.forEach(player => { player.cpu = false; });
    return setup;
  }

  function newGame(players, level, rules) {
    closeAll();
    table.start({ players, level, rules });
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'over'];
  const overlays = createOverlays($, OVERLAYS, { focus: false });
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
    $('askText').textContent = youGrammar(text);
    $('askBtns').innerHTML = buttons.map((b, i) => `<button type="button" class="${b.primary ? 'primary' : 'ghost'}" data-i="${i}">${esc(b.label)}</button>`).join('');
    $('askBtns').onclick = e => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      closeAll();
      const run = buttons[+b.dataset.i].run;
      if (run) run();
    };
    openOverlay('ask');
  }

  /* Alone you play against your own best, kept on this device. */
  function bestText(G) {
    const now = table.kind === 'here' && engine.best && engine.best(G);
    if (!now) return '';
    const before = S.best && S.best[now.key];
    const better = !before || (now.low ? now.value < before.value : now.value > before.value);
    if (better && S.bestGame !== G.started) {
      S.best = { ...S.best, [now.key]: { value: now.value, text: now.text } };
      S.bestGame = G.started;
      save();
      return before ? ` A new best! It was ${before.text}.` : '';
    }
    return S.bestGame === G.started ? ' Your best yet!' : ` Your best is ${before.text}.`;
  }

  function showOver() {
    const G = game();
    if (!G || !G.over) return;
    const rows = G.podium.map(({ pi, note }) => ({ name: G.players[pi].name, colour: colorOf(pi), note }));
    const text = youGrammar(G.msg) + (G.players.length === 1 ? bestText(G) : '');
    showResults(root, { title: G.overTitle || 'Game over', text, colour: rows.length ? rows[0].colour : '', rows });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: rows.length ? rows[0].colour : 'var(--gold)' });
  }

  const toast = createToast($('toast'), youGrammar);
  /* ---------- setup: you against the computer ---------- */

  function setupRules() {
    const rules = {};
    (GAME.options || []).forEach(o => { rules[o.key] = o.key in (S.setup.rules || {}) ? S.setup.rules[o.key] : o.value; });
    return rules;
  }

  /* A choice may have a picture and a note: [label, value, { picture, note }]. */
  function choicesHtml(option, value) {
    const { key, choices, many } = option;
    if (many) return `<div class="seg many">${manyButtons(option, value).map(([label, bit, on]) => `<button type="button" data-rule="${key}" data-value="${bit}" aria-pressed="${on}">${esc(label)}</button>`).join('')}</div>`;
    const attributes = each => `type="button" data-rule="${key}" data-value="${each}" aria-pressed="${value === each}"`;
    if (choices[0][2]) return `<div class="pictures">${choices.map(([label, each, { picture, note }]) => `<button ${attributes(each)}><img src="${picture}" alt="" loading="lazy"><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ''}</button>`).join('')}</div>`;
    return `<div class="seg" style="grid-template-columns:repeat(${choices.length},1fr)">${choices.map(([label, each]) => `<button ${attributes(each)}>${esc(label)}</button>`).join('')}</div>`;
  }

  function renderOptions() {
    const rules = setupRules();
    $('optionsBox').innerHTML = (GAME.options || []).filter(option => !option.rooms).map(option => `<fieldset class="field"><legend>${esc(option.label)}</legend>${choicesHtml(option, rules[option.key])}</fieldset>`).join('');
  }

  function visibleSeats() {
    const seats = S.setup.players.slice(0, S.setup.count);
    const people = seats.filter(p => !p.cpu).length;
    return seats.map((p, i) => {
      const placeholder = p.cpu ? cpuName(i) : people === 1 ? 'You' : `Player ${i + 1}`;
      return { ...p, placeholder, locked: !engine.passAround };
    });
  }

  function renderSetup() {
    renderOptions();
    const counts = seatCounts();
    const seats = visibleSeats();
    $('countField').hidden = counts.length < 2;
    $('countBox').innerHTML = countTabsHtml(counts, S.setup.count);
    $('rows').innerHTML = seatRowsHtml(seats);
    $('levelField').hidden = !GAME.levels || !seats.some(p => p.cpu);
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === S.setup.level)));
  }

  function openSetup() {
    renderSetup();
    $('cancelSetup').hidden = !(game() && !game().over);
    openOverlay('setup');
  }

  function allowKind(i, cpu) {
    const seats = S.setup.players.slice(0, S.setup.count);
    const lastPerson = cpu && seats.filter(p => !p.cpu).length === 1 && !seats[i].cpu;
    if (lastPerson) toast('At least one person has to play');
    return !lastPerson;
  }

  function startFromSetup() {
    let cpus = 0;
    let people = 0;
    const players = visibleSeats().map((seat, i) => {
      const id = seat.cpu ? 'cpu' + (++cpus) : people++ === 0 ? 'me' : 'p' + (i + 1);
      return { id, name: seat.name.trim() || seat.placeholder, cpu: seat.cpu, color: PALETTE[seat.color].c };
    });
    sounds.wake();
    newGame(players, S.setup.level, setupRules());
  }


  /* ---------- table ---------- */

  function renderSeats() {
    const G = game();
    if (!G) {
      $('seats').innerHTML = '';
      return;
    }
    $('tbl').classList.toggle('few', G.players.length <= 4);
    $('seats').innerHTML = G.players.map((p, pi) => {
      const info = seatInfo(G, pi);
      const mine = table.device && p.id === table.me;
      const badge = mine || p.cpu ? `<span class="tag cpu">${mine ? 'You' : 'CPU'}</span>` : '';
      const tag = info.tag ? `<span class="tag">${esc(info.tag)}</span>` : '';
      const backs = info.count ? `<span class="fan">${'<span></span>'.repeat(Math.min(info.count, 5))}<em>${info.count}</em></span>` : '';
      return `<div class="seat${info.on ? ' on' : ''}${info.out ? ' out' : ''}" style="--c:${colorOf(pi)}${seatSpot(pi, G.players.length)}"><i>${esc(initialOf(p.name))}</i><span><b>${esc(p.name)}${badge}${tag}</b><small>${esc(info.sub || '')}</small></span>${backs}</div>`;
    }).join('');
  }

  function initialOf(name) {
    const cpu = /^CPU (\d+)$/.exec(name);
    if (cpu) return cpu[1];
    return [...name.trim()][0].toUpperCase();
  }

  function sideSpot(pi, count) {
    const onLeft = Math.ceil(count / 2);
    const left = pi < onLeft;
    const row = left ? pi : pi - onLeft;
    const y = 3 + (row + 0.5) * 69 / Math.max(3, onLeft);
    return `;--x:${left ? 11.5 : 88.5}%;--y:${y.toFixed(2)}%`;
  }

  function seatSpot(pi, count) {
    if (table.kind !== 'big') return '';
    if (GAME.sides) return sideSpot(pi, count);
    const angle = (90 + (360 * pi) / count) * Math.PI / 180;
    const x = 50 + 41 * Math.cos(angle);
    const y = count <= 4 ? 49 + 42 * Math.sin(angle) : 48 + 40 * Math.sin(angle);
    return `;--x:${x.toFixed(2)}%;--y:${y.toFixed(2)}%`;
  }

  /* ---------- motion: cards fly from the player who played them ---------- */

  let seen = newSeen();

  function cardIds(box) {
    return new Set([...box.querySelectorAll('[data-id]')].map(el => el.dataset.id));
  }

  function showMoment() {
    const G = game();
    const now = G && G.moment;
    const fresh = now && seen.moment !== undefined && now.n !== seen.moment;
    seen.moment = now ? now.n : 0;
    const seat = fresh && $('seats').children[now.pi];
    if (!seat) return;
    const stamp = document.createElement('span');
    stamp.className = 'stamped';
    stamp.textContent = now.text;
    seat.appendChild(stamp);
    keepOnScreen(stamp, root.querySelector('.gamebody'));
    moments.big(stamp, { sound: now.sound });
    setTimeout(() => stamp.remove(), 1500);
  }

  function animateTable(from) {
    const G = game();
    const counts = G ? G.players.map((p, pi) => seatInfo(G, pi).count || 0) : [];
    const seatEls = [...$('seats').children];
    if (!REDUCED && G && seen.counts.length === counts.length) {
      counts.forEach((n, pi) => {
        const el = seatEls[pi];
        if (!el || n === seen.counts[pi]) return;
        el.classList.remove('bump', 'gain');
        void el.offsetWidth;
        el.classList.add(n > seen.counts[pi] ? 'gain' : 'bump');
      });
      $('center').querySelectorAll('[data-id]').forEach((el, k) => {
        if (seen.center.has(el.dataset.id)) return;
        const to = el.getBoundingClientRect();
        const scale = $('tbl').getBoundingClientRect().height / $('tbl').offsetHeight || 1;
        const dx = from ? (from.x - (to.left + to.width / 2)) / scale : 0;
        const dy = from ? (from.y - (to.top + to.height / 2)) / scale : -80;
        el.animate([
          { transform: `translate(${dx}px, ${dy}px) rotate(-25deg) scale(.55)`, opacity: 0.4 },
          { transform: 'translate(0, 0) rotate(4deg) scale(1.12)', opacity: 1, offset: 0.75 },
          { transform: 'none', opacity: 1 }
        ], { duration: 520, delay: k * 40, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
      });
    }
    seen.center = cardIds($('center'));
    seen.counts = counts;
  }

  function activeSeatPoint() {
    const el = $('seats').querySelector('.seat.on');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function render() {
    const G = game();
    const from = activeSeatPoint();
    $('stext').textContent = G ? youGrammar(G.msg) : 'Set up a game to begin.';
    if (G) $('sdot').style.setProperty('--c', colorOf(G.turn || 0));
    renderSeats();
    if (drawCenter) drawCenter($('center'), G);
    else $('center').innerHTML = G ? youGrammar(renderCenter(G)) : '';
    $('tbl').classList.toggle('alone', !!G && G.players.length === 1);
    animateTable(from);
    showMoment();
    renderPanel();
  }

  /* ---------- your hand on this screen ---------- */

  function handKey(view) {
    const hand = view.board && view.board.hand;
    return JSON.stringify([hand ? hand.cards.map(c => c.id) : [], !!view.turn]);
  }

  function panelHandler(run) {
    panelHandlers.push(run);
    return `data-h="${panelHandlers.length - 1}"`;
  }

  function actButton(b, extraAct) {
    const classes = ['act', b.alt ? 'alt' : '', b.warn ? 'warn' : '', b.paint ? 'paint' : '', b.shape ? 'shaped' : ''].join(' ');
    const paint = b.paint ? ` style="--c:${b.paint}"` : '';
    const name = b.paint || b.shape ? ` aria-label="${esc(b.label)}"` : '';
    const act = () => table.act({ ...b.act, ...(extraAct || {}) });
    const run = b.confirm ? () => ask(b.confirm, '', [{ label: b.label, primary: true, run: act }, { label: 'Keep playing' }]) : act;
    return `<button type="button" class="${classes}"${paint}${name} ${b.off ? 'disabled' : ''} ${panelHandler(run)}>${b.shape ? shapeHtml(b.shape) : ''}${esc(b.short || b.label)}</button>`;
  }

  function handHtml(hand, live) {
    const fresh = hand.cards.filter(c => !seen.hand.has(c.id)).map(c => c.id);
    seen.hand = new Set(hand.cards.map(c => c.id));
    const cards = hand.cards.map((card, k) => {
      const selected = pick.one === card.id || pick.many.has(card.id);
      const classes = [selected ? 'sel' : '', card.off && live ? 'dim' : '', fresh.includes(card.id) ? 'fresh' : ''].join(' ');
      const delay = fresh.includes(card.id) ? ` style="animation-delay:${Math.min(k, 12) * 45}ms"` : '';
      return `<button type="button" class="${classes}"${delay} aria-label="${esc(card.name || card.t + card.s)}" ${panelHandler(() => tapCard(hand, card))}>${cardHtml(card)}</button>`;
    });
    const rows = Math.ceil(cards.length / CARDS_IN_A_ROW) || 1;
    const each = Math.ceil(cards.length / rows);
    const rowsHtml = Array.from({ length: rows }, (_, row) => `<div class="handrow">${cards.slice(row * each, (row + 1) * each).join('')}</div>`).join('');
    return `<div class="hand" style="--n:${cards.length};--each:${each}">${rowsHtml}</div>`;
  }

  function tapCard(hand, card) {
    if (hand.pick === 'many') {
      if (pick.many.has(card.id)) pick.many.delete(card.id);
      else if (pick.many.size < (hand.max || 99)) pick.many.add(card.id);
    } else if (hand.pick === 'one') {
      if (card.off) return;
      if (hand.quick && card.moves && card.moves.length === 1) {
        pick.one = null;
        table.act(card.moves[0].act);
        return;
      }
      pick.one = pick.one === card.id ? null : card.id;
    }
    renderPanel();
  }

  /* Buttons that play the cards you picked. */
  function withCards(board) {
    if (!board || !board.hand || !board.multi) return [];
    const ids = [...pick.many];
    return board.multi.map(b => actButton({ ...b, off: b.off || ids.length < (b.min || 1) }, { cards: ids }));
  }

  function renderPanel() {
    const panel = $('panel');
    const me = viewer();
    if (me < 0) {
      panel.hidden = true;
      return;
    }
    const view = viewOf(me);
    if (!view) return;
    const onlyTable = view.board && view.board.onTable && !view.ask && !(view.buttons || []).length;
    if (onlyTable && !GAME.steady) {
      panel.hidden = true;
      return;
    }
    const key = handKey(view);
    if (key !== pick.key) pick = { key, one: null, many: new Set() };
    panelHandlers = [];
    const parts = [];
    const who = !table.device && humanCount() > 1 && view.turn ? `${game().players[me].name}: ` : '';
    const prompt = youGrammar(view.turn ? who + (view.prompt || 'Your turn') : view.prompt || '');
    if (prompt) parts.push(`<p class="prompt${view.turn ? ' on' : ''}">${esc(prompt)}</p>`);
    if (view.ask) parts.push(`<div class="ask"><h3>${esc(view.ask.title)}</h3><p>${esc(view.ask.text)}</p><div class="acts">${view.ask.buttons.map(b => actButton(b)).join('')}</div></div>`);
    const board = view.board;
    $('tbl').classList.toggle('hands', !!(board && board.hand));
    const chosen = board && board.hand && board.hand.cards.find(c => c.id === pick.one);
    const moves = (chosen && chosen.moves) || [];
    if (board && WIDGET_KINDS.includes(board.kind) && !board.onTable) parts.push(widgetHtml({ ...board, timer: null }, panelHandler, action => table.act(action)));
    if (board && board.kind === 'ticket') parts.push(ticketHtml(board, n => table.act({ a: 'mark', n })));
    if (board && board.hand) parts.push(handHtml(board.hand, view.turn));
    const buttons = [...moves.map(b => actButton(b)), ...withCards(board), ...(moves.length ? [] : (view.buttons || []).map(b => actButton(b)))];
    if (buttons.length) parts.push(`<div class="acts">${buttons.join('')}</div>`);
    keepFocus(panel);
    panel.innerHTML = parts.join('');
    countUp(panel);
    restoreFocus(panel);
    panel.hidden = false;
  }

  function ticketHtml(board, mark) {
    const called = new Set(board.called);
    const marked = new Set(board.marked);
    return `<div class="ticket">${board.cells.map(n => {
      if (!n) return '<span class="tc blank"></span>';
      const classes = ['tc', marked.has(n) ? 'mk' : '', called.has(n) ? 'cl' : ''].join(' ');
      return `<button type="button" class="${classes}" ${panelHandler(() => mark(n))}>${n}</button>`;
    }).join('')}</div>`;
  }

  /* ---------- test hook ---------- */

  ctx.inspect = () => ({ S: { get game() { return game(); } }, phoneView: viewOf, phoneAct: (seat, action) => table.act(action), render, newGame });

  /* ---------- events and boot ---------- */

  function goHome() {
    ctx.home();
  }

  function playAgain() {
    const G = game();
    newGame([...G.players.slice(1), G.players[0]], G.level, G.rules);
  }

  function tapCenter(e) {
    const target = e.target.closest('[data-act]');
    const me = viewer();
    if (!target || me < 0) return;
    sounds.wake();
    table.act(JSON.parse(target.dataset.act));
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (game()) closeAll();
      else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().over) ask('Start a new game?', 'This game will end.', [{ label: 'New game', primary: true, run: openSetup }, { label: 'Keep playing' }]);
      else openSetup();
    });
    $('countBox').addEventListener('click', e => {
      const b = e.target.closest('[data-n]');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save, allow: allowKind });
    $('center').addEventListener('click', tapCenter);
    watchInputs($('panel'), action => {
      if (viewer() >= 0) table.act(action);
    });
    $('levelSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-level]');
      if (!b) return;
      S.setup.level = +b.dataset.level;
      renderSetup();
      save();
    });
    $('optionsBox').addEventListener('click', e => {
      const b = e.target.closest('[data-rule]');
      if (!b) return;
      const rules = setupRules();
      const option = GAME.options.find(({ key }) => key === b.dataset.rule);
      const value = Number(b.dataset.value);
      S.setup.rules = { ...rules, [option.key]: option.many ? toggled(option, rules[option.key], value) : value };
      renderOptions();
      save();
    });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      startFromSetup();
    });
    $('cancelSetup').addEventListener('click', closeAll);
    $('rematch').addEventListener('click', playAgain);
    $('changePlayers').addEventListener('click', openSetup);
    $('panel').addEventListener('click', e => {
      const b = e.target.closest('[data-h]');
      if (!b || b.disabled) return;
      sounds.wake();
      const run = panelHandlers[+b.dataset.h];
      if (run) run(b);
    });
    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape' && !$('rules').hidden && game()) closeAll();
    });
  }

  /* ---------- the table ---------- */

  function show(G, before) {
    const fresh = !before || before.started !== G.started;
    if (fresh) {
      pick = newPick();
      seen = newSeen();
    }
    if (!G.over && !$('over').hidden) overlays.hideAll();
    render();
    if (G.over && (fresh || !before.over)) setTimeout(showOver, REDUCED || !before ? 0 : 900);
  }

  /* A saved game goes on, unless an older version saved it. */
  function goOn() {
    if (!S.game || !S.game.at) return false;
    table.restore(S.game);
    if (!S.game.over) table.resume();
    return true;
  }

  function openTable() {
    table.attach({ show, play, save });
    render();
    if (table.kind !== 'here') return;
    if (!goOn()) openSetup();
  }

  function wake() {
    render();
    if (game() && !anyOpen()) table.resume();
  }

  function start(data) {
    let loaded = isValid(data) ? data : null;
    try {
      loaded = loaded || JSON.parse(localStorage.getItem(STORE_KEY));
    } catch (e) {}
    if (isValid(loaded)) S = { ...defaultState(), ...loaded };
    S.setup = fixSetup(S.setup);
    $('title').textContent = GAME.title;
    $('tbl').classList.toggle('sides', !!GAME.sides);
    $('tbl').classList.toggle('solo', !!drawCenter);
    $('setupForm').classList.toggle('people', !!GAME.people);
    $('setupNote').hidden = engine.passAround;
    $('rulesBody').innerHTML = GAME.rules;
    bindEvents();
    openTable();
  }

  ctx.setup = openSetup;
  return { canTap, matchHtml, sounds, start, toast, viewer, wake };
}
