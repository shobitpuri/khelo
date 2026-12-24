import { cpuPace } from '../shared/pace.js';
import { FACE, PIPS } from '../shared/dice.js';
import { REDUCED, esc, ordinal, sleep } from '../shared/util.js';
import { createSound } from '../shared/sound.js';
import { confetti as launchConfetti } from '../shared/confetti.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { COLORS, FINISH, HOME_COLUMN, META, SAFE, STARS, START, TRACK, YARD, YARD_ORIGIN, turnsOf } from './board.js';
export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'ludo-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const STACK = {
    2: [[0, -0.2], [0, 0.2]],
    3: [[-0.17, -0.17], [-0.17, 0.17], [0.18, 0]],
    4: [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]]
  };
  const STEP_MS = REDUCED ? 60 : 150;

  const $ = id => root.getElementById(id);
  function defaultState() {
    return {
      setup: { count: 4, players: COLORS.map(color => ({ name: '', color })) },
      rules: { luckyDice: false, threeSixes: true, homeBonus: true, oneEnters: false },
      sound: true,
      lastRoll: 6,
      game: null
    };
  }

  let S = defaultState();
  let busy = false;
  const shown = {};
  const tokenEls = {};
  let cubeX = 0;
  let cubeY = 0;

  /* ---------- sound ---------- */

  const sound = createSound(() => S.sound);
  const wakeAudio = sound.wakeAudio;

  const tone = sound.tone;

  const sfx = {
    roll() { for (let i = 0; i < 7; i++) tone(180 + Math.random() * 260, 0.05, 'square', 0.025, i * 0.07); },
    step() { tone(700, 0.06, 'triangle', 0.05); },
    enter() { tone(440, 0.09, 'triangle', 0.07); tone(660, 0.12, 'triangle', 0.07, 0.08); },
    capture() { tone(520, 0.12, 'sawtooth', 0.05); tone(260, 0.25, 'sawtooth', 0.05, 0.1); },
    home() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, i * 0.09)); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.12)); },
    nope() { tone(160, 0.15, 'sine', 0.06); }
  };

  /* ---------- board ---------- */

  function star(cx, cy, radius, fill) {
    const points = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? radius * 0.45 : radius;
      points.push((cx + r * Math.cos(angle)).toFixed(3) + ',' + (cy + r * Math.sin(angle)).toFixed(3));
    }
    return `<polygon points="${points.join(' ')}" fill="${fill}"/>`;
  }

  function square(r, c, fill) {
    return `<rect x="${c}" y="${r}" width="1" height="1" fill="${fill}" stroke="#cdbfa6" stroke-width=".035"/>`;
  }

  function drawBoard() {
    const parts = ['<rect width="15" height="15" fill="#fffaf0"/>'];
    for (const color of COLORS) {
      const [y, x] = YARD_ORIGIN[color];
      const m = META[color];
      const wells = YARD[color].map(([r, c]) => `<circle cx="${c + 0.5}" cy="${r + 0.5}" r=".54" fill="${m.soft}" stroke="${m.c}" stroke-width=".07"/>`).join('');
      parts.push(`<g class="yard" id="yard-${color}"><rect x="${x}" y="${y}" width="6" height="6" fill="${m.c}"/><rect class="pulse" x="${x}" y="${y}" width="6" height="6" fill="#fff"/><rect x="${x + 0.7}" y="${y + 0.7}" width="4.6" height="4.6" rx=".6" fill="#fffaf0"/>${wells}</g>`);
    }
    TRACK.forEach(([r, c], index) => {
      const owner = COLORS.find(color => START[color] === index);
      parts.push(square(r, c, owner ? META[owner].c : '#fffaf0'));
      if (owner) parts.push(star(c + 0.5, r + 0.5, 0.3, '#ffffff'));
      if (STARS.includes(index)) parts.push(star(c + 0.5, r + 0.5, 0.34, '#c9b99e'));
    });
    for (const color of COLORS) {
      HOME_COLUMN[color].forEach(([r, c]) => parts.push(square(r, c, META[color].c)));
    }
    parts.push(`<polygon points="6,6 7.5,7.5 6,9" fill="${META.red.c}"/>`);
    parts.push(`<polygon points="6,6 9,6 7.5,7.5" fill="${META.green.c}"/>`);
    parts.push(`<polygon points="9,6 9,9 7.5,7.5" fill="${META.yellow.c}"/>`);
    parts.push(`<polygon points="6,9 9,9 7.5,7.5" fill="${META.blue.c}"/>`);
    parts.push('<path d="M6 6L9 9M9 6L6 9" stroke="#fffaf0" stroke-width=".06"/>');
    $('boardSvg').innerHTML = parts.join('');
  }

  /* ---------- panels and die ---------- */

  function buildPanels() {
    const html = COLORS.map(color => {
      const m = META[color];
      return `<section class="panel" id="panel-${color}" style="grid-area:${color};--c:${m.c};--d:${m.d};--on:${m.on}">
        <div class="who"><span class="chip"></span><div><b class="pname"></b><span class="dots"><i></i><i></i><i></i><i></i></span><span class="sub"></span></div></div>
        <div class="slot"></div></section>`;
    }).join('');
    $('table').insertAdjacentHTML('afterbegin', html);

    const faces = [1, 2, 3, 4, 5, 6].map(v => {
      const pips = PIPS[v].map(n => `<i style="grid-area:${Math.ceil(n / 3)}/${(n - 1) % 3 + 1}"></i>`).join('');
      return `<span class="face f${v}">${pips}</span>`;
    }).join('');
    const box = document.createElement('div');
    box.className = 'diebox';
    box.id = 'dieBox';
    box.innerHTML = `<button class="die" id="die" type="button" aria-label="Roll the dice"><span class="cube" id="cube">${faces}</span></button><span class="hint" id="hint"></span>`;
    root.querySelector('.gamebody').appendChild(box);
    box.hidden = true;
  }

  function showFace(value, spin) {
    const [fx, fy] = FACE[value];
    if (spin) {
      cubeX = Math.ceil(cubeX / 360) * 360 + 720 + fx;
      cubeY = Math.ceil(cubeY / 360) * 360 + 360 + fy;
    } else {
      cubeX = fx;
      cubeY = fy;
    }
    $('cube').style.transform = `rotateX(${cubeX}deg) rotateY(${cubeY}deg)`;
  }

  /* ---------- game rules ---------- */

  const game = () => S.game;
  const current = () => S.game.players[S.game.turn];

  function canMove(progress, roll) {
    if (progress < 0) return roll === 6 || (S.rules.oneEnters && roll === 1);
    if (progress >= 56) return false;
    return progress + roll <= 56;
  }

  function legalTokens(color, roll) {
    const result = [];
    S.game.tokens[color].forEach((progress, i) => {
      if (canMove(progress, roll)) result.push(i);
    });
    return result;
  }

  function nameOf(color) {
    return S.game.players.find(p => p.color === color).name;
  }

  function say(text) {
    S.game.msg = text;
  }

  function startGame(players) {
    const first = players[0].color;
    const seat = p => (turnsOf(p.color) - turnsOf(first) + 4) % 4;
    const order = [...players].sort((a, b) => seat(a) - seat(b));
    const tokens = {};
    order.forEach(p => { tokens[p.color] = [-1, -1, -1, -1]; });
    S.game = { players: order, turn: 0, tokens, dice: null, awaiting: false, sixes: 0, ranks: [], over: false, msg: '', dry: {} };
    say(`${order[0].name} goes first. Roll the dice.`);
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
    G.awaiting = false;
    do {
      G.turn = (G.turn + 1) % G.players.length;
    } while (G.ranks.includes(current().color));
    say(`${current().name}'s turn. Roll the dice.`);
  }

  function randomUnit() {
    try {
      return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    } catch (e) {
      return Math.random();
    }
  }

  function victimsFor(color, from, roll) {
    const to = from < 0 ? 0 : from + roll;
    if (to > 50) return [];
    const square = (START[color] + to) % 52;
    if (SAFE.has(square)) return [];
    const found = [];
    for (const p of S.game.players) {
      if (p.color === color) continue;
      for (const other of S.game.tokens[p.color]) {
        if (other >= 0 && other <= 50 && (START[p.color] + other) % 52 === square) found.push(other);
      }
    }
    return found;
  }

  function isStuck(color) {
    return S.game.tokens[color].every(p => p < 0 || p === 56);
  }

  function rollWeight(color, value) {
    const G = game();
    const tokens = G.tokens[color];
    const moves = legalTokens(color, value);
    let weight = moves.length ? 1 : 0.55;
    let furthestVictim = -1;
    for (const i of moves) {
      for (const progress of victimsFor(color, tokens[i], value)) {
        furthestVictim = Math.max(furthestVictim, progress);
      }
      if (tokens[i] + value === 56) weight += 0.5;
    }
    if (furthestVictim >= 0) weight += 1.8 + furthestVictim / 50 * 1.4;
    if (value === 6 && isStuck(color)) weight += 0.5 * (G.dry[color] || 0);
    if (value === 6 && S.rules.threeSixes && G.sixes === 2) weight *= 0.5;
    if (value === S.lastRoll) weight *= 0.45;
    return weight;
  }

  function chooseRoll(color) {
    if (!S.rules.luckyDice) return 1 + Math.floor(randomUnit() * 6);
    const weights = [1, 2, 3, 4, 5, 6].map(value => rollWeight(color, value));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let pick = randomUnit() * total;
    for (let value = 1; value <= 6; value++) {
      pick -= weights[value - 1];
      if (pick < 0) return value;
    }
    return 6;
  }

  async function roll(byCpu) {
    const G = game();
    if (busy || !G || G.over || G.awaiting || G.dice !== null) return;
    if (byCpu !== true && current().cpu) return;
    busy = true;
    wakeAudio();
    const player = current();
    G.dry = G.dry || {};
    const value = chooseRoll(player.color);
    const dryRoll = isStuck(player.color) && value !== 6;
    G.dry[player.color] = dryRoll ? (G.dry[player.color] || 0) + 1 : 0;
    G.dice = value;
    G.rolled = G.rolled || {};
    G.rolled[player.color] = (G.rolled[player.color] || 0) + 1;
    S.lastRoll = value;
    G.sixes = value === 6 ? G.sixes + 1 : 0;
    render();
    sfx.roll();
    const die = $('die');
    if (!REDUCED) die.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-16px)' }, { transform: 'translateY(0)' }], { duration: 650, easing: 'ease-out' });
    showFace(value, true);
    await sleep(REDUCED ? 150 : 780);

    if (S.rules.threeSixes && value === 6 && G.sixes >= 3) {
      say(`${player.name} rolled three 6s in a row. Turn passes.`);
      online.event({ big: 'THREE SIXES!', text: `${player.name} loses the turn`, color: META[player.color].c, ids: [player.id] });
      sfx.nope();
      render();
      await sleep(1400);
      nextTurn();
      finishStep();
      return;
    }

    const moves = legalTokens(player.color, value);
    if (moves.length === 0) {
      say(`${player.name} rolled a ${value}. No moves, turn passes.`);
      sfx.nope();
      render();
      await sleep(1300);
      nextTurn();
      finishStep();
      return;
    }

    const spots = moves.map(i => G.tokens[player.color][i]);
    const allSame = spots.every(p => p === spots[0]);
    if (moves.length === 1 || allSame) {
      say(`${player.name} rolled a ${value}.`);
      render();
      await sleep(REDUCED ? 100 : 380);
      busy = false;
      await moveToken(player.color, moves[0]);
      return;
    }

    G.awaiting = true;
    say(`${player.name} rolled a ${value}. Pick a token to move.`);
    finishStep();
  }

  function hop(el) {
    if (REDUCED) return;
    el.firstChild.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-30%)' }, { transform: 'translateY(0)' }], { duration: STEP_MS, easing: 'ease-out' });
  }

  function captureAt(color, progress) {
    if (progress > 50) return [];
    const square = (START[color] + progress) % 52;
    if (SAFE.has(square)) return [];
    const victims = [];
    for (const p of S.game.players) {
      if (p.color === color) continue;
      S.game.tokens[p.color].forEach((other, i) => {
        if (other >= 0 && other <= 50 && (START[p.color] + other) % 52 === square) {
          S.game.tokens[p.color][i] = -1;
          victims.push({ color: p.color, i });
        }
      });
    }
    return victims;
  }

  async function moveToken(color, i) {
    const G = game();
    if (busy || !G || G.dice === null) return;
    const value = G.dice;
    const from = G.tokens[color][i];
    if (!canMove(from, value)) return;
    busy = true;
    G.awaiting = false;
    const key = color + i;
    const el = tokenEls[key];
    el.classList.add('moving');

    const to = from < 0 ? 0 : from + value;
    const path = [];
    if (from < 0) {
      path.push(0);
    } else {
      for (let p = from + 1; p <= to; p++) path.push(p);
    }
    for (const p of path) {
      shown[key] = p;
      renderTokens();
      hop(el);
      if (from < 0) sfx.enter(); else sfx.step();
      await sleep(STEP_MS);
    }
    delete shown[key];
    G.tokens[color][i] = to;
    el.classList.remove('moving');

    const victims = captureAt(color, to);
    const name = nameOf(color);
    let again = value === 6;
    let message = `${name} rolled a 6. Roll again.`;

    if (victims.length) {
      again = true;
      const who = [...new Set(victims.map(v => nameOf(v.color)))].join(' and ');
      message = `${name} cut ${who}! Roll again.`;
      toast(`${name} cut ${who}!`);
      online.event({ big: 'CUT!', text: `${name} cut ${who}`, color: META[color].c, ids: [idOf(color), ...victims.map(v => idOf(v.color))] });
      if (!REDUCED) $('board').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 360 });
      victims.forEach(v => tokenEls[v.color + v.i].classList.add('sent'));
      setTimeout(() => root.querySelectorAll('.tok.sent').forEach(t => t.classList.remove('sent')), 700);
      sfx.capture();
    }

    if (to === 56) {
      sfx.home();
      if (!G.tokens[color].every(p => p === 56)) online.event({ big: 'HOME!', text: `${name} got a token home`, color: META[color].c, ids: [idOf(color)] });
      if (S.rules.homeBonus) {
        again = true;
        message = `${name} got a token home. Roll again.`;
      }
    }

    G.dice = null;

    if (G.tokens[color].every(p => p === 56)) {
      G.ranks.push(color);
      const left = G.players.filter(p => !G.ranks.includes(p.color));
      if (left.length <= 1) {
        if (left.length) G.ranks.push(left[0].color);
        G.over = true;
        say(`${nameOf(G.ranks[0])} wins!`);
        online.event({ big: 'WINNER!', text: `${nameOf(G.ranks[0])} wins Ludo`, color: META[G.ranks[0]].c, ids: [idOf(G.ranks[0])], win: true });
        finishStep();
        showOver();
        return;
      }
      toast(`${name} finished ${ordinal(G.ranks.length)}!`);
      online.event({ big: `${ordinal(G.ranks.length).toUpperCase()} PLACE!`, text: `${name} got all four tokens home`, color: META[color].c, ids: [idOf(color)] });
      confetti();
      sfx.win();
      nextTurn();
      finishStep();
      return;
    }

    if (again) {
      say(message);
    } else {
      nextTurn();
    }
    finishStep();
  }

  function finishStep() {
    busy = false;
    render();
    save();
  }

  function pick(color, i) {
    const G = game();
    if (!G || busy || !G.awaiting || current().cpu) return;
    if (color !== current().color) return;
    if (!canMove(G.tokens[color][i], G.dice)) {
      sfx.nope();
      return;
    }
    moveToken(color, i);
  }

  /* ---------- computer players ---------- */

  let cpuTimer = 0;

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (!ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen() || !current().cpu) return;
    cpuTimer = setTimeout(cpuAct, (G.awaiting ? 550 : 800) * cpuPace());
  }

  function cpuAct() {
    const G = game();
    if (!G || G.over || busy || anyOpen() || !current().cpu) return;
    if (G.awaiting) {
      moveToken(current().color, bestToken(current().color, G.dice));
    } else if (G.dice === null) {
      roll(true);
    }
  }

  function threatsAt(color, progress) {
    if (progress < 0 || progress > 50) return 0;
    const square = (START[color] + progress) % 52;
    if (SAFE.has(square)) return 0;
    let threats = 0;
    for (const p of S.game.players) {
      if (p.color === color || S.game.ranks.includes(p.color)) continue;
      for (const other of S.game.tokens[p.color]) {
        if (other < 0 || other > 50) continue;
        const gap = (square - (START[p.color] + other) % 52 + 52) % 52;
        if (gap >= 1 && gap <= 6 && other + gap <= 50) threats += 1;
      }
    }
    return threats;
  }

  function bestToken(color, roll) {
    const options = legalTokens(color, roll);
    let best = options[0];
    let bestScore = -Infinity;
    for (const i of options) {
      const from = S.game.tokens[color][i];
      const to = from < 0 ? 0 : from + roll;
      let score = to / 10;
      if (from < 0) score += 45;
      if (to === 56) score += 70;
      else if (to > 50 && from <= 50) score += 35;
      if (to <= 50) {
        const victims = victimsFor(color, from, roll);
        if (victims.length) score += 90 + Math.max(...victims) / 2;
        if (SAFE.has((START[color] + to) % 52)) score += 18;
        score -= threatsAt(color, to) * 28;
      }
      score += threatsAt(color, from) * 22;
      score += Math.random() * 4;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  /* ---------- rendering ---------- */

  function buildTokens() {
    const box = $('tokens');
    for (const key in tokenEls) delete tokenEls[key];
    box.innerHTML = '';
    if (!S.game) return;
    for (const p of S.game.players) {
      const m = META[p.color];
      for (let i = 0; i < 4; i++) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'tok';
        el.style.setProperty('--c', m.c);
        el.style.setProperty('--d', m.d);
        el.innerHTML = '<span class="pawn"></span>' + (online.active ? `<b class="tnum">${i + 1}</b>` : '');
        el.addEventListener('click', () => pick(p.color, i));
        box.appendChild(el);
        tokenEls[p.color + i] = el;
      }
    }
  }

  function placeOf(color, i) {
    const key = color + i;
    const progress = key in shown ? shown[key] : S.game.tokens[color][i];
    if (progress < 0) return { cell: YARD[color][i], kind: 'yard', progress };
    if (progress >= 56) return { cell: FINISH[color][i], kind: 'home', progress };
    if (progress > 50) return { cell: HOME_COLUMN[color][progress - 51], kind: 'column', progress };
    return { cell: TRACK[(START[color] + progress) % 52], kind: 'track', progress };
  }

  function describe(color, i, place) {
    const base = `${META[color].label} token ${i + 1}`;
    if (place.kind === 'yard') return `${base}, in the yard`;
    if (place.kind === 'home') return `${base}, home`;
    return `${base}, ${56 - place.progress} steps from home`;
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
    const movable = G.awaiting && !current().cpu ? legalTokens(active, G.dice) : [];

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
    for (const color of COLORS) {
      const panel = $('panel-' + color);
      const player = G && G.players.find(p => p.color === color);
      panel.classList.toggle('off', !player);
      panel.classList.toggle('on', color === active);
      panel.querySelector('.pname').innerHTML = player ? esc(player.name) + (player.cpu && !/cpu/i.test(player.name) ? '<span class="badge">CPU</span>' : '') : 'Empty seat';
      const home = player ? G.tokens[color].filter(p => p === 56).length : 0;
      panel.querySelectorAll('.dots i').forEach((dot, i) => dot.classList.toggle('f', i < home));
      const rank = player ? G.ranks.indexOf(color) : -1;
      let sub = '';
      if (player) sub = rank >= 0 ? `Finished ${ordinal(rank + 1)}` : `${home} of 4 home`;
      panel.querySelector('.sub').textContent = sub;
      const yard = $('yard-' + color);
      yard.classList.toggle('off', !!G && !player);
      yard.classList.toggle('on', color === active);
    }

    const box = $('dieBox');
    if (active) {
      const slot = $('panel-' + active).querySelector('.slot');
      if (box.parentNode !== slot) slot.appendChild(box);
      box.hidden = false;
      const cpuTurn = !!current().cpu;
      const canRoll = !busy && !G.awaiting && G.dice === null && !cpuTurn;
      $('die').disabled = !canRoll;
      $('die').classList.toggle('ready', canRoll);
      $('hint').textContent = cpuTurn ? 'CPU playing' : canRoll ? 'Tap to roll' : G.awaiting ? 'Pick a token' : '\u00a0';
    } else {
      box.hidden = true;
    }

    if (G) {
      $('stext').textContent = G.msg;
      const dotColor = G.over ? META[G.ranks[0]].c : META[current().color].c;
      $('sdot').style.setProperty('--c', dotColor);
    }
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
    $('rLucky').checked = S.rules.luckyDice;
    $('rThree').checked = S.rules.threeSixes;
    $('rHome').checked = S.rules.homeBonus;
    $('rOne').checked = S.rules.oneEnters;
  }

  function chooseColor(i, color) {
    const players = S.setup.players;
    const j = players.findIndex(p => p.color === color);
    players[j].color = players[i].color;
    players[i].color = color;
    renderSetup();
    const again = $('rows').querySelector(`.swatch[data-i="${i}"][data-c="${color}"]`);
    if (again) again.focus();
    save();
  }

  function showOver() {
    const G = game();
    const winner = G.ranks[0];
    $('overTitle').textContent = `${nameOf(winner)} wins!`;
    $('podium').innerHTML = G.ranks.map((color, i) => {
      const m = META[color];
      return `<li style="--c:${m.c};--on:${m.on}"><span class="place">${ordinal(i + 1)}</span><span class="pc"></span><b>${esc(nameOf(color))}</b></li>`;
    }).join('');
    openOverlay('over');
    confetti();
    sfx.win();
  }

  const toast = createToast($('toast'));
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
    return data && data.setup && Array.isArray(data.setup.players) && data.rules;
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  function bindEvents() {
    $('die').addEventListener('click', () => roll(false));
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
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
    $('rows').addEventListener('click', e => {
      const b = e.target.closest('.swatch');
      if (b) chooseColor(+b.dataset.i, b.dataset.c);
      const kind = e.target.closest('[data-kind]');
      if (kind) {
        S.setup.players[+kind.dataset.i].cpu = kind.dataset.kind === 'cpu';
        renderSetup();
        $('rows').querySelector(`[data-kind="${kind.dataset.kind}"][data-i="${kind.dataset.i}"]`).focus();
        save();
      }
    });
    $('rows').addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      S.setup.players[+i].name = e.target.value;
      save();
    });
    const ruleInputs = { rLucky: 'luckyDice', rThree: 'threeSixes', rHome: 'homeBonus', rOne: 'oneEnters' };
    for (const id in ruleInputs) {
      $(id).addEventListener('change', e => {
        S.rules[ruleInputs[id]] = e.target.checked;
        save();
      });
    }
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
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('confirm').hidden) closeAll();
        return;
      }
      if (anyOpen() || !S.game || S.game.over) return;
      const t = e.composedPath()[0];
      if (t.matches('input, textarea, select')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        const isToken = t.classList.contains('tok');
        if (t.tagName === 'BUTTON' && !isToken) return;
        if (isToken && S.game.awaiting) return;
        e.preventDefault();
        roll();
        return;
      }
      if (/^[1-4]$/.test(e.key)) pick(current().color, +e.key - 1);
    });
  }

  /* ---------- online ---------- */

  function phoneDice(player, live) {
    const G = game();
    const mine = current() === player;
    const value = mine && G.dice !== null ? G.dice : (S.lastRoll || 6);
    let note = '';
    if (!mine && !G.over) note = `${current().name} is playing`;
    if (mine && G.awaiting) note = 'Now move a token';
    return { kind: 'dice', key: 'ludo-' + player.color, roll: (G.rolled || {})[player.color] || 0, values: [value], live, act: { a: 'roll' }, note };
  }

  function tokenHint(color, progress, roll) {
    if (progress < 0) return 'Out!';
    if (progress + roll === 56) return 'Home!';
    if (victimsFor(color, progress, roll).length) return 'Cut!';
    const square = (START[color] + progress + roll) % 52;
    if (progress + roll <= 50 && SAFE.has(square)) return 'Safe ★';
    return '';
  }

  function phoneTokens(player, live) {
    const G = game();
    const color = player.color;
    const movable = live ? legalTokens(color, G.dice) : [];
    const tokens = G.tokens[color].map((progress, i) => {
      let where = `${56 - progress} to go`;
      if (progress < 0) where = 'In the yard';
      if (progress === 56) where = 'Home';
      const can = movable.includes(i);
      return { n: i + 1, where, progress: Math.max(0, Math.round(progress / 56 * 100)), home: progress === 56, can, hint: can ? tokenHint(color, progress, G.dice) : '' };
    });
    return { kind: 'tokens', color: META[color].c, live, act: { a: 'pick' }, tokens };
  }

  const ONLINE_COLORS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: COLORS };
  const idOf = color => (S.game.players.find(p => p.color === color) || {}).id;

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
      view.me = { name: player.name, color: META[color].c, sub: `${G.tokens[color].filter(p => p === 56).length} of 4 home` };
      const myTurn = !G.over && !busy && !player.cpu && current() === player;
      const canRoll = myTurn && !G.awaiting && G.dice === null;
      const canPick = myTurn && G.awaiting;
      view.turn = myTurn;
      if (canRoll) view.prompt = 'Your turn!';
      if (canPick) view.prompt = `You rolled a ${G.dice}. Pick a token.`;
      if (!myTurn && !G.over && current() === player && G.dice !== null) view.prompt = G.awaiting ? 'Your move' : `You rolled a ${G.dice}!`;
      view.board = { kind: 'stack', parts: [phoneDice(player, canRoll), phoneTokens(player, canPick)] };
      return view;
    },
    act(id, action) {
      const G = game();
      if (!G || G.over || current().id !== id || current().cpu) return;
      if (action.a === 'roll') roll(false);
      if (action.a === 'pick') pick(current().color, action.i);
    }
  };

  online.adapter.options = [
    { key: 'luckyDice', label: 'Lucky dice', sub: 'More cuts and comebacks', value: defaultState().rules.luckyDice },
    { key: 'threeSixes', label: 'Three 6s lose the turn', sub: '', value: defaultState().rules.threeSixes },
    { key: 'homeBonus', label: 'Extra roll for getting home', sub: '', value: defaultState().rules.homeBonus },
    { key: 'oneEnters', label: 'A 1 also leaves the yard', sub: '', value: defaultState().rules.oneEnters }
  ];

  online.adapter.snapshot = () => S;
  online.adapter.tableOnly = true;
  online.adapter.apply = state => {
    const before = S.game;
    S = { ...state, sound: false };
    if (!before || !S.game || JSON.stringify(before.players) !== JSON.stringify(S.game.players)) buildTokens();
    closeAll();
    render();
    if (S.game && S.game.dice !== null && (!before || before.dice === null)) showFace(S.game.dice, true);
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
    buildPanels();
    bindEvents();
    renderSound();
    showFace(S.lastRoll || 6, false);

    if (S.game) {
      try {
        if (S.game.dice !== null && !S.game.awaiting) S.game.dice = null;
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
