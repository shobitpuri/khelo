/* ---------- shared card-table kit ---------- */

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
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
const asCpu = name => (/cpu/i.test(name) ? name : name + ' (CPU)');
const SEAT_COLORS = ['#e03a3e', '#1e9e57', '#f5b800', '#2563e0', '#8b45c7', '#f0781e', '#0b7285', '#d6467f', '#5c940d', '#8d5a3b', '#3fa7dd', '#495057'];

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
  if (!desc) return `<span class="crd back ${extra || ''}"></span>`;
  return `<span class="crd${desc.colr ? ' colr' : ''} ${extra || ''}" style="--bg:${desc.bg};--ink2:${desc.c}"><b>${esc(desc.t)}</b><i>${esc(desc.s)}</i></span>`;
}

/* ---------- sound ---------- */

let audio = null;

function wakeAudio() {
  if (!S.sound) return;
  try {
    audio = audio || new AudioContext();
    if (audio.state === 'suspended') audio.resume();
  } catch (e) {
    audio = null;
  }
}

function tone(freq, duration, type, volume, delay) {
  if (!S.sound || !audio) return;
  const t = audio.currentTime + (delay || 0);
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(volume || 0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + duration);
}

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
  return { setup: { name: '', cpus: GAME.defaultCpus, level: 2 }, sound: true, game: null };
}

let S = defaultState();
let busy = false;
let cpuTimer = 0;
let pick = { key: '', one: null, many: new Set() };
let panelHandlers = [];

const game = () => S.game;
const viewer = () => (online.active || !S.game ? -1 : S.game.players.findIndex(p => !p.cpu));
const colorOf = pi => SEAT_COLORS[pi % SEAT_COLORS.length];

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
  } catch (e) {}
}

function isValid(data) {
  return data && data.setup && typeof data.setup.cpus === 'number';
}

function newGame(players, level) {
  clearTimeout(cpuTimer);
  busy = false;
  S.game = {
    players: players.map(p => ({ id: p.id, name: p.name, cpu: !!p.cpu })),
    level: level || 2,
    turn: 0,
    over: false,
    msg: ''
  };
  setupGame(S.game);
  pick = { key: '', one: null, many: new Set() };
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

function openOverlay(id) {
  OVERLAYS.forEach(o => { $(o).hidden = o !== id; });
}

function closeAll() {
  OVERLAYS.forEach(o => { $(o).hidden = true; });
  scheduleCpu();
}

const anyOpen = () => OVERLAYS.some(o => !$(o).hidden);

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

let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = youGrammar(text);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function confetti() {
  if (REDUCED) return;
  const pieces = [];
  for (let n = 0; n < 80; n++) {
    const left = Math.random() * 100;
    const drift = Math.round((Math.random() - 0.5) * 200);
    const spin = Math.round(Math.random() * 900);
    const duration = (1.8 + Math.random() * 1.6).toFixed(2);
    const delay = (Math.random() * 0.5).toFixed(2);
    pieces.push(`<i style="left:${left}%;background:${SEAT_COLORS[n % 6]};--x:${drift}px;--r:${spin}deg;animation-duration:${duration}s;animation-delay:${delay}s"></i>`);
  }
  const box = $('confetti');
  box.innerHTML = pieces.join('');
  setTimeout(() => { box.innerHTML = ''; }, 4200);
}

function renderSound() {
  $('soundBtn').setAttribute('aria-pressed', String(S.sound));
  $('soundLbl').textContent = S.sound ? 'Sound on' : 'Sound off';
  $('waves').toggleAttribute('hidden', !S.sound);
  $('mute').toggleAttribute('hidden', S.sound);
}

/* ---------- setup: you against the computer ---------- */

function cpuChoices() {
  const choices = [];
  for (let n = GAME.min - 1; n <= GAME.max - 1; n++) {
    if (!GAME.counts || GAME.counts.includes(n + 1)) choices.push(n);
  }
  return choices;
}

function renderSetup() {
  const choices = cpuChoices();
  if (!choices.includes(S.setup.cpus)) S.setup.cpus = choices.includes(GAME.defaultCpus) ? GAME.defaultCpus : choices[0];
  $('cpuCount').textContent = S.setup.cpus;
  $('cpuLess').disabled = S.setup.cpus === choices[0];
  $('cpuMore').disabled = S.setup.cpus === choices[choices.length - 1];
  $('levelField').hidden = !GAME.levels;
  $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === S.setup.level)));
}

function openSetup() {
  $('myName').value = S.setup.name;
  renderSetup();
  $('cancelSetup').hidden = !(S.game && !S.game.over);
  openOverlay('setup');
}

