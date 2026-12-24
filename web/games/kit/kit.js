import { cpuPace } from '../shared/pace.js';
import { cardHtml, deckHtml, pileHtml } from '../shared/cards.js';
import { REDUCED, asCpu, esc, ordinal, sleep } from '../shared/util.js';
import '../shared/match.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { WIDGET_KINDS, keepFocus, restoreFocus, watchInputs, widgetHtml } from '../shared/widgets.js';
import { youGrammar } from '../shared/wording.js';
import { showResults } from '../shared/results.js';
import { PALETTE, bindSeats, countTabsHtml, cpuName, seatRowsHtml } from '../shared/seats.js';

const CARDS_IN_A_ROW = 9;

export function createKit(root, ctx, spec) {
  const { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay, hideSecrets } = spec;

  /* ---------- shared card-table kit ---------- */

  const $ = id => root.getElementById(id);
  const winsText = name => (name === 'You' ? 'You win!' : `${name} wins!`);

  const SEAT_COLORS = PALETTE.map(p => p.c);

  function randomInt(n) {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);
    return value[0] % n;
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* ---------- standard deck ---------- */

  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_SYMBOL = { S: '\u2660\uFE0E', H: '\u2665\uFE0E', D: '\u2666\uFE0E', C: '\u2663\uFE0E' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const suitOf = id => id[0];
  const rankOf = id => Number(id.slice(1));
  const rankText = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const cardName = id => rankText(rankOf(id)) + SUIT_SYMBOL[suitOf(id)];

  function fullDeck() {
    const deck = [];
    for (const s of SUITS) {
      for (let r = 1; r <= 13; r++) deck.push(s + r);
    }
    return deck;
  }

  function stdFace(id) {
    const red = suitOf(id) === 'H' || suitOf(id) === 'D';
    return { id, t: rankText(rankOf(id)), s: SUIT_SYMBOL[suitOf(id)], c: red ? '#d32f2f' : '#1b1b1b', bg: '#fffdf7' };
  }

  function face(desc, extra) {
    return cardHtml(desc, extra);
  }

  /* ---------- sound ---------- */

  const sounds = createSounds(() => S.sound && !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });
  const wakeAudio = sounds.wake;

  const sfx = {
    card: () => online.event({ sound: 'card' }),
    deal: () => online.event({ sound: 'card' }),
    good: () => online.event({ sound: 'good' }),
    bad: () => online.event({ sound: 'bad' }),
    chip: () => online.event({ sound: 'chip' }),
    tap: () => online.event({ sound: 'piece' }),
    pencil: () => online.event({ sound: 'pencil' }),
    nope() {},
    win: () => online.event({ sound: 'win' })
  };

  /* ---------- state ---------- */

  function defaultState() {
    return { setup: defaultSetup(), sound: true, game: null };
  }

  let S = defaultState();
  let busy = false;
  let cpuTimer = 0;
  let pick = { key: '', one: null, many: new Set() };
  let panelHandlers = [];

  const game = () => S.game;
  function viewer() {
    const G = S.game;
    if (online.device && G) return G.players.findIndex(p => p.id === online.me);
    if (online.active || !G) return -1;
    if (GAME.hotseat && !G.over && G.players[G.turn] && !G.players[G.turn].cpu) return G.turn;
    return G.players.findIndex(p => !p.cpu);
  }

  const viewOf = pi => (online.device ? S.view : phoneView(pi));

  function doAct(pi, action) {
    if (online.device) online.send(action);
    else phoneAct(pi, action);
  }

  const clock = () => (online.clock ? online.clock() : Date.now());

  function matchHtml(deadline, seconds) {
    const left = Math.max(0, (deadline - clock()) / 1000);
    return `<khelo-match left="${left.toFixed(1)}" total="${seconds}"></khelo-match>`;
  }

  function canTap(G) {
    if (online.active || G.over || G.players[G.turn].cpu) return false;
    return !online.device || G.turn === viewer();
  }

  const humanCount = () => (S.game ? S.game.players.filter(p => !p.cpu).length : 0);
  function colorOf(pi) {
    const player = S.game && S.game.players[pi];
    return (player && player.color) || SEAT_COLORS[pi % SEAT_COLORS.length];
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(S));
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
      players: Array.from({ length: GAME.max }, (_, i) => ({ name: '', color: i % PALETTE.length, cpu: i > 0 })),
      level: 2,
      rules: {}
    };
  }

  function fixSetup(setup) {
    const fresh = defaultSetup();
    if (!setup || !Array.isArray(setup.players) || setup.players.length !== GAME.max) return { ...fresh, level: (setup && setup.level) || 2, rules: (setup && setup.rules) || {} };
    if (!seatCounts().includes(setup.count)) setup.count = fresh.count;
    if (!GAME.hotseat) setup.players.forEach((p, i) => { p.cpu = i > 0; });
    return setup;
  }

  function newGame(players, level, rules) {
    clearTimeout(cpuTimer);
    busy = false;
    S.game = {
      players: players.map(p => ({ id: p.id, name: p.name, cpu: !!p.cpu, color: p.color })),
      level: level || 2,
      rules: rules || {},
      turn: 0,
      over: false,
      msg: ''
    };
    setupGame(S.game);
    pick = { key: '', one: null, many: new Set() };
    seen = { center: new Set(), counts: [], hand: new Set(), moment: undefined };
    closeAll();
    render();
    save();
  }

  function say(text) {
    S.game.msg = text;
  }

  function finish(order, title, notes) {
    const G = game();
    G.over = true;
    G.podium = order.map(pi => ({ pi, note: notes ? notes(pi) : '' }));
    G.overTitle = title;
    render();
    save();
    setTimeout(showOver, REDUCED ? 0 : 900);
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'over'];
  const overlays = createOverlays($, OVERLAYS, { focus: false });
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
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

  function showOver() {
    const G = game();
    if (!G || !G.over) return;
    const rows = G.podium.map(({ pi, note }) => ({ name: G.players[pi].name, colour: colorOf(pi), note }));
    showResults(root, { title: G.overTitle || 'Game over', text: youGrammar(G.msg), colour: rows.length ? rows[0].colour : '', rows });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: rows.length ? rows[0].colour : '#ffb81c' });
  }

  const toast = createToast($('toast'), youGrammar);
  function renderSound() {
    $('soundBtn').setAttribute('aria-pressed', String(S.sound));
    $('soundLbl').textContent = S.sound ? 'Sound on' : 'Sound off';
    $('waves').toggleAttribute('hidden', !S.sound);
    $('mute').toggleAttribute('hidden', S.sound);
  }

  /* ---------- setup: you against the computer ---------- */

  function setupRules() {
    const rules = {};
    (GAME.options || []).forEach(o => { rules[o.key] = o.key in (S.setup.rules || {}) ? S.setup.rules[o.key] : o.value; });
    return rules;
  }

  function renderOptions() {
    const rules = setupRules();
    $('optionsBox').innerHTML = (GAME.options || []).map(o => `<fieldset class="field"><legend>${esc(o.label)}</legend><div class="seg" style="grid-template-columns:repeat(${o.choices.length},1fr)">${o.choices.map(([label, value]) => `<button type="button" data-rule="${o.key}" data-value="${value}" aria-pressed="${rules[o.key] === value}">${esc(label)}</button>`).join('')}</div></fieldset>`).join('');
  }

  function visibleSeats() {
    const seats = S.setup.players.slice(0, S.setup.count);
    const people = seats.filter(p => !p.cpu).length;
    return seats.map((p, i) => {
      const placeholder = p.cpu ? cpuName(i) : people === 1 ? 'You' : `Player ${i + 1}`;
      return { ...p, placeholder, locked: !GAME.hotseat };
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
    $('cancelSetup').hidden = !(S.game && !S.game.over);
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
    wakeAudio();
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
      const mine = online.device && p.id === online.me;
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
    if (!online.active) return '';
    if (GAME.sides) return sideSpot(pi, count);
    const angle = (90 + (360 * pi) / count) * Math.PI / 180;
    const x = 50 + 41 * Math.cos(angle);
    const y = count <= 4 ? 49 + 42 * Math.sin(angle) : 48 + 40 * Math.sin(angle);
    return `;--x:${x.toFixed(2)}%;--y:${y.toFixed(2)}%`;
  }

  /* ---------- motion: cards fly from the player who played them ---------- */

  let seen = { center: new Set(), counts: [], hand: new Set(), moment: undefined };

  function cardIds(box) {
    return new Set([...box.querySelectorAll('[data-id]')].map(el => el.dataset.id));
  }

  function moment(pi, text, sound = 'big') {
    const G = game();
    G.moment = { n: ((G.moment && G.moment.n) || 0) + 1, pi, text, sound };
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
    $('center').innerHTML = G ? youGrammar(renderCenter(G)) : '';
    animateTable(from);
    showMoment();
    renderPanel();
    scheduleCpu();
    online.changed();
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
    const classes = ['act', b.alt ? 'alt' : '', b.warn ? 'warn' : '', b.paint ? 'paint' : ''].join(' ');
    const paint = b.paint ? ` style="--c:${b.paint}" aria-label="${esc(b.label)}"` : '';
    const run = () => doAct(viewer(), { ...b.act, ...(extraAct || {}) });
    return `<button type="button" class="${classes}"${paint} ${b.off ? 'disabled' : ''} ${panelHandler(run)}>${esc(b.short || b.label)}</button>`;
  }

  function handHtml(hand, live) {
    const fresh = hand.cards.filter(c => !seen.hand.has(c.id)).map(c => c.id);
    seen.hand = new Set(hand.cards.map(c => c.id));
    const cards = hand.cards.map((card, k) => {
      const selected = pick.one === card.id || pick.many.has(card.id);
      const classes = [selected ? 'sel' : '', card.off && live ? 'dim' : '', fresh.includes(card.id) ? 'fresh' : ''].join(' ');
      const delay = fresh.includes(card.id) ? ` style="animation-delay:${Math.min(k, 12) * 45}ms"` : '';
      return `<button type="button" class="${classes}"${delay} aria-label="${esc(card.name || card.t + card.s)}" ${panelHandler(() => tapCard(hand, card))}>${face(card)}</button>`;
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
        doAct(viewer(), card.moves[0].act);
        return;
      }
      pick.one = pick.one === card.id ? null : card.id;
    }
    renderPanel();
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
    if (onlyTable) {
      panel.hidden = true;
      return;
    }
    const key = handKey(view);
    if (key !== pick.key) pick = { key, one: null, many: new Set() };
    panelHandlers = [];
    const parts = [];
    const who = humanCount() > 1 && view.turn ? `${game().players[me].name}: ` : '';
    const prompt = youGrammar(view.turn ? who + (view.prompt || 'Your turn') : view.prompt || '');
    if (prompt) parts.push(`<p class="prompt${view.turn ? ' on' : ''}">${esc(prompt)}</p>`);
    if (view.ask) parts.push(`<div class="ask"><h3>${esc(view.ask.title)}</h3><p>${esc(view.ask.text)}</p><div class="acts">${view.ask.buttons.map(b => actButton(b)).join('')}</div></div>`);
    const board = view.board;
    $('tbl').classList.toggle('hands', !!(board && board.hand));
    const chosen = board && board.hand && board.hand.cards.find(c => c.id === pick.one);
    const moves = (chosen && chosen.moves) || [];
    if (board && WIDGET_KINDS.includes(board.kind) && !board.onTable) parts.push(widgetHtml({ ...board, timer: null }, panelHandler, action => doAct(me, action)));
    if (board && board.kind === 'ticket') parts.push(ticketHtml(board, n => doAct(me, { a: 'mark', n })));
    if (board && board.hand) {
      parts.push(handHtml(board.hand, view.turn));
      if (moves.length) parts.push(`<div class="acts">${moves.map(b => actButton(b)).join('')}</div>`);
      if (board.multi && board.multi.length) {
        const ids = [...pick.many];
        parts.push(`<div class="acts">${board.multi.map(b => actButton({ ...b, off: b.off || ids.length < (b.min || 1) }, { cards: ids })).join('')}</div>`);
      }
    }
    if (view.buttons && view.buttons.length && !moves.length) parts.push(`<div class="acts">${view.buttons.map(b => actButton(b)).join('')}</div>`);
    keepFocus(panel);
    panel.innerHTML = parts.join('');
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

  /* ---------- computer turns ---------- */

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (online.device || !ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen()) return;
    const pi = cpuTurn(G);
    if (pi < 0) return;
    cpuTimer = setTimeout(() => {
      const H = game();
      if (H !== G || H.over || busy || anyOpen() || cpuTurn(H) !== pi) return;
      if (!ctx.active()) return;
      cpuPlay(H, pi);
    }, typeof cpuDelay === 'function' ? cpuDelay(G) : (GAME.cpuDelay || 900) * cpuPace());
  }

  /* ---------- online play ---------- */

  online.adapter = {
    options: GAME.options || [],
    start(seats, options) {
      newGame(seats.map(seat => ({ id: seat.id, name: seat.name, cpu: seat.cpu })), options.level, options.rules);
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
      const pi = G.players.findIndex(p => p.id === id);
      if (pi < 0) {
        const sample = phoneView(0);
        let table = sample.board && sample.board.kind === 'cards' ? { kind: 'cards', table: sample.board.table } : null;
        if (sample.board && sample.board.public) table = { ...sample.board, live: false };
        return { status: G.msg, board: table, buttons: [] };
      }
      return phoneView(pi);
    },
    act(id, action) {
      const G = game();
      if (!G || G.over || !action) return;
      const pi = G.players.findIndex(p => p.id === id);
      if (pi < 0 || G.players[pi].cpu) return;
      phoneAct(pi, action);
    }
  };

  if (hideSecrets) {
    online.adapter.snapshot = id => {
      const G = game();
      if (!G) return null;
      return { level: G.level, game: { ...G, ...hideSecrets(G, G.players.findIndex(p => p.id === id)) } };
    };
    online.adapter.tableOnly = true;
    online.adapter.play = () => Promise.resolve();
    online.adapter.apply = (state, view) => {
      if (!state) return;
      const wasOver = S.game && S.game.over;
      S.game = state.game;
      S.view = view;
      if (!S.game.over && !$('over').hidden) overlays.hideAll();
      render();
      if (S.game.over && !wasOver) setTimeout(showOver, REDUCED ? 0 : 900);
    };
  }

  /* ---------- test hook ---------- */

  ctx.inspect = () => ({ S, phoneView, phoneAct, render, newGame, step: () => cpuPlay(S.game, cpuTurn(S.game)) });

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
    if (!target || me < 0 || busy) return;
    wakeAudio();
    doAct(me, JSON.parse(target.dataset.act));
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (S.game) closeAll();
      else openSetup();
    });
    $('soundBtn').addEventListener('click', () => {
      S.sound = !S.sound;
      renderSound();
      wakeAudio();
      save();
    });
    $('newBtn').addEventListener('click', () => {
      if (S.game && !S.game.over) ask('Start a new game?', 'This game will end.', [{ label: 'New game', primary: true, run: openSetup }, { label: 'Keep playing' }]);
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
      if (viewer() >= 0) doAct(viewer(), action);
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
      S.setup.rules = { ...setupRules(), [b.dataset.rule]: Number(b.dataset.value) };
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
      wakeAudio();
      const run = panelHandlers[+b.dataset.h];
      if (run) run();
    });
    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape' && !$('rules').hidden && S.game) closeAll();
    });
  }

  function start(data) {
    let loaded = isValid(data) ? data : null;
    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (e) {}
    }
    if (isValid(loaded)) S = { ...defaultState(), ...loaded };
    S.setup = fixSetup(S.setup);
    $('title').textContent = GAME.title;
    $('tbl').classList.toggle('sides', !!GAME.sides);
    $('setupNote').hidden = GAME.hotseat;
    $('rulesBody').innerHTML = GAME.rules;
    bindEvents();
    if (online.device) {
      S.sound = online.loud;
      S.game = null;
    }
    renderSound();
    if (online.device) return;
    if (S.game) {
      try {
        if (typeof restoreGame === 'function') restoreGame(S.game);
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

  return {
    REDUCED,
    $,
    esc,
    sleep,
    ordinal,
    winsText,
    youGrammar,
    asCpu,
    SEAT_COLORS,
    randomInt,
    shuffle,
    SUITS,
    SUIT_SYMBOL,
    SUIT_NAME,
    suitOf,
    rankOf,
    rankText,
    cardName,
    fullDeck,
    stdFace,
    face,
    pileHtml,
    deckHtml,
    sfx,
    game,
    viewer,
    colorOf,
    save,
    newGame,
    say,
    finish,
    openOverlay,
    closeAll,
    anyOpen,
    ask,
    toast,
    moment,
    matchHtml,
    canTap,
    render,
    scheduleCpu,
    start,
    get S() { return S; },
    get busy() { return busy; },
    set busy(value) { busy = value; }
  };
}
