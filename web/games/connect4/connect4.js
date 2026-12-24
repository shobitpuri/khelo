import { cpuPace } from '../shared/pace.js';
import { REDUCED, asCpu, esc } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { playerRowsHtml, renderPlayerRow } from '../shared/players.js';
import { strikeHtml } from '../shared/strike.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { kindHtml, seatName } from '../shared/seats.js';
import { COLS, ROWS, at, gridFrom, lineAt } from './rules.js';
import { chooseColumn } from './ai.js';

export function mount(root, ctx) {
  const SIDES = [
    { key: 'red', label: 'Red', c: '#e03a3e', on: '#ffffff' },
    { key: 'yellow', label: 'Yellow', c: '#f5b800', on: '#2b1d00' }
  ];
  const KEYS = SIDES.map(side => side.key);
  const META = Object.fromEntries(SIDES.map(side => [side.key, side]));
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'connect4-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return { setup: { names: ['', ''], cpu: [false, true], level: 2 }, sound: true, tally: {}, game: null };
  }

  let S = defaultState();
  let grid = gridFrom([]);
  let lastDrop = null;
  let draft = null;

  const game = () => S.game;
  const turn = () => S.game.moves.length % 2;
  const cpuToMove = () => !!(game() && !game().result && game().players[turn()].cpu);

  /* ---------- sound ---------- */

  const sounds = createSounds(() => S.sound && !online.table);
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });
  const fallTime = rows => (REDUCED ? 0 : 0.18 + rows * 0.04);

  /* ---------- play ---------- */

  function startGame(players, level) {
    clearTimeout(cpuTimer);
    S.game = { players, level, moves: [], result: null };
    grid = gridFrom([]);
    lastDrop = null;
    closeAll();
    render();
    save();
  }

  function canAct() {
    const player = game().players[turn()];
    if (online.device) return player.id === online.me && !player.cpu;
    return !player.cpu;
  }

  function land(c, r) {
    lastDrop = { c, r };
    setTimeout(() => sounds.play('piece'), fallTime(ROWS - r) * 700);
  }

  function drop(c, byCpu) {
    const G = game();
    if (!G || G.result || anyOpen()) return;
    sounds.wake();
    if (grid[c].length >= ROWS) return;
    if (!byCpu && !canAct()) return;
    if (online.device) {
      online.send({ a: 'drop', c });
      return;
    }
    const player = turn();
    G.moves.push(c);
    grid[c].push(player);
    const r = grid[c].length - 1;
    land(c, r);
    const line = lineAt(grid, c, r);
    if (line) {
      G.result = { winner: player, line };
      const name = G.players[player].name;
      S.tally[name] = (S.tally[name] || 0) + 1;
      online.event({ big: 'FOUR IN A ROW!', text: `${name} wins Connect 4`, color: SIDES[player].c, ids: [G.players[player].id], win: true });
    } else if (G.moves.length === ROWS * COLS) {
      G.result = { winner: null, line: [] };
      online.event({ big: 'DRAW!', text: 'The board is full', color: '#8b45c7', ids: [] });
    }
    render();
    save();
    if (G.result) setTimeout(showOver, REDUCED ? 0 : 1400);
  }

  function undo() {
    const G = game();
    if (!G || !G.moves.length) return;
    clearTimeout(cpuTimer);
    if (G.result && G.result.winner !== null) {
      const name = G.players[G.result.winner].name;
      S.tally[name] = Math.max((S.tally[name] || 1) - 1, 0);
    }
    G.result = null;
    G.moves.pop();
    const oneHuman = G.players[0].cpu !== G.players[1].cpu;
    while (oneHuman && G.moves.length && G.players[G.moves.length % 2].cpu) G.moves.pop();
    grid = gridFrom(G.moves);
    lastDrop = null;
    render();
    save();
  }

  function playAgain() {
    const G = game();
    startGame([G.players[1], G.players[0]], G.level);
  }

  /* ---------- computer turns ---------- */

  let cpuTimer = 0;

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (online.device || !ctx.active()) return;
    if (!cpuToMove() || anyOpen()) return;
    const G = game();
    const plies = G.moves.length;
    cpuTimer = setTimeout(() => {
      if (!cpuToMove() || anyOpen() || G !== game() || G.moves.length !== plies) return;
      drop(chooseColumn(G.moves, G.level), true);
    }, (REDUCED ? 200 : 650) * cpuPace());
  }

  /* ---------- rendering ---------- */

  function render() {
    const G = game();
    const winners = new Set(G && G.result ? G.result.line.map(([c, r]) => c + ':' + r) : []);
    const open = G && !G.result && canAct();
    const cells = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      for (let c = 0; c < COLS; c++) {
        const v = at(grid, c, r);
        let chip = '';
        if (v !== -1) {
          const classes = ['chip', SIDES[v].key];
          let style = '';
          if (lastDrop && lastDrop.c === c && lastDrop.r === r && !REDUCED) {
            classes.push('fall');
            style = ` style="--rows:${ROWS - r};--t:${fallTime(ROWS - r)}s"`;
          }
          if (winners.size) classes.push(winners.has(c + ':' + r) ? 'win' : 'dim');
          chip = `<span class="${classes.join(' ')}"${style}></span>`;
        }
        const label = `Column ${c + 1}, row ${r + 1}${v === -1 ? ', empty' : ', ' + SIDES[v].label.toLowerCase()}`;
        cells.push(`<div class="slot${open && r === grid[c].length ? ' next' : ''}" data-c="${c}" role="gridcell" aria-label="${label}">${chip}</div>`);
      }
    }
    const spot = ([c, r]) => [c + 0.5, ROWS - r - 0.5];
    const line = G && G.result ? G.result.line : [];
    $('c4board').innerHTML = cells.join('') + (line.length ? strikeHtml(spot(line[0]), spot(line[line.length - 1]), COLS, ROWS) : '');
    $('c4board').style.setProperty('--next', SIDES[G ? turn() : 0].c);
    lastDrop = null;

    KEYS.forEach((key, i) => {
      const player = G && G.players[i];
      const wins = player ? S.tally[player.name] || 0 : 0;
      renderPlayerRow($('panel-' + key), player, { online, on: G && !G.result && turn() === i, sub: `${wins} ${wins === 1 ? 'win' : 'wins'}` });
    });
    if (!G) return;

    let text;
    if (G.result && G.result.winner !== null) {
      text = `${G.players[G.result.winner].name} wins!`;
    } else if (G.result) {
      text = 'The board is full. It\u2019s a draw.';
    } else if (cpuToMove()) {
      text = `${asCpu(G.players[turn()].name)} is thinking.`;
    } else {
      text = `${G.players[turn()].name} to play (${SIDES[turn()].label}).`;
    }
    $('stext').textContent = text;
    $('undoBtn').disabled = !G.moves.length;
    $('againBtn').hidden = !G.result;
    scheduleCpu();
    online.changed();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'over'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
  }


  function openSetup() {
    draft = { names: [...S.setup.names], cpu: [...S.setup.cpu], level: S.setup.level || 2 };
    renderSetup();
    $('cancelSetup').hidden = !(S.game && !S.game.result);
    openOverlay('setup');
  }

  function renderSetup() {
    $('rows').innerHTML = SIDES.map((side, i) => `<div class="prow" style="--c:${side.c}">
      <span class="disc" aria-hidden="true"></span>
      <label class="sr" for="name${i}">${side.label}</label>
      <input id="name${i}" data-p="${i}" maxlength="16" enterkeyhint="done" placeholder="${seatName({ name: '', cpu: draft.cpu[i] }, i)}" value="${esc(draft.names[i])}">
      ${kindHtml(draft.cpu[i], `data-p="${i}"`, { label: side.label })}
    </div>`).join('');
    $('levelField').hidden = !draft.cpu[0] && !draft.cpu[1];
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === draft.level)));
  }

  function showOver() {
    const G = game();
    if (!G || !G.result) return;
    const { winner } = G.result;
    showResults(root, winner === null
      ? { title: 'It\u2019s a draw', text: 'The board is full.' }
      : { title: `${G.players[winner].name} wins!`, text: 'Four in a row.', colour: SIDES[winner].c });
    openOverlay('over');
    if (winner !== null) moments.win(root.querySelector('.s-winner'), { colour: SIDES[winner].c });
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
    return data && data.setup && Array.isArray(data.setup.names);
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('c4board').addEventListener('click', e => {
      const slot = e.target.closest('[data-c]');
      if (slot) drop(+slot.dataset.c, false);
    });
    $('undoBtn').addEventListener('click', undo);
    $('againBtn').addEventListener('click', playAgain);
    $('rematch').addEventListener('click', playAgain);
    $('changePlayers').addEventListener('click', openSetup);
    $('seeBoard').addEventListener('click', closeAll);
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
      if (S.game && !S.game.result && S.game.moves.length) openOverlay('ask'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('swapBtn').addEventListener('click', () => {
      draft.names.reverse();
      draft.cpu.reverse();
      renderSetup();
    });
    $('rows').addEventListener('input', e => {
      draft.names[+e.target.dataset.p] = e.target.value;
    });
    $('setupForm').addEventListener('click', e => {
      const kind = e.target.closest('[data-kind]');
      if (kind) {
        draft.cpu[+kind.dataset.p] = kind.dataset.kind === 'cpu';
        renderSetup();
      }
      const level = e.target.closest('[data-level]');
      if (level) {
        draft.level = +level.dataset.level;
        renderSetup();
      }
    });
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      const names = draft.names.map(name => name.trim());
      S.setup = { names, cpu: [...draft.cpu], level: draft.level };
      const players = names.map((name, i) => ({ name: seatName({ name, cpu: draft.cpu[i] }, i), cpu: draft.cpu[i] }));
      if (players[0].name === players[1].name) players[1].name += ' 2';
      startGame(players, draft.level);
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('ask').hidden || !$('over').hidden) closeAll();
        return;
      }
      if (anyOpen() || !S.game) return;
      if (/^[1-7]$/.test(e.key)) drop(+e.key - 1, false);
    });
  }

  /* ---------- online ---------- */

  online.adapter = {
    start(seats, options) {
      startGame(seats.map(seat => ({ id: seat.id, name: seat.name, cpu: seat.cpu })), options.level);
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
      const view = { status: $('stext').textContent, buttons: [] };
      const index = G.players.findIndex(p => p.id === id);
      if (index < 0) return view;
      view.me = { name: G.players[index].name, color: SIDES[index].c, sub: SIDES[index].label };
      const myTurn = !G.result && !G.players[index].cpu && turn() === index;
      view.turn = myTurn;
      if (myTurn) view.prompt = 'Your turn! Pick a column';
      const fill = grid.map(column => column.map(side => SIDES[side].c));
      view.board = { kind: 'columns', color: SIDES[index].c, rows: ROWS, heights: grid.map(column => column.length), fill, live: myTurn, act: { a: 'drop' } };
      return view;
    },
    act(id, action) {
      const G = game();
      if (!G || G.result || action.a !== 'drop') return;
      const player = G.players[turn()];
      if (player.id !== id || player.cpu) return;
      if (Number.isInteger(action.c) && action.c >= 0 && action.c < COLS) drop(action.c, false);
    }
  };

  online.adapter.snapshot = () => ({ tally: S.tally, game: S.game });
  online.adapter.tableOnly = true;
  online.adapter.play = () => Promise.resolve();

  online.adapter.apply = state => {
    const before = S.game;
    S.tally = state.tally;
    S.game = state.game;
    if (!S.game) return;
    grid = gridFrom(S.game.moves);
    if (before && S.game.moves.length === before.moves.length + 1) {
      const c = S.game.moves[S.game.moves.length - 1];
      land(c, grid[c].length - 1);
    }
    if (!S.game.result && !$('over').hidden) overlays.hideAll();
    render();
    if (S.game.result && !(before && before.result)) setTimeout(showOver, REDUCED ? 0 : 1400);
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

    $('dock').insertAdjacentHTML('beforebegin', playerRowsHtml(KEYS, META));
    bindEvents();
    if (online.device) {
      S.sound = online.loud;
      S.game = null;
    }
    renderSound();
    if (online.device) return;

    if (S.game) {
      grid = gridFrom(S.game.moves);
      render();
    } else {
      render();
      openSetup();
    }
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
