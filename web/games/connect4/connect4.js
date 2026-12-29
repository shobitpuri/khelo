import { REDUCED, esc, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { createSounds } from '../shared/sounds.js';
import { playerRowsHtml, renderPlayerRow } from '../shared/players.js';
import { strikeHtml } from '../shared/strike.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { kindHtml, seatName } from '../shared/seats.js';
import { COLS, ROWS, at, gridFrom } from './rules.js';
import { SIDES, engine, fallMs, statusOf } from './engine.js';

/* The list begins with the disc that won, which may lie in the middle. */
const inOrder = line => [...line].sort(([c1, r1], [c2, r2]) => c1 - c2 || r1 - r2);

export function mount(root, ctx) {
  const { table } = ctx;
  const KEYS = SIDES.map(side => side.key);
  const META = Object.fromEntries(SIDES.map(side => [side.key, side]));
  const STORE_KEY = 'connect4-v1';
  const $ = id => root.getElementById(id);

  /* ---------- state ---------- */

  function defaultState() {
    return { setup: { names: ['', ''], cpu: [false, true], level: 2 }, tally: {}, game: null };
  }

  let S = defaultState();
  let grid = gridFrom([]);
  let lastDrop = null;
  let draft = null;

  const game = () => table.game;
  const turn = () => game().moves.length % 2;

  /* ---------- sound ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });

  /* ---------- play ---------- */

  function startGame(players, level) {
    closeAll();
    table.start({ players, level, tally: S.tally });
  }

  const canAct = () => !table.busy() && table.seat() === turn() && !game().players[turn()].cpu;

  function drop(c) {
    if (!game() || anyOpen()) return;
    sounds.wake();
    table.act({ a: 'drop', c });
  }

  /* One step of the game, the same on every screen. */
  async function play(step, G) {
    if (step.t !== 'drop') return;
    G.moves.push(step.c);
    grid = gridFrom(G.moves);
    lastDrop = { c: step.c, r: step.r };
    render();
    if (REDUCED) return;
    await sleep(step.ms * 0.7);
    sounds.play('piece');
    await sleep(step.ms * 0.3);
  }

  function show(G, before) {
    grid = gridFrom(G.moves);
    if (!G.result && !$('over').hidden) overlays.hideAll();
    render();
    if (!G.result || (before && before.result)) return;
    setTimeout(showOver, REDUCED || !before ? 0 : 1000);
  }

  function undo() {
    if (!table.busy()) table.edit(engine.undo);
  }

  function playAgain() {
    const G = game();
    startGame([G.players[1], G.players[0]], G.level);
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
            style = ` style="--rows:${ROWS - r};--t:${fallMs(r)}ms"`;
          }
          if (winners.size) classes.push(winners.has(c + ':' + r) ? 'win' : 'dim');
          chip = `<span class="${classes.join(' ')}"${style}></span>`;
        }
        const label = `Column ${c + 1}, row ${r + 1}${v === -1 ? ', empty' : ', ' + SIDES[v].label.toLowerCase()}`;
        cells.push(`<div class="slot${open && r === grid[c].length ? ' next' : ''}" data-c="${c}" role="gridcell" aria-label="${label}">${chip}</div>`);
      }
    }
    const spot = ([c, r]) => [c + 0.5, ROWS - r - 0.5];
    const line = inOrder(G && G.result ? G.result.line : []);
    $('c4board').innerHTML = cells.join('') + (line.length ? strikeHtml(spot(line[0]), spot(line[line.length - 1]), COLS, ROWS) : '');
    $('c4board').style.setProperty('--next', SIDES[G ? turn() : 0].c);
    lastDrop = null;

    KEYS.forEach((key, i) => {
      const player = G && G.players[i];
      const wins = player ? G.tally[player.name] || 0 : 0;
      renderPlayerRow($('panel-' + key), player, { online: table, on: G && !G.result && turn() === i, sub: `${wins} ${wins === 1 ? 'win' : 'wins'}` });
    });
    if (!G) return;

    $('stext').textContent = statusOf(G);
    $('undoBtn').disabled = !G.moves.length;
    $('againBtn').hidden = !G.result;
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'ask', 'over'];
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


  function openSetup() {
    draft = { names: [...S.setup.names], cpu: [...S.setup.cpu], level: S.setup.level || 2 };
    renderSetup();
    $('cancelSetup').hidden = !(game() && !game().result);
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

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, tally: game() ? game().tally : S.tally, game: table.whole }));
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
      if (slot) drop(+slot.dataset.c);
    });
    $('undoBtn').addEventListener('click', undo);
    $('againBtn').addEventListener('click', playAgain);
    $('rematch').addEventListener('click', playAgain);
    $('changePlayers').addEventListener('click', openSetup);
    $('seeBoard').addEventListener('click', closeAll);
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (game()) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().result && game().moves.length) openOverlay('ask'); else openSetup();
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
      save();
      startGame(players, draft.level);
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('ask').hidden || !$('over').hidden) closeAll();
        return;
      }
      if (anyOpen() || !game()) return;
      if (/^[1-7]$/.test(e.key)) drop(+e.key - 1);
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

    $('dock').insertAdjacentHTML('beforebegin', playerRowsHtml(KEYS, META));
    bindEvents();
    table.attach({ play, show, save });
    render();
    if (table.kind !== 'here') return;
    if (S.game) {
      table.restore({ ...S.game, tally: S.tally });
      if (!S.game.result) table.resume();
    } else {
      openSetup();
    }
  }

  ctx.setup = openSetup;
  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