function stepCpus(direction) {
  const choices = cpuChoices();
  const at = choices.indexOf(S.setup.cpus);
  S.setup.cpus = choices[Math.max(0, Math.min(choices.length - 1, at + direction))];
  renderSetup();
}

function startFromSetup() {
  S.setup.name = $('myName').value.trim();
  const players = [{ id: 'me', name: S.setup.name || 'You', cpu: false }];
  for (let k = 1; k <= S.setup.cpus; k++) players.push({ id: 'cpu' + k, name: 'CPU ' + k, cpu: true });
  wakeAudio();
  newGame(players, S.setup.level);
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
    return `<div class="seat${info.on ? ' on' : ''}${info.out ? ' out' : ''}" style="--c:${colorOf(pi)}"><i></i><span><b>${esc(p.name)}${badge}${tag}</b><small>${esc(info.sub || '')}</small></span>${backs}</div>`;
  }).join('');
}

function render() {
  const G = game();
  $('stext').textContent = G ? youGrammar(G.msg) : 'Set up a game to begin.';
  if (G) $('sdot').style.setProperty('--c', colorOf(G.turn || 0));
  renderSeats();
  $('center').innerHTML = G ? youGrammar(renderCenter(G)) : '';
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
  return `<div class="hand">${hand.cards.map(card => {
    const selected = pick.one === card.id || pick.many.has(card.id);
    const classes = [selected ? 'sel' : '', card.off && live ? 'dim' : ''].join(' ');
    return `<button type="button" class="${classes}" aria-label="${esc(card.name || card.t + card.s)}" ${panelHandler(() => tapCard(hand, card))}>${face(card)}</button>`;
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
  const key = handKey(view);
  if (key !== pick.key) pick = { key, one: null, many: new Set() };
  panelHandlers = [];
  const parts = [];
  const prompt = youGrammar(view.turn ? view.prompt || 'Your turn' : view.prompt || view.status || '');
  if (prompt) parts.push(`<p class="prompt${view.turn ? ' on' : ''}">${esc(prompt)}</p>`);
  if (view.ask) parts.push(`<div class="ask"><h3>${esc(view.ask.title)}</h3><p>${esc(view.ask.text)}</p><div class="acts">${view.ask.buttons.map(b => actButton(b)).join('')}</div></div>`);
  const board = view.board;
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
  panel.innerHTML = parts.join('');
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
  const G = game();
  if (!G || G.over || busy || anyOpen()) return;
  const pi = cpuTurn(G);
  if (pi < 0) return;
  cpuTimer = setTimeout(() => {
    const H = game();
    if (H !== G || H.over || busy || anyOpen() || cpuTurn(H) !== pi) return;
    cpuPlay(H, pi);
  }, typeof cpuDelay === 'function' ? cpuDelay(G) : GAME.cpuDelay || 900);
}

/* ---------- online play ---------- */

online.adapter = {
  start(seats, options) {
    newGame(seats.map(seat => ({ id: seat.id, name: seat.name, cpu: seat.cpu })), options.level);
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
    if (pi < 0) return { status: G.msg, buttons: [] };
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

/* ---------- test hook ---------- */

if (typeof ctx !== 'undefined') ctx.inspect = () => ({ S, phoneView, phoneAct, render, newGame });

/* ---------- events and boot ---------- */

function goHome() {
  if (window.parent !== window) window.parent.postMessage({ type: 'open-menu' }, '*');
  else location.href = 'index.html';
}

function playAgain() {
  const G = game();
  newGame([...G.players.slice(1), G.players[0]], G.level);
}

function bindEvents() {
  $('homeBtn').addEventListener('click', goHome);
  document.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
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
  $('cpuLess').addEventListener('click', () => stepCpus(-1));
  $('cpuMore').addEventListener('click', () => stepCpus(1));
  $('levelSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    S.setup.level = +b.dataset.level;
    renderSetup();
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
  $('title').textContent = GAME.title;
  if (GAME.panelFirst) $('tbl').classList.add('panel-first');
  $('logo').innerHTML = GAME.logo;
  $('setupLead').textContent = GAME.lead;
  $('rulesBody').innerHTML = GAME.rules;
  $('cpuLabel').textContent = GAME.cpuLabel || 'Computer players';
  if (GAME.note) $('setupNote').textContent = GAME.note;
  if (GAME.startLabel) $('startBtn').textContent = GAME.startLabel;
  bindEvents();
  renderSound();
  window.claude?.hot?.snapshot?.(() => S);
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
