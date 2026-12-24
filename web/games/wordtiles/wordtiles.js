import { cpuPace } from '../shared/pace.js';
import { REDUCED, asCpu, esc, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor, stampOn } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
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
  const online = ctx.online || { active: false, changed() {}, event() {}, move() {} };
  const STORE_KEY = 'words-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 2, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })), level: 2 },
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
  const mySeat = () => S.game.players.findIndex(p => p.id === online.me);
  const holder = () => (online.device ? S.game.players[mySeat()] || null : current());
  const humans = () => S.game.players.filter(p => !p.cpu).length;
  const ready = () => !!WORDS;

  /* ---------- sound ---------- */

  const sounds = createSounds(() => S.sound && !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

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
      online.event({ big: 'BINGO!', mood: 'good', text: `${player.name} used all seven tiles: ${main} for ${result.score}`, color: META[player.color].c, ids: [player.id] });
    } else if (result.score >= 30) {
      online.event({ big: `${result.score} POINTS!`, mood: 'good', text: `${player.name} played ${main}`, color: META[player.color].c, ids: [player.id] });
    }
    stampScore();
    if (!player.rack.length && !G.bag.length) {
      finishGame(player);
      return;
    }
    nextTurn();
  }

  function stampScore() {
    const G = game();
    const [entry] = G.log;
    const sq = G.last[Math.floor(G.last.length / 2)];
    const at = n => `${(n + 0.5) * 100 / SIZE}%`;
    setTimeout(() => stampOn($('wboard'), { style: { left: at(sq % SIZE), top: at(Math.floor(sq / SIZE)) } }, `+${entry.score}`), 0);
    sounds.play(entry.score >= 30 ? 'big' : 'stamp');
  }

  function toHost(tiles) {
    const rack = [...S.hostRack];
    return tiles.map(t => {
      const i = rack.indexOf(t.b ? '?' : t.l);
      rack[i] = null;
      return { sq: t.sq, i, l: t.l };
    });
  }

  function askHost(action) {
    online.send(action);
    resetTurnState();
    render();
  }

  function playHuman() {
    const G = game();
    if (busy || !G || G.over || current().cpu || !ready()) return;
    const placed = tentative.map(t => ({ sq: t.sq, l: t.l, b: t.b }));
    const result = analyse(G.board, placed, G.firstMove);
    if (!result.ok) return;
    if (online.device) {
      askHost({ a: 'play', tiles: toHost(tentative) });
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
    if (online.device) {
      askHost({ a: 'swap', tiles: toHost(indices.map(i => ({ l: p.rack[i], b: p.rack[i] === '?' }))).map(t => t.i) });
      return;
    }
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
    sounds.play('piece', 0.6);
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
    if (online.device) return !!G && !G.over && !busy && G.turn === mySeat() && !current().cpu && ready() && !anyOpen();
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
    sounds.play('piece', 0.6);
    render();
  }

  /* ---------- dragging ---------- */

  function pointerDown(e) {
    if (!canAct()) return;
    const rackTile = e.target.closest('.rtile');
    if (swapping) {
      if (rackTile) tapRack(+rackTile.dataset.i);
      return;
    }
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
      sounds.play('piece', 0.6);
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
    if (online.device || !ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen() || !ready() || !current().cpu) return;
    cpuTimer = setTimeout(cpuTurn, (REDUCED ? 200 : 700) * cpuPace());
  }

  async function showLay(placed) {
    for (const t of placed) {
      cpuShow.push(t);
      render();
      sounds.play('piece', 0.6);
      await sleep(REDUCED ? 30 : 220);
    }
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
    online.move({ t: 'lay', placed: move.placed });
    await showLay(move.placed);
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

    $('scores').innerHTML = G.players.map((player, i) => {
      const badge = badgeFor(player, online);
      return `<section class="player${!G.over && i === G.turn ? ' on' : ''}" style="--c:${META[player.color].c}"><span class="chip"></span><b class="pname">${esc(player.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="sub">${player.score} points</span></span></section>`;
    }).join('');

    const p = current();
    const mine = holder();
    const status = $('status');
    status.className = 'status';
    let message = '';
    const hidden = !online.active && !online.device && humans() > 1 && !p.cpu && revealed !== G.turn && !G.over;
    if (!ready()) message = 'Loading the word list.';
    else if (G.over) message = 'Game over.';
    else if (p.cpu) message = `${asCpu(p.name)} is thinking.`;
    else if (online.device && G.turn !== mySeat()) message = `${p.name} is looking for a word.`;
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

    if (!mine || mine.cpu || G.over) {
      $('rack').innerHTML = `<div class="rackmsg">${G.over ? 'Game over' : `${esc(p.name)} is choosing a word`}</div>`;
    } else if (hidden) {
      $('rack').innerHTML = `<button type="button" class="cover" id="reveal">Show ${esc(p.name)}'s tiles</button>`;
    } else {
      $('rack').innerHTML = mine.rack.map((letter, i) => {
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
      const color = who ? META[who.color].c : '#cfc4ae';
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
    $('swapBtn').textContent = G ? `Swap (${G.bag.length}\u00a0left)` : 'Swap';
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
    $('rows').innerHTML = colourRowsHtml(active, COLORS, META);
    $('levelField').hidden = !active.some(p => p.cpu);
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === (st.level || 2))));
  }

  function showOver() {
    const G = game();
    const ranked = G.players.map((p, i) => i).sort((a, b) => G.players[b].score - G.players[a].score);
    const top = G.players[ranked[0]];
    const tie = ranked.length > 1 && G.players[ranked[1]].score === top.score;
    showResults(root, {
      title: tie ? 'It\u2019s a tie!' : `${top.name} wins!`,
      text: 'Final scores, after leftover tiles are taken off.',
      colour: tie ? '' : META[top.color].c,
      rows: ranked.map(pi => ({ name: G.players[pi].name, colour: META[G.players[pi].color].c, note: String(G.players[pi].score) }))
    });
    openOverlay('over');
    if (!tie) moments.win(root.querySelector('.s-winner'), { colour: META[top.color].c });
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
        sounds.wake();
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
      sounds.wake();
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
      sounds.play('piece', 0.6);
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
      if (online.device) askHost({ a: 'pass' });
      else passTurn();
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
      sounds.wake();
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
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      startGame(seatedPlayers(S.setup), S.setup.level || 2);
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

  const sameTiles = (a, b) => [...a].sort().join() === [...b].sort().join();

  online.adapter.snapshot = id => {
    const G = game();
    if (!G) return { game: null };
    const blank = tiles => tiles.map(() => '');
    return { game: { ...G, bag: blank(G.bag), players: G.players.map(p => (p.id === id || G.over ? p : { ...p, rack: blank(p.rack) })) } };
  };

  online.adapter.play = async move => {
    if (S.game && move.t === 'lay') await showLay(move.placed);
  };

  online.adapter.apply = state => {
    const before = S.game;
    const oldRack = before && holder() ? holder().rack : [];
    S.game = state.game;
    if (!S.game) return;
    const me = holder();
    S.hostRack = me ? [...me.rack] : [];
    cpuShow = [];
    if (me && sameTiles(oldRack, me.rack)) me.rack = oldRack;
    else resetTurnState();
    if (!S.game.over && !$('over').hidden) overlays.hideAll();
    render();
    const played = before && S.game.log.length > before.log.length && S.game.log[0].score > 0;
    if (played) stampScore();
    if (S.game.over && !(before && before.over)) setTimeout(showOver, REDUCED ? 0 : 900);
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
    if (online.device) {
      S.sound = online.loud;
      S.game = null;
    }
    renderSound();
    render();
    if (S.game && S.game.over) showOver();
    else if (!S.game && !online.device) openSetup();
    loadWords().then(render).catch(() => {
      $('status').textContent = 'This browser could not unpack the word list. Try a recent Chrome, Safari or Firefox.';
    });
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
