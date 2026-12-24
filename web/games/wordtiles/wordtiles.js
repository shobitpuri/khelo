import { cpuPace } from '../shared/pace.js';
import { REDUCED, asCpu, esc, ordinal, sleep } from '../shared/util.js';
import { createSound } from '../shared/sound.js';
import { confetti as launchConfetti } from '../shared/confetti.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { WORDS, loadWords } from './words.js';
import { ALPHABET, CENTER, COUNTS, PREMIUM, SIZE, VALUES, analyse } from './board.js';
import { chooseCpuMove, findMoves } from './finder.js';

export const preload = loadWords;

export function mount(root, ctx) {
  const COLORS = ['red', 'green', 'yellow', 'blue'];
  const META = {
    red:    { label: 'Red',    c: '#e03a3e', d: '#a51f25', on: '#ffffff' },
    green:  { label: 'Green',  c: '#1e9e57', d: '#0f6b39', on: '#ffffff' },
    yellow: { label: 'Yellow', c: '#f5b800', d: '#b07f00', on: '#2b1d00' },
    blue:   { label: 'Blue',   c: '#2563e0', d: '#163f9c', on: '#ffffff' }
  };
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'words-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 2, players: COLORS.map((color, i) => ({ name: '', color, cpu: i === 1 })), level: 2 },
      sound: true,
      game: null
    };
  }

  let S = defaultState();
  let busy = false;
  let tentative = [];
  let selectedRack = -1;
  let swapping = null;
  let revealed = -1;
  let pendingBlank = null;
  let drag = null;
  let cpuShow = [];

  const game = () => S.game;
  const current = () => S.game.players[S.game.turn];
  const humans = () => S.game.players.filter(p => !p.cpu).length;
  const ready = () => !!WORDS;

  /* ---------- sound ---------- */

  const sound = createSound(() => S.sound);
  const wakeAudio = sound.wakeAudio;

  const tone = sound.tone;

  const sfx = {
    tap() { tone(330, 0.05, 'triangle', 0.08); },
    play() { [392, 523, 659].forEach((f, i) => tone(f, 0.14, 'triangle', 0.07, i * 0.07)); },
    bingo() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, i * 0.09)); },
    nope() { tone(160, 0.15, 'sine', 0.06); }
  };

  /* ---------- game flow ---------- */

  function newBag() {
    const bag = [];
    for (const l in COUNTS) for (let k = 0; k < COUNTS[l]; k++) bag.push(l);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  }

  function refill(p) {
    const G = game();
    while (p.rack.length < 7 && G.bag.length) p.rack.push(G.bag.pop());
  }

  function startGame(players, level) {
    clearTimeout(cpuTimer);
    S.game = {
      players: players.map(p => ({ ...p, score: 0, rack: [] })),
      board: Array(SIZE * SIZE).fill(null),
      bag: newBag(),
      turn: 0,
      level,
      scoreless: 0,
      firstMove: true,
      last: [],
      log: [],
      over: false,
      msg: ''
    };
    S.game.players.forEach(refill);
    resetTurnState();
    revealed = -1;
    closeAll();
    render();
    save();
  }

  function resetTurnState() {
    tentative = [];
    selectedRack = -1;
    swapping = null;
    pendingBlank = null;
    cpuShow = [];
  }

  function rackLeft(p) {
    return p.rack.reduce((sum, l) => sum + VALUES[l], 0);
  }

  function finishGame(outPlayer) {
    const G = game();
    let pool = 0;
    G.players.forEach(p => {
      const left = rackLeft(p);
      p.score -= left;
      p.leftover = left;
      pool += left;
    });
    if (outPlayer) outPlayer.score += pool;
    G.over = true;
    const best = [...G.players].sort((a, b) => b.score - a.score);
    if (best.length > 1 && best[0].score === best[1].score) online.event({ big: 'TIE!', text: `Tied on ${best[0].score} points`, color: '#8b45c7', ids: [] });
    else online.event({ big: 'WINNER!', text: `${best[0].name} wins with ${best[0].score} points`, color: META[best[0].color].c, ids: [best[0].id], win: true });
    resetTurnState();
    render();
    save();
    setTimeout(showOver, REDUCED ? 0 : 600);
  }

  function nextTurn() {
    const G = game();
    if (G.scoreless >= 6) {
      G.log.unshift({ who: -1, text: 'Six scoreless turns in a row. Game over.' });
      finishGame(null);
      return;
    }
    G.turn = (G.turn + 1) % G.players.length;
    resetTurnState();
    render();
    save();
  }

  function commitPlay(player, placed, result) {
    const G = game();
    placed.forEach(t => {
      G.board[t.sq] = { l: t.l, b: t.b };
    });
    placed.forEach(t => {
      const i = player.rack.indexOf(t.b ? '?' : t.l);
      if (i >= 0) player.rack.splice(i, 1);
    });
    player.score += result.score;
    G.firstMove = false;
    G.scoreless = 0;
    G.last = placed.map(t => t.sq);
    const main = result.words.map(w => w.word.toUpperCase()).join(', ');
    G.log.unshift({ who: G.turn, text: main, score: result.score });
    refill(player);
    if (result.bingo) {
      online.event({ big: 'BINGO!', text: `${player.name} used all seven tiles: ${main} for ${result.score}`, color: META[player.color].c, ids: [player.id] });
    } else if (result.score >= 30) {
      online.event({ big: `${result.score} POINTS!`, text: `${player.name} played ${main}`, color: META[player.color].c, ids: [player.id] });
    }
    if (result.bingo) {
      sfx.bingo();
      toast(`${player.name} used all seven tiles: +50 bonus!`);
    } else {
      sfx.play();
    }
    if (!player.rack.length && !G.bag.length) {
      finishGame(player);
      return;
    }
    nextTurn();
  }

  function playHuman() {
    const G = game();
    if (busy || !G || G.over || current().cpu || !ready()) return;
    const placed = tentative.map(t => ({ sq: t.sq, l: t.l, b: t.b }));
    const result = analyse(G.board, placed, G.firstMove);
    if (!result.ok) {
      sfx.nope();
      return;
    }
    const player = current();
    const rackBefore = [...player.rack];
    tentative.forEach(t => { rackBefore[t.rackIndex] = null; });
    player.rack = rackBefore.filter(x => x !== null).concat(tentative.map(t => (t.b ? '?' : t.l)));
    commitPlay(player, placed, result);
  }

  function passTurn(by) {
    const G = game();
    if (busy || !G || G.over) return;
    G.scoreless += 1;
    G.log.unshift({ who: G.turn, text: by || 'Passed', score: 0 });
    nextTurn();
  }

  function swapTiles(indices) {
    const G = game();
    const p = current();
    if (G.bag.length < 7 || !indices.length) return;
    const out = indices.map(i => p.rack[i]);
    p.rack = p.rack.filter((_, i) => !indices.includes(i));
    refill(p);
    G.bag.push(...out);
    for (let i = G.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [G.bag[i], G.bag[j]] = [G.bag[j], G.bag[i]];
    }
    passTurn(`Swapped ${out.length} ${out.length === 1 ? 'tile' : 'tiles'}`);
  }

  /* ---------- placing tiles ---------- */

  function freeSquare(sq) {
    const G = game();
    return !G.board[sq] && !tentative.some(t => t.sq === sq);
  }

  function place(rackIndex, sq) {
    const p = current();
    const letter = p.rack[rackIndex];
    if (letter === '?') {
      pendingBlank = { rackIndex, sq };
      openLetters();
      return;
    }
    tentative.push({ sq, rackIndex, l: letter, b: false });
    selectedRack = -1;
    sfx.tap();
    render();
  }

  function takeBack(sq) {
    tentative = tentative.filter(t => t.sq !== sq);
    render();
  }

  function rackUsed(i) {
    return tentative.some(t => t.rackIndex === i);
  }

  function canAct() {
    const G = game();
    return G && !G.over && !busy && !current().cpu && ready() && !anyOpen() && (humans() < 2 || revealed === G.turn);
  }

  function tapSquare(sq) {
    if (!canAct() || swapping) return;
    const t = tentative.find(x => x.sq === sq);
    if (t) {
      takeBack(sq);
      return;
    }
    if (selectedRack >= 0 && freeSquare(sq)) place(selectedRack, sq);
  }

  function tapRack(i) {
    if (!canAct()) return;
    if (swapping) {
      swapping.has(i) ? swapping.delete(i) : swapping.add(i);
      render();
      return;
    }
    if (rackUsed(i)) return;
    selectedRack = selectedRack === i ? -1 : i;
    sfx.tap();
    render();
  }

  /* ---------- dragging ---------- */

  function pointerDown(e) {
    if (!canAct() || swapping) return;
    const rackTile = e.target.closest('.rtile');
    const boardSq = e.target.closest('.sq');
    let source = null;
    if (rackTile && !rackUsed(+rackTile.dataset.i)) source = { kind: 'rack', index: +rackTile.dataset.i, el: rackTile };
    else if (boardSq && tentative.some(t => t.sq === +boardSq.dataset.sq)) source = { kind: 'board', sq: +boardSq.dataset.sq, el: boardSq };
    if (!source) {
      if (boardSq) tapSquare(+boardSq.dataset.sq);
      return;
    }
    drag = { ...source, x: e.clientX, y: e.clientY, started: false, size: source.el.getBoundingClientRect().width };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function pointerMove(e) {
    if (!drag) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.started = true;
      const letter = drag.kind === 'rack' ? current().rack[drag.index] : tentative.find(t => t.sq === drag.sq).l;
      const ghost = document.createElement('div');
      ghost.className = 'ghostTile rtile';
      ghost.id = 'ghostTile';
      ghost.style.width = Math.max(drag.size, 40) + 'px';
      ghost.style.height = Math.max(drag.size, 40) + 'px';
      ghost.innerHTML = tileFace(letter, drag.kind === 'board' && tentative.find(t => t.sq === drag.sq).b);
      root.querySelector('.gamebody').appendChild(ghost);
    }
    const ghost = $('ghostTile');
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
  }

  function pointerUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    const ghost = $('ghostTile');
    if (ghost) ghost.remove();
    if (!d.started) {
      if (d.kind === 'rack') tapRack(d.index);
      else tapSquare(d.sq);
      return;
    }
    const hit = root.elementFromPoint(e.clientX, e.clientY);
    const sqEl = hit && hit.closest('.sq');
    const onRack = hit && hit.closest('#rack');
    if (d.kind === 'rack' && sqEl && freeSquare(+sqEl.dataset.sq)) {
      place(d.index, +sqEl.dataset.sq);
    } else if (d.kind === 'board' && sqEl && freeSquare(+sqEl.dataset.sq)) {
      tentative.find(t => t.sq === d.sq).sq = +sqEl.dataset.sq;
      sfx.tap();
      render();
    } else if (d.kind === 'board' && onRack) {
      takeBack(d.sq);
    } else {
      render();
    }
  }

  /* ---------- computer turns ---------- */

  let cpuTimer = 0;

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (!ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen() || !ready() || !current().cpu) return;
    cpuTimer = setTimeout(cpuTurn, (REDUCED ? 200 : 700) * cpuPace());
  }

  async function cpuTurn() {
    const G = game();
    if (!G || G.over || busy || anyOpen() || !current().cpu) return;
    busy = true;
    const p = current();
    const turn = G.turn;
    const moves = findMoves(G.board, p.rack, G.firstMove);
    const move = chooseCpuMove(moves, G.level || 2);
    if (!move) {
      busy = false;
      if (G.bag.length >= 7) {
        const keep = new Set();
        const indices = p.rack.map((l, i) => i).filter(i => {
          const l = p.rack[i];
          if ((l === '?' || l === 's' || l === 'e') && !keep.has(l)) {
            keep.add(l);
            return false;
          }
          return true;
        });
        swapTiles(indices.length ? indices : [0]);
      } else {
        passTurn();
      }
      return;
    }
    for (const t of move.placed) {
      cpuShow.push(t);
      render();
      sfx.tap();
      await sleep(REDUCED ? 30 : 220);
    }
    await sleep(REDUCED ? 50 : 350);
    busy = false;
    if (game() !== G || G.turn !== turn) return;
    cpuShow = [];
    commitPlay(p, move.placed, analyse(G.board, move.placed, G.firstMove));
  }

  /* ---------- rendering ---------- */

  function tileFace(letter, blank) {
    const shown = letter === '?' ? '' : letter.toUpperCase();
    const value = blank || letter === '?' ? '' : `<sub>${VALUES[letter]}</sub>`;
    return `${shown}${value}`;
  }

  const LABELS = { tw: '3W', dw: '2W', tl: '3L', dl: '2L' };

  function render() {
    const G = game();
    const tmap = new Map(tentative.map(t => [t.sq, t]));
    const cmap = new Map(cpuShow.map(t => [t.sq, t]));
    const last = new Set(G ? G.last : []);
    const cells = [];
    for (let sq = 0; sq < SIZE * SIZE; sq++) {
      const tile = G ? G.board[sq] : null;
      const temp = tmap.get(sq) || cmap.get(sq);
      const prem = PREMIUM[sq];
      let inner = '';
      let label = `Row ${Math.floor(sq / SIZE) + 1}, column ${sq % SIZE + 1}`;
      if (tile) {
        inner = `<span class="tile${tile.b ? ' blank' : ''}${last.has(sq) ? ' last' : ''}">${tileFace(tile.l, tile.b)}</span>`;
        label += `, ${tile.l.toUpperCase()}`;
      } else if (temp) {
        inner = `<span class="tile new${temp.b ? ' blank' : ''}${cmap.has(sq) ? ' cpu' : ''}">${tileFace(temp.l, temp.b)}</span>`;
        label += `, new ${temp.l.toUpperCase()}`;
      } else if (sq === CENTER) {
        inner = '\u2605';
        label += ', start star';
      } else if (prem) {
        inner = LABELS[prem];
        label += ', ' + { tw: 'triple word', dw: 'double word', tl: 'triple letter', dl: 'double letter' }[prem];
      }
      const cls = ['sq'];
      if (prem && !tile && !temp) cls.push(prem);
      if (sq === CENTER && !tile && !temp) cls.push('star');
      cells.push(`<div class="${cls.join(' ')}" data-sq="${sq}" role="gridcell" aria-label="${label}">${inner}</div>`);
    }
    $('wboard').innerHTML = cells.join('');

    if (!G) {
      $('scores').innerHTML = '';
      $('rack').innerHTML = '';
      $('status').textContent = ready() ? 'Set up a game to begin.' : 'Loading the word list.';
      $('log').innerHTML = '';
      setButtons(false);
      return;
    }

    $('scores').innerHTML = G.players.map((p, i) => {
      const m = META[p.color];
      const badge = p.cpu && !/cpu/i.test(p.name) ? '<span class="badge">CPU</span>' : '';
      return `<span class="sc${!G.over && i === G.turn ? ' on' : ''}" style="--c:${m.c};--on:${m.on}"><i></i>${esc(p.name)}${badge} <b>${p.score}</b></span>`;
    }).join('') + `<span class="bag">${G.bag.length} in bag</span>`;

    const p = current();
    const status = $('status');
    status.className = 'status';
    let message = '';
    const hidden = !online.active && humans() > 1 && !p.cpu && revealed !== G.turn && !G.over;
    if (!ready()) message = 'Loading the word list.';
    else if (G.over) message = 'Game over.';
    else if (p.cpu) message = `${asCpu(p.name)} is thinking.`;
    else if (online.active && !tentative.length && !swapping) message = `${p.name} is looking for a word.`;
    else if (hidden) message = `${p.name}'s turn. Pass the screen to ${p.name}.`;
    else if (swapping) message = G.bag.length >= 7 ? 'Tap the tiles you want to swap.' : 'Fewer than 7 tiles left in the bag, so you can\u2019t swap.';
    else if (tentative.length) {
      const result = analyse(G.board, tentative, G.firstMove);
      if (result.ok) {
        status.classList.add('good');
        message = `${result.words.map(w => w.word.toUpperCase()).join(', ')} for ${result.score}${result.bingo ? ', with the 50 point bonus' : ''}`;
      } else {
        status.classList.add('bad');
        message = result.reason;
      }
    } else if (G.firstMove) message = `${p.name}, make the first word across the star.`;
    else message = selectedRack >= 0 ? 'Tap a square to place the tile.' : `${p.name}, your turn. Tap a tile, then a square.`;
    status.textContent = message;

    if (p.cpu || G.over) {
      $('rack').innerHTML = `<div class="rackmsg">${G.over ? 'Game over' : `${esc(asCpu(p.name))} is choosing a word`}</div>`;
    } else if (hidden) {
      $('rack').innerHTML = `<button type="button" class="cover" id="reveal">Show ${esc(p.name)}'s tiles</button>`;
    } else {
      $('rack').innerHTML = p.rack.map((letter, i) => {
        const cls = ['rtile'];
        if (rackUsed(i)) cls.push('used');
        if (i === selectedRack) cls.push('sel');
        if (swapping && swapping.has(i)) cls.push('swap');
        const name = letter === '?' ? 'blank' : letter.toUpperCase();
        return `<button type="button" class="${cls.join(' ')}" data-i="${i}" aria-label="Tile ${name}" aria-pressed="${i === selectedRack || !!(swapping && swapping.has(i))}">${tileFace(letter, false)}</button>`;
      }).join('');
    }

    $('log').innerHTML = G.log.length ? G.log.slice(0, 40).map(entry => {
      const who = entry.who >= 0 ? G.players[entry.who] : null;
      const color = who ? META[who.color].c : '#cbb898';
      return `<li style="--c:${color}"><i></i><span><b>${esc(entry.text)}</b>${who ? ` <small>${esc(who.name)}</small>` : ''}</span>${entry.score !== undefined ? `<em>${entry.score}</em>` : ''}</li>`;
    }).join('') : '<li><span class="none">No words yet.</span></li>';

    setButtons(canAct() && !hidden);
    scheduleCpu();
    online.changed();
  }

  function setButtons(active) {
    const G = game();
    const valid = active && tentative.length && analyse(G.board, tentative, G.firstMove).ok;
    const preview = valid ? analyse(G.board, tentative, G.firstMove).score : 0;
    $('playBtn').disabled = !(active && (valid || swapping));
    $('playBtn').textContent = swapping ? `Swap ${swapping.size} ${swapping.size === 1 ? 'tile' : 'tiles'}` : valid ? `Play for ${preview}` : 'Play';
    if (swapping) $('playBtn').disabled = !(active && swapping.size && G.bag.length >= 7);
    $('shuffleBtn').disabled = !active || !!swapping;
    $('recallBtn').disabled = !active || (!tentative.length && !swapping);
    $('recallBtn').textContent = swapping ? 'Cancel' : 'Recall';
    $('swapBtn').disabled = !active || !!swapping || !G || G.bag.length < 7;
    $('passBtn').disabled = !active || !!swapping;
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'blank', 'ask', 'over'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
  }


  function openLetters() {
    $('letters').innerHTML = [...ALPHABET].map(l => `<button type="button" data-l="${l}">${l.toUpperCase()}</button>`).join('');
    openOverlay('blank');
    $('letters').querySelector('button').focus();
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
    $('levelField').hidden = !active.some(p => p.cpu);
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === (st.level || 2))));
  }

  function showOver() {
    const G = game();
    const ranked = G.players.map((p, i) => i).sort((a, b) => G.players[b].score - G.players[a].score);
    const top = G.players[ranked[0]];
    const tie = ranked.length > 1 && G.players[ranked[1]].score === top.score;
    $('overTitle').textContent = tie ? 'It\u2019s a tie!' : `${top.name} wins!`;
    $('overText').textContent = 'Final scores, after leftover tiles are taken off.';
    $('podium').innerHTML = ranked.map((pi, place) => {
      const p = G.players[pi];
      const m = META[p.color];
      return `<li style="--c:${m.c};--on:${m.on}"><span class="place">${ordinal(place + 1)}</span><span class="pc"></span><b>${esc(p.name)}</b><small>${p.score}</small></li>`;
    }).join('');
    openOverlay('over');
    if (!tie) confetti();
    sfx.bingo();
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
    return data && data.setup && Array.isArray(data.setup.players);
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    for (const id of ['wboard', 'rack']) {
      $(id).addEventListener('pointerdown', pointerDown);
      $(id).addEventListener('pointermove', pointerMove);
      $(id).addEventListener('pointerup', pointerUp);
      $(id).addEventListener('pointercancel', () => {
        drag = null;
        const ghost = $('ghostTile');
        if (ghost) ghost.remove();
      });
    }
    $('rack').addEventListener('click', e => {
      if (e.target.closest('#reveal')) {
        revealed = game().turn;
        wakeAudio();
        render();
      }
    });
    $('rack').addEventListener('keydown', e => {
      const tile = e.target.closest('.rtile');
      if (tile && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        tapRack(+tile.dataset.i);
      }
    });
    $('playBtn').addEventListener('click', () => {
      wakeAudio();
      if (swapping) swapTiles([...swapping]);
      else playHuman();
    });
    $('shuffleBtn').addEventListener('click', () => {
      if (!canAct()) return;
      const p = current();
      tentative = [];
      selectedRack = -1;
      for (let i = p.rack.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [p.rack[i], p.rack[j]] = [p.rack[j], p.rack[i]];
      }
      sfx.tap();
      render();
      save();
    });
    $('recallBtn').addEventListener('click', () => {
      tentative = [];
      swapping = null;
      selectedRack = -1;
      render();
    });
    $('swapBtn').addEventListener('click', () => {
      if (!canAct() || game().bag.length < 7) return;
      tentative = [];
      selectedRack = -1;
      swapping = new Set();
      render();
    });
    $('passBtn').addEventListener('click', () => {
      if (!canAct()) return;
      passTurn();
    });
    $('letters').addEventListener('click', e => {
      const b = e.target.closest('[data-l]');
      if (!b || !pendingBlank) return;
      tentative.push({ sq: pendingBlank.sq, rackIndex: pendingBlank.rackIndex, l: b.dataset.l, b: true });
      pendingBlank = null;
      selectedRack = -1;
      closeAll();
      render();
    });
    $('blankCancel').addEventListener('click', () => {
      pendingBlank = null;
      closeAll();
      render();
    });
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
      if (S.game && !S.game.over && S.game.log.length) openOverlay('ask'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => {
      const G = game();
      startGame(G.players.map(p => ({ name: p.name, color: p.color, cpu: p.cpu })), G.level);
    });
    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    $('levelSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-level]');
      if (!b) return;
      S.setup.level = +b.dataset.level;
      renderSetup();
      save();
    });
    $('rows').addEventListener('click', e => {
      const swatch = e.target.closest('.swatch');
      if (swatch) {
        const players = S.setup.players;
        const i = +swatch.dataset.i;
        const j = players.findIndex(p => p.color === swatch.dataset.c);
        players[j].color = players[i].color;
        players[i].color = swatch.dataset.c;
        renderSetup();
        save();
      }
      const kind = e.target.closest('[data-kind]');
      if (kind) {
        S.setup.players[+kind.dataset.i].cpu = kind.dataset.kind === 'cpu';
        renderSetup();
        save();
      }
    });
    $('rows').addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      S.setup.players[+i].name = e.target.value;
      save();
    });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      wakeAudio();
      const players = S.setup.players.slice(0, S.setup.count).map((p, i) => ({
        name: p.name.trim() || (p.cpu ? `CPU ${i + 1}` : `Player ${i + 1}`),
        color: p.color,
        cpu: !!p.cpu
      }));
      startGame(players, S.setup.level || 2);
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key !== 'Escape') return;
      if (!$('blank').hidden) $('blankCancel').click();
      else if (!$('rules').hidden) $('closeRules').click();
      else if (!$('ask').hidden || !$('over').hidden) closeAll();
    });
  }

  /* ---------- online ---------- */

  function onlineTiles(player, tiles) {
    const G = game();
    if (!Array.isArray(tiles) || tiles.length > player.rack.length) return null;
    const squares = new Set();
    const used = new Set();
    const result = [];
    for (const tile of tiles) {
      const { sq, i } = tile || {};
      if (!Number.isInteger(sq) || sq < 0 || sq >= SIZE * SIZE || G.board[sq] || squares.has(sq)) return null;
      if (!Number.isInteger(i) || i < 0 || i >= player.rack.length || used.has(i)) return null;
      const blank = player.rack[i] === '?';
      const letter = blank ? String(tile.l || '').toLowerCase() : player.rack[i];
      if (!/^[a-z]$/.test(letter)) return null;
      squares.add(sq);
      used.add(i);
      result.push({ sq, rackIndex: i, l: letter, b: blank });
    }
    return result;
  }

  online.adapter = {
    start(seats, options) {
      startGame(seats.map((seat, i) => ({ id: seat.id, name: seat.name, cpu: seat.cpu, color: COLORS[i] })), options.level);
    },
    setCpu(id, cpu) {
      const player = S.game && S.game.players.find(p => p.id === id);
      if (!player) return;
      player.cpu = cpu;
      if (cpu && current() === player) resetTurnState();
      render();
      save();
    },
    view(id) {
      const G = game();
      if (!G) return null;
      const view = { status: $('status').textContent, buttons: [] };
      const index = G.players.findIndex(p => p.id === id);
      if (index < 0) return view;
      const player = G.players[index];
      view.me = { name: player.name, color: META[player.color].c, sub: `${player.score} points` };
      const myTurn = !G.over && !busy && !player.cpu && G.turn === index && ready() && !anyOpen();
      view.turn = myTurn;
      const preview = myTurn && tentative.length ? analyse(G.board, tentative, G.firstMove) : null;
      view.board = {
        kind: 'words',
        size: SIZE,
        cells: G.board.map(t => (!t ? '' : t.b ? t.l.toUpperCase() : t.l)),
        premium: PREMIUM,
        last: G.last,
        rack: player.rack,
        values: VALUES,
        active: myTurn,
        canSwap: G.bag.length >= 7,
        bag: G.bag.length,
        pending: myTurn ? tentative.map(t => ({ sq: t.sq, i: t.rackIndex, l: t.l })) : [],
        preview: preview && (preview.ok ? { ok: true, score: preview.score, words: preview.words.map(w => w.word.toUpperCase()) } : { ok: false, reason: preview.reason })
      };
      if (myTurn) view.prompt = G.firstMove ? 'Make the first word across the star' : 'Your turn: place tiles on the board';
      return view;
    },
    act(id, action) {
      const G = game();
      if (!G || G.over || busy || !ready() || anyOpen()) return;
      const player = current();
      if (player.id !== id || player.cpu) return;
      if (action.a === 'preview' || action.a === 'play') {
        const tiles = onlineTiles(player, action.tiles);
        if (!tiles) return;
        tentative = tiles;
        if (action.a === 'play') playHuman();
        else render();
      }
      if (action.a === 'swap' && Array.isArray(action.tiles) && G.bag.length >= 7) {
        const indices = [...new Set(action.tiles)].filter(i => Number.isInteger(i) && i >= 0 && i < player.rack.length);
        if (indices.length) {
          resetTurnState();
          swapTiles(indices);
        }
      }
      if (action.a === 'pass') {
        resetTurnState();
        passTurn();
      }
    }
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
    if (isValid(loaded)) S = { ...defaultState(), ...loaded };

    bindEvents();
    renderSound();
    render();
    if (S.game && S.game.over) showOver();
    else if (!S.game) openSetup();
    loadWords().then(render).catch(() => {
      $('status').textContent = 'This browser could not unpack the word list. Try a recent Chrome, Safari or Firefox.';
    });
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
