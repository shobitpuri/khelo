import { cpuPace } from '../shared/pace.js';
import { cardHtml } from '../shared/cards.js';
import { REDUCED, asCpu, esc, ordinal, sleep } from '../shared/util.js';
import { createSound } from '../shared/sound.js';
import { confetti as launchConfetti } from '../shared/confetti.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { WIDGET_KINDS, keepFocus, restoreFocus, watchInputs, widgetHtml } from '../shared/widgets.js';
import { PALETTE, countTabsHtml, seatRowsHtml, swapColor } from '../shared/seats.js';

export function createKit(root, ctx, spec) {
  const { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay } = spec;

  /* ---------- shared card-table kit ---------- */

  const $ = id => root.getElementById(id);
  const winsText = name => (name === 'You' ? 'You win!' : `${name} wins!`);

  function youGrammar(text) {
    return String(text)
      .replace(/\bYou's\b/g, 'Your')
      .replace(/\bYou is\b/g, 'You are')
      .replace(/\bYou has\b/g, 'You have')
      .replace(/\bYou was\b/g, 'You were')
      .replace(/\bYou (go|pass)es\b/g, 'You $1')
      .replace(/\bYou ([a-z]+[^s'])s\b/g, 'You $1');
  }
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

  const sound = createSound(() => S.sound);
  const wakeAudio = sound.wakeAudio;

  const tone = sound.tone;

  const sfx = {
    card: () => tone(520, 0.08, 'triangle', 0.07),
    deal: () => [0, 0.06, 0.12].forEach(d => tone(440, 0.05, 'triangle', 0.05, d)),
    good: () => [523, 659, 784].forEach((f, k) => tone(f, 0.16, 'triangle', 0.08, k * 0.08)),
    bad: () => [330, 262].forEach((f, k) => tone(f, 0.22, 'sawtooth', 0.05, k * 0.12)),
    nope: () => tone(160, 0.15, 'square', 0.05),
    win: () => [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.28, 'triangle', 0.09, k * 0.12))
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
    if (online.active || !G) return -1;
    if (GAME.hotseat && !G.over && G.players[G.turn] && !G.players[G.turn].cpu) return G.turn;
    return G.players.findIndex(p => !p.cpu);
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
    seen = { center: new Set(), counts: [], hand: new Set() };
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
    $('overTitle').textContent = G.overTitle || 'Game over';
    $('overText').textContent = youGrammar(G.msg);
    $('podium').innerHTML = G.podium.map((row, place) => `<li style="--c:${colorOf(row.pi)}"><span class="place">${ordinal(place + 1)}</span><span class="pc"></span><b>${esc(G.players[row.pi].name)}</b><small>${esc(row.note)}</small></li>`).join('');
    openOverlay('over');
    confetti();
    sfx.win();
  }

  const toast = createToast($('toast'), youGrammar);
  function confetti() {
    launchConfetti($('confetti'), SEAT_COLORS, 80);
  }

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
    let cpus = 0;
    return seats.map((p, i) => {
      if (p.cpu) cpus += 1;
      const placeholder = p.cpu ? `CPU ${cpus}` : people === 1 ? 'You' : `Player ${i + 1}`;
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

  function chooseKind(i, cpu) {
    const seats = S.setup.players.slice(0, S.setup.count);
    const lastPerson = cpu && seats.filter(p => !p.cpu).length === 1 && !seats[i].cpu;
    if (lastPerson) {
      toast('At least one person has to play');
      return;
    }
    S.setup.players[i].cpu = cpu;
    renderSetup();
    save();
  }

  function onSeatClick(e) {
    const swatch = e.target.closest('.swatch');
    if (swatch) {
      swapColor(S.setup.players, +swatch.dataset.i, +swatch.dataset.c);
      renderSetup();
      const again = $('rows').querySelector(`.swatch[data-i="${swatch.dataset.i}"][data-c="${swatch.dataset.c}"]`);
      if (again) again.focus();
      save();
    }
    const kind = e.target.closest('[data-kind]');
    if (kind && !kind.disabled) chooseKind(+kind.dataset.i, kind.dataset.kind === 'cpu');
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
    $('seats').innerHTML = G.players.map((p, pi) => {
      const info = seatInfo(G, pi);
      const badge = p.cpu && !/cpu/i.test(p.name) ? '<span class="tag">CPU</span>' : '';
      const tag = info.tag ? `<span class="tag">${esc(info.tag)}</span>` : '';
      const backs = info.count ? `<span class="fan">${'<span></span>'.repeat(Math.min(info.count, 5))}<em>${info.count}</em></span>` : '';
      return `<div class="seat${info.on ? ' on' : ''}${info.out ? ' out' : ''}" style="--c:${colorOf(pi)}${seatSpot(pi, G.players.length)}"><i>${esc(initialOf(p.name))}</i><span><b>${esc(p.name)}${badge}${tag}</b><small>${esc(info.sub || '')}</small></span>${backs}</div>`;
    }).join('');
  }

  function tableSeats(G) {
    if (!online.table) return undefined;
    return G.players.map((p, pi) => {
      const info = seatInfo(G, pi);
      return { name: p.name, color: colorOf(pi), sub: info.sub || '', on: !!info.on, out: !!info.out };
    });
  }

  function initialOf(name) {
    const cpu = /^CPU (\d+)$/.exec(name);
    if (cpu) return cpu[1];
    return [...name.trim()][0].toUpperCase();
  }

  function seatSpot(pi, count) {
    if (!online.active) return '';
    const angle = (90 + (360 * pi) / count) * Math.PI / 180;
    const x = 50 + 43 * Math.cos(angle);
    const y = 50 + 41 * Math.sin(angle);
    return `;--x:${x.toFixed(2)}%;--y:${y.toFixed(2)}%`;
  }

  /* ---------- motion: cards fly from the player who played them ---------- */

  let seen = { center: new Set(), counts: [], hand: new Set() };

  function cardIds(box) {
    return new Set([...box.querySelectorAll('[data-id]')].map(el => el.dataset.id));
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
    const classes = ['act', b.alt ? 'alt' : '', b.warn ? 'warn' : ''].join(' ');
    const run = () => phoneAct(viewer(), { ...b.act, ...(extraAct || {}) });
    return `<button type="button" class="${classes}" ${b.off ? 'disabled' : ''} ${panelHandler(run)}>${esc(b.label)}</button>`;
  }

  function handHtml(hand, live) {
    const fresh = hand.cards.filter(c => !seen.hand.has(c.id)).map(c => c.id);
    seen.hand = new Set(hand.cards.map(c => c.id));
    return `<div class="hand" style="--n:${hand.cards.length}">${hand.cards.map((card, k) => {
      const selected = pick.one === card.id || pick.many.has(card.id);
      const classes = [selected ? 'sel' : '', card.off && live ? 'dim' : '', fresh.includes(card.id) ? 'fresh' : ''].join(' ');
      const delay = fresh.includes(card.id) ? ` style="animation-delay:${Math.min(k, 12) * 45}ms"` : '';
      return `<button type="button" class="${classes}"${delay} aria-label="${esc(card.name || card.t + card.s)}" ${panelHandler(() => tapCard(hand, card))}>${face(card)}</button>`;
    }).join('')}</div>`;
  }

  function tapCard(hand, card) {
    if (hand.pick === 'many') {
      if (pick.many.has(card.id)) pick.many.delete(card.id);
      else if (pick.many.size < (hand.max || 99)) pick.many.add(card.id);
    } else if (hand.pick === 'one') {
      if (card.off) return;
      if (hand.quick && card.moves && card.moves.length === 1) {
        pick.one = null;
        phoneAct(viewer(), card.moves[0].act);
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
    const view = phoneView(me);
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
    const prompt = youGrammar(view.turn ? who + (view.prompt || 'Your turn') : view.prompt || view.status || '');
    if (prompt) parts.push(`<p class="prompt${view.turn ? ' on' : ''}">${esc(prompt)}</p>`);
    if (view.ask) parts.push(`<div class="ask"><h3>${esc(view.ask.title)}</h3><p>${esc(view.ask.text)}</p><div class="acts">${view.ask.buttons.map(b => actButton(b)).join('')}</div></div>`);
    const board = view.board;
    if (board && WIDGET_KINDS.includes(board.kind) && !board.onTable) parts.push(widgetHtml(board, panelHandler, action => phoneAct(me, action)));
    if (board && board.kind === 'ticket') parts.push(ticketHtml(board, n => phoneAct(me, { a: 'mark', n })));
    if (board && board.hand) {
      parts.push(handHtml(board.hand, view.turn));
      const chosen = board.hand.cards.find(c => c.id === pick.one);
      if (chosen && chosen.moves) parts.push(`<div class="acts">${chosen.moves.map(b => actButton(b)).join('')}</div>`);
      if (board.multi && board.multi.length) {
        const ids = [...pick.many];
        parts.push(`<div class="acts">${board.multi.map(b => actButton({ ...b, off: b.off || ids.length < (b.min || 1) }, { cards: ids })).join('')}</div>`);
      }
    }
    if (view.buttons && view.buttons.length) parts.push(`<div class="acts">${view.buttons.map(b => actButton(b)).join('')}</div>`);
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
    if (!ctx.active()) return;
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
        return { status: G.msg, board: table, buttons: [], seats: tableSeats(G) };
      }
      return { ...phoneView(pi), seats: tableSeats(G) };
    },
    act(id, action) {
      const G = game();
      if (!G || G.over || !action) return;
      const pi = G.players.findIndex(p => p.id === id);
      if (pi < 0 || G.players[pi].cpu) return;
      phoneAct(pi, action);
    }
  };

  /* ---------- test hook ---------- */

  ctx.inspect = () => ({ S, phoneView, phoneAct, render, newGame });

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
    phoneAct(me, JSON.parse(target.dataset.act));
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
    $('rows').addEventListener('click', onSeatClick);
    $('rows').addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      S.setup.players[+i].name = e.target.value;
      save();
    });
    $('center').addEventListener('click', tapCenter);
    watchInputs($('panel'), action => {
      if (viewer() >= 0) phoneAct(viewer(), action);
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
    $('againBtn').addEventListener('click', playAgain);
    $('setupBtn').addEventListener('click', openSetup);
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
    if (GAME.panelFirst) $('tbl').classList.add('panel-first');
    $('logo').innerHTML = GAME.logo;
    $('setupLead').textContent = GAME.hotseat
      ? 'Choose how many are playing, then give each seat a name and a colour. Pick CPU to let the computer play a seat.'
      : 'Choose how many are playing, then give each seat a name and a colour. You play seat 1 and the computer plays the rest.';
    $('rulesBody').innerHTML = GAME.rules;
    if (GAME.note) $('setupNote').textContent = GAME.note;
    bindEvents();
    renderSound();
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
    confetti,
    render,
    scheduleCpu,
    start,
    get S() { return S; },
    get busy() { return busy; },
    set busy(value) { busy = value; }
  };
}
