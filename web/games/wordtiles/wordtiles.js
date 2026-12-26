import { REDUCED, asCpu, esc, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor, stampOn } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { loadWords } from './words.js';
import { ALPHABET, CENTER, PREMIUM, SIZE, VALUES, analyse } from './board.js';
import { COLORS, LAY_MS, META, RACK } from './engine.js';

export const preload = loadWords;

export function mount(root, ctx) {
  const { table } = ctx;
  const STORE_KEY = 'words-v1';
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return {
      setup: { count: 2, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })), level: 2 },
      game: null
    };
  }

  let S = defaultState();
  let tentative = [];
  let selectedRack = -1;
  let swapping = null;
  let revealed = -1;
  let pendingBlank = null;
  let drag = null;
  let laid = [];
  let order = [];
  let shownSeat = -1;

  const game = () => table.game;
  const current = () => game().players[game().turn];
  const holder = () => (table.device ? game().players[table.seat()] || null : current());
  const humans = () => game().players.filter(p => !p.cpu).length;

  /* ---------- sound ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- game flow ---------- */

  function startGame(players, level) {
    closeAll();
    table.start({ players, level });
  }

  function resetTurnState() {
    tentative = [];
    selectedRack = -1;
    swapping = null;
    pendingBlank = null;
    laid = [];
  }

  /* The order of the tiles is your own: new ones join at the end. */
  function arrange(before, rack) {
    const left = rack.map((_, i) => i);
    const kept = order.flatMap(old => {
      const at = left.findIndex(i => rack[i] === before[old]);
      return at < 0 ? [] : left.splice(at, 1);
    });
    order = [...kept, ...left];
  }

  function stampScore({ score }) {
    const sq = game().last[Math.floor(game().last.length / 2)];
    const at = n => `${(n + 0.5) * 100 / SIZE}%`;
    stampOn($('wboard'), { style: { left: at(sq % SIZE), top: at(Math.floor(sq / SIZE)) } }, `+${score}`);
  }

  async function showLay({ placed }) {
    for (const tile of placed) {
      laid.push(tile);
      render();
      sounds.play('piece', 0.6);
      await sleep(REDUCED ? 30 : LAY_MS);
    }
  }

  async function play(step, G) {
    if (step.t === 'lay') await Promise.all([showLay(step), sleep(REDUCED ? 100 : step.ms)]);
    if (step.t !== 'score') return;
    Object.assign(G, step.set);
    resetTurnState();
    render();
    stampScore(step);
  }

  function show(G, before) {
    const seat = table.seat();
    const fresh = !before || before.started !== G.started;
    if (fresh || before.turn !== G.turn || before.log.length !== G.log.length) resetTurnState();
    if (fresh || before.turn !== G.turn) revealed = -1;
    if (fresh || seat !== shownSeat) order = [];
    shownSeat = seat;
    if (seat >= 0) arrange(fresh ? [] : before.players[seat].rack, G.players[seat].rack);
    if (!G.over && !$('over').hidden) overlays.hideAll();
    render();
    if (G.over && !(before && before.over)) setTimeout(showOver, REDUCED || !before ? 0 : 900);
  }

  const toAction = tiles => tiles.map(({ sq, rackIndex, l }) => ({ sq, i: rackIndex, l }));

  function playWord() {
    if (analyse(game().board, tentative, game().firstMove).ok) table.act({ a: 'play', tiles: toAction(tentative) });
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

  const mustPass = () => table.kind === 'here' && humans() > 1 && !current().cpu && revealed !== game().turn && !game().over;

  function canAct() {
    const G = game();
    return !!G && !G.over && !table.busy() && table.seat() === G.turn && !current().cpu && !anyOpen() && !mustPass();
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
    const cmap = new Map(laid.map(t => [t.sq, t]));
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
      $('status').textContent = 'Set up a game to begin.';
      $('log').innerHTML = '';
      setButtons(false);
      return;
    }

    $('scores').innerHTML = G.players.map((player, i) => {
      const badge = badgeFor(player, table);
      return `<section class="player${!G.over && i === G.turn ? ' on' : ''}" style="--c:${META[player.color].c}"><span class="chip"></span><b class="pname">${esc(player.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="sub">${player.score} points</span></span></section>`;
    }).join('');

    const p = current();
    const mine = holder();
    const status = $('status');
    status.className = 'status';
    let message = '';
    const hidden = mustPass();
    if (G.over) message = 'Game over.';
    else if (p.cpu) message = `${asCpu(p.name)} is thinking.`;
    else if (table.kind === 'big' || (table.device && table.seat() !== G.turn)) message = `${p.name} is looking for a word.`;
    else if (hidden) message = `${p.name}'s turn. Pass the screen to ${p.name}.`;
    else if (swapping) message = G.bag.length >= RACK ? 'Tap the tiles you want to swap.' : 'Fewer than 7 tiles left in the bag, so you can\u2019t swap.';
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
      $('rack').innerHTML = order.map(i => {
        const letter = mine.rack[i];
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
      const color = who ? META[who.color].c : 'var(--faint-2)';
      return `<li style="--c:${color}"><i></i><span><b>${esc(entry.text)}</b>${who ? ` <small>${esc(who.name)}</small>` : ''}</span>${entry.score !== undefined ? `<em>${entry.score}</em>` : ''}</li>`;
    }).join('') : '<li><span class="none">No words yet.</span></li>';

    setButtons(canAct());
  }

  function setButtons(active) {
    const G = game();
    const valid = active && tentative.length && analyse(G.board, tentative, G.firstMove).ok;
    const preview = valid ? analyse(G.board, tentative, G.firstMove).score : 0;
    $('playBtn').disabled = !(active && (valid || swapping));
    $('playBtn').textContent = swapping ? `Swap ${swapping.size} ${swapping.size === 1 ? 'tile' : 'tiles'}` : valid ? `Play for ${preview}` : 'Play';
    if (swapping) $('playBtn').disabled = !(active && swapping.size && G.bag.length >= RACK);
    $('shuffleBtn').disabled = !active || !!swapping;
    $('recallBtn').disabled = !active || (!tentative.length && !swapping);
    $('recallBtn').textContent = swapping ? 'Cancel' : 'Recall';
    $('swapBtn').textContent = G ? `Swap (${G.bag.length}\u00a0left)` : 'Swap';
    $('swapBtn').disabled = !active || !!swapping || !G || G.bag.length < RACK;
    $('passBtn').disabled = !active || !!swapping;
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'blank', 'ask', 'over'];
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

  function openLetters() {
    $('letters').innerHTML = [...ALPHABET].map(l => `<button type="button" data-l="${l}">${l.toUpperCase()}</button>`).join('');
    openOverlay('blank');
    $('letters').querySelector('button').focus();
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

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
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
      if (swapping) table.act({ a: 'swap', tiles: [...swapping] });
      else playWord();
    });
    $('shuffleBtn').addEventListener('click', () => {
      if (!canAct()) return;
      tentative = [];
      selectedRack = -1;
      order.sort(() => Math.random() - 0.5);
      sounds.play('piece', 0.6);
      render();
    });
    $('recallBtn').addEventListener('click', () => {
      tentative = [];
      swapping = null;
      selectedRack = -1;
      render();
    });
    $('swapBtn').addEventListener('click', () => {
      if (!canAct() || game().bag.length < RACK) return;
      tentative = [];
      selectedRack = -1;
      swapping = new Set();
      render();
    });
    $('passBtn').addEventListener('click', () => {
      if (canAct()) table.act({ a: 'pass' });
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
      if (game()) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().over && game().log.length) openOverlay('ask'); else openSetup();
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
    table.attach({ play, show, save });
    render();
    if (table.kind !== 'here') return;
    if (!goOn()) openSetup();
  }

  function goOn() {
    if (!S.game) return false;
    table.restore(S.game);
    if (!S.game.over) table.resume();
    return true;
  }

  ctx.setup = openSetup;
  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
