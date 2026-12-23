import { createKit } from '../kit/kit.js';
import { bestSquares, isFull, openSquares, winningLine } from './rules.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'tictactoe-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const MARKS = ['X', 'O'];
  const GAME = {
    title: 'Tic Tac Toe',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="2" y="2" width="36" height="36" rx="8" fill="#fffaf0"/><path d="M14.5 4v32M25.5 4v32M4 14.5h32M4 25.5h32" stroke="#c9b89a" stroke-width="2"/><path d="M6 6l6 6M12 6l-6 6" stroke="#e03a3e" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="20" r="3.4" fill="none" stroke="#1e9e57" stroke-width="2.6"/><path d="M28 28l6 6M34 28l-6 6" stroke="#e03a3e" stroke-width="2.6" stroke-linecap="round"/></svg>',
    lead: 'Get three in a row to win the round. First to the target wins the match.',
    min: 2,
    max: 2,
    defaultCpus: 1,
    levels: true,
    hotseat: true,
    cpuLabel: 'Computer players',
    note: 'Two people can share this screen, or play the computer. In big picture mode each player taps the board on their phone.',
    startLabel: 'Start',
    options: [{ key: 'target', label: 'Play to', sub: 'Round wins needed', choices: [['1 win', 1], ['3 wins', 3], ['5 wins', 5]], value: 3 }],
    rules: `<ul>
      <li>One player is <b>X</b>, the other is <b>O</b>. Take turns putting your mark in an empty square.</li>
      <li>Three of your marks in a row, column or diagonal wins the round. A full board with no line is a draw.</li>
      <li>The starting player swaps every round. First to the target number of round wins takes the match.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, winsText } = kit;

  let shownCells = [];

  /* ---------- rules ---------- */

  const target = G => (G.rules && G.rules.target) || 3;

  function setupGame(G) {
    G.cells = Array(9).fill(-1);
    G.wins = [0, 0];
    G.draws = 0;
    G.round = 1;
    G.starter = 0;
    G.turn = 0;
    G.line = null;
    G.phase = 'play';
    say(`${G.players[0].name} goes first as X.`);
    sfx.deal();
  }

  function play(G, pi, square) {
    if (G.phase !== 'play' || pi !== G.turn || G.cells[square] !== -1) return;
    const player = G.players[pi];
    G.cells[square] = pi;
    sfx.card();
    const line = winningLine(G.cells);
    if (line) {
      G.line = line;
      G.wins[pi] += 1;
      G.phase = 'break';
      online.event({ big: `${MARKS[pi]} WINS`, text: `${player.name} wins round ${G.round}`, color: colorOf(pi), ids: [player.id] });
      sfx.good();
      if (G.wins[pi] >= target(G)) {
        say(`${player.name} wins the match ${G.wins[pi]} to ${G.wins[1 - pi]}!`);
        finish([pi, 1 - pi], winsText(player.name), p => `${G.wins[p]} round wins`);
        return;
      }
      say(`${player.name} wins round ${G.round}!`);
    } else if (isFull(G.cells)) {
      G.draws += 1;
      G.phase = 'break';
      say(`Round ${G.round} is a draw.`);
      sfx.nope();
    } else {
      G.turn = 1 - pi;
      say(`${G.players[G.turn].name}'s turn: ${MARKS[G.turn]}.`);
    }
    render();
    save();
  }

  function nextRound(G) {
    G.round += 1;
    G.starter = 1 - G.starter;
    G.turn = G.starter;
    G.cells = Array(9).fill(-1);
    G.line = null;
    G.phase = 'play';
    say(`Round ${G.round}: ${G.players[G.turn].name} starts as ${MARKS[G.turn]}.`);
    sfx.deal();
    render();
    save();
  }

  /* ---------- computer player ---------- */

  function cpuTurn(G) {
    if (G.over) return -1;
    if (G.phase === 'break') return G.turn;
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuDelay(G) {
    return G.phase === 'break' ? 1800 : 550 + randomInt(500);
  }

  function cpuSquare(G, pi) {
    const open = openSquares(G.cells);
    const accuracy = [0, 0.3, 0.75, 1][G.level] || 0.75;
    if (Math.random() < accuracy) {
      const best = bestSquares(G.cells, pi);
      return best[randomInt(best.length)];
    }
    return open[randomInt(open.length)];
  }

  function cpuPlay(G, pi) {
    if (G.phase === 'break') {
      nextRound(G);
      return;
    }
    play(G, pi, cpuSquare(G, pi));
  }

  /* ---------- views ---------- */

  function seatInfo(G, pi) {
    const wins = G.wins[pi] === 1 ? '1 win' : `${G.wins[pi]} wins`;
    return { sub: `${MARKS[pi]} · ${wins}`, count: 0, on: !G.over && G.phase === 'play' && G.turn === pi };
  }

  function renderCenter(G) {
    const canTap = G.phase === 'play' && !G.over && !G.players[G.turn].cpu;
    const fresh = G.cells.map((c, i) => c >= 0 && shownCells[i] !== c);
    shownCells = G.cells.slice();
    const squares = G.cells.map((c, i) => {
      const win = G.line && G.line.includes(i) ? ' win' : '';
      if (c >= 0) return `<span class="sq${win}" style="--c:${colorOf(c)}"><b class="${fresh[i] ? 'new' : ''}">${MARKS[c]}</b></span>`;
      if (!canTap) return '<span class="sq"></span>';
      return `<button type="button" class="sq open" data-act="${esc(JSON.stringify({ a: 'play', i }))}" aria-label="Square ${i + 1}"></button>`;
    }).join('');
    const score = pi => `<span style="--c:${colorOf(pi)}"><b>${MARKS[pi]}</b>${esc(G.players[pi].name)}<em>${G.wins[pi]}</em></span>`;
    return `<div class="tttscore">${score(0)}<span class="draws">Draws<em>${G.draws}</em></span>${score(1)}</div>
      <div class="ttt">${squares}</div>
      <p class="tttnote">Round ${G.round} · first to ${target(G)}</p>`;
  }

  function phoneView(pi) {
    const G = game();
    const live = !G.over && G.phase === 'play' && G.turn === pi;
    return {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: `You are ${MARKS[pi]} · ${G.wins[pi]} round wins` },
      turn: live,
      status: G.msg,
      prompt: live ? 'Tap a square' : '',
      board: {
        kind: 'grid',
        cols: 3,
        live,
        onTable: true,
        public: true,
        cells: G.cells.map((c, i) => ({
          label: c >= 0 ? MARKS[c] : '',
          color: c >= 0 ? colorOf(c) : '',
          act: { a: 'play', i },
          win: !!(G.line && G.line.includes(i))
        }))
      },
      buttons: []
    };
  }

  function phoneAct(pi, action) {
    const G = game();
    if (G && action.a === 'play') play(G, pi, action.i);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
