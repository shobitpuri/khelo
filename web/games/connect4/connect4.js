import { REDUCED, asCpu, esc } from '../shared/util.js';
import { createSound } from '../shared/sound.js';
import { confetti as launchConfetti } from '../shared/confetti.js';
import { createOverlays } from '../shared/overlays.js';
import { COLS, ROWS, at, gridFrom, lineAt } from './rules.js';
import { chooseColumn } from './ai.js';
export function mount(root, ctx) {
  const SIDES = [
    { key: 'red', label: 'Red', c: '#e03a3e', on: '#ffffff' },
    { key: 'yellow', label: 'Yellow', c: '#f5b800', on: '#2b1d00' }
  ];
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'connect4-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return { setup: { names: ['', ''], cpu: [false, false], level: 2 }, sound: true, tally: {}, game: null };
  }

  let S = defaultState();
  let grid = gridFrom([]);
  let lastDrop = null;
  let draft = null;

  const game = () => S.game;
  const turn = () => S.game.moves.length % 2;
  const cpuToMove = () => !!(game() && !game().result && game().players[turn()].cpu);

  /* ---------- sound ---------- */

  const sound = createSound(() => S.sound);
  const wakeAudio = sound.wakeAudio;

  const tone = sound.tone;

  const sfx = {
    drop(rowsFallen) { tone(200 + rowsFallen * 25, 0.08, 'triangle', 0.1, REDUCED ? 0 : 0.05 + rowsFallen * 0.04); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.08, i * 0.12)); },
    nope() { tone(160, 0.15, 'sine', 0.06); }
  };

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

  function drop(c, byCpu) {
    if (online.mirror) {
      const H = game();
      if (H && !H.result && H.players[turn()].id === online.me) online.send({ a: 'drop', c });
      return;
    }
    const G = game();
    if (!G || G.result || anyOpen()) return;
    if (!byCpu && cpuToMove()) return;
    if (grid[c].length >= ROWS) {
      sfx.nope();
      return;
    }
    wakeAudio();
    const player = turn();
    G.moves.push(c);
    grid[c].push(player);
    const r = grid[c].length - 1;
    lastDrop = { c, r };
    sfx.drop(ROWS - r);
    const line = lineAt(grid, c, r);
    if (line) {
      G.result = { winner: player, line };
      const name = G.players[player].name;
      S.tally[name] = (S.tally[name] || 0) + 1;
      online.event({ big: 'FOUR IN A ROW!', text: `${name} wins Connect 4`, color: SIDES[player].c, ids: [G.players[player].id], win: true });
      setTimeout(() => {
        sfx.win();
        confetti();
      }, REDUCED ? 0 : 450);
    } else if (G.moves.length === ROWS * COLS) {
      G.result = { winner: null, line: [] };
      online.event({ big: 'DRAW!', text: 'The board is full', color: '#8b45c7', ids: [] });
    }
    render();
    save();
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
    if (!ctx.active()) return;
    if (!cpuToMove() || anyOpen()) return;
    const G = game();
    const plies = G.moves.length;
    cpuTimer = setTimeout(() => {
      if (!cpuToMove() || anyOpen() || G !== game() || G.moves.length !== plies) return;
      drop(chooseColumn(G.moves, G.level), true);
    }, REDUCED ? 200 : 650);
  }

  /* ---------- rendering ---------- */

  function render() {
    const G = game();
    const winners = new Set(G && G.result ? G.result.line.map(([c, r]) => c + ':' + r) : []);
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
            style = ` style="--rows:${ROWS - r};--t:${0.22 + (ROWS - r) * 0.05}s"`;
          }
          if (winners.size) classes.push(winners.has(c + ':' + r) ? 'win' : 'dim');
          chip = `<span class="${classes.join(' ')}"${style}></span>`;
        }
        const label = `Column ${c + 1}, row ${r + 1}${v === -1 ? ', empty' : ', ' + SIDES[v].label.toLowerCase()}`;
        cells.push(`<div class="slot" data-c="${c}" role="gridcell" aria-label="${label}">${chip}</div>`);
      }
    }
    $('c4board').innerHTML = cells.join('');
    lastDrop = null;

    const canDrop = G && !G.result && !cpuToMove();
    const side = G ? SIDES[turn()].key : 'red';
    $('drops').innerHTML = Array.from({ length: COLS }, (_, c) => `<button type="button" class="drop" data-c="${c}" aria-label="Drop in column ${c + 1}" ${canDrop && grid[c].length < ROWS ? '' : 'disabled'}><span class="${side}"></span></button>`).join('');

    if (!G) {
      $('bars').innerHTML = '';
      $('stext').textContent = 'Set up a game to begin.';
      return;
    }
    $('bars').innerHTML = G.players.map((p, i) => {
      const s = SIDES[i];
      const on = !G.result && turn() === i;
      const wins = S.tally[p.name] || 0;
      const badge = p.cpu && !/cpu/i.test(p.name) ? '<span class="badge">CPU</span>' : '';
      return `<div class="pbar${on ? ' on' : ''}" style="--c:${s.c};--d:${i ? '#b07f00' : '#a51f25'};--on:${s.on}"><span class="disc"></span><span><b>${esc(p.name)}${badge}</b><small>${s.label}, ${wins} ${wins === 1 ? 'win' : 'wins'}</small></span></div>`;
    }).join('');

    let text;
    let dot = SIDES[turn()].c;
    if (G.result && G.result.winner !== null) {
      text = `${G.players[G.result.winner].name} wins with four in a row!`;
      dot = SIDES[G.result.winner].c;
    } else if (G.result) {
      text = 'The board is full. It\u2019s a draw.';
    } else if (cpuToMove()) {
      text = `${asCpu(G.players[turn()].name)} is thinking.`;
    } else {
      text = `${G.players[turn()].name} to play (${SIDES[turn()].label}).`;
    }
    $('stext').textContent = text;
    $('sdot').style.setProperty('--c', dot);
    $('undoBtn').disabled = !G.moves.length;
    $('againBtn').hidden = !G.result;
    scheduleCpu();
    online.changed();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
  }


  function openSetup() {
    draft = { cpu: [...S.setup.cpu], level: S.setup.level || 2 };
    $('name0').value = S.setup.names[0];
    $('name1').value = S.setup.names[1];
    renderSetup();
    $('cancelSetup').hidden = !(S.game && !S.game.result);
    openOverlay('setup');
  }

  function renderSetup() {
    root.querySelectorAll('#setupForm [data-kind]').forEach(b => {
      b.setAttribute('aria-pressed', String((b.dataset.kind === 'cpu') === draft.cpu[+b.dataset.p]));
    });
    $('name0').placeholder = draft.cpu[0] ? 'CPU' : 'Player 1';
    $('name1').placeholder = draft.cpu[1] ? 'CPU' : 'Player 2';
    $('levelField').hidden = !draft.cpu[0] && !draft.cpu[1];
    $('levelSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.level === draft.level)));
  }

  function confetti() {
    launchConfetti($('confetti'), ['#e03a3e', '#f5b800', '#2563e0', '#fffaf0'], 80);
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
    $('drops').addEventListener('click', e => {
      const b = e.target.closest('[data-c]');
      if (b && !b.disabled) drop(+b.dataset.c, false);
    });
    $('undoBtn').addEventListener('click', undo);
    $('againBtn').addEventListener('click', playAgain);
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
      if (S.game && !S.game.result && S.game.moves.length) openOverlay('ask'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('cancelSetup').addEventListener('click', closeAll);
    $('swapBtn').addEventListener('click', () => {
      const first = $('name0').value;
      $('name0').value = $('name1').value;
      $('name1').value = first;
      draft.cpu = [draft.cpu[1], draft.cpu[0]];
      renderSetup();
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
      wakeAudio();
      const names = [$('name0').value.trim(), $('name1').value.trim()];
      S.setup = { names, cpu: [...draft.cpu], level: draft.level };
      const players = names.map((name, i) => ({ name: name || (draft.cpu[i] ? 'CPU' : `Player ${i + 1}`), cpu: draft.cpu[i] }));
      if (players[0].name === players[1].name) players[1].name += ' 2';
      startGame(players, draft.level);
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('ask').hidden) closeAll();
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
      if (myTurn) view.prompt = 'Tap a column to drop your disc';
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

  online.adapter.snapshot = () => S;
  online.adapter.apply = state => {
    S = { ...state, sound: false };
    grid = gridFrom(S.game ? S.game.moves : []);
    closeAll();
    render();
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
