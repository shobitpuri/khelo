import { cpuPace } from '../shared/pace.js';
import { strikeHtml } from '../shared/strike.js';
import { createKit } from '../kit/kit.js';
import { KEEP, bestEndless, bestSquares, cellsOf, isFull, openSquares, placeEndless, winningLine } from './rules.js';

const INK_MS = 460;

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'tictactoe-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const MARKS = ['X', 'O'];
  const GAME = {
    title: 'Tic Tac Toe',
    sides: true,
    min: 2,
    max: 2,
    defaultCpus: 1,
    levels: true,
    hotseat: true,
    options: [{ key: 'target', label: 'Play to', sub: 'Round wins needed', choices: [['1 win', 1], ['3 wins', 3], ['5 wins', 5]], value: 3 }, { key: 'endless', label: 'Infinite', sub: 'Only your last three marks stay', choices: [['Off', 0], ['On', 1]], value: 0 }],
    rules: `<ul>
      <li>One player is <b>X</b>, the other is <b>O</b>. Take turns putting your mark in an empty square.</li>
      <li>Three of your marks in a row, column or diagonal wins the round. A full board with no line is a draw.</li>
      <li><b>Infinite</b> (under Game options): you only ever have three marks. Placing a fourth rubs out your oldest, which fades first as a warning. There are no draws.</li>
      <li>The starting player swaps every round. First to the target number of round wins takes the match.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, cpuDelay, hideSecrets });
  const { canTap, colorOf, esc, finish, game, randomInt, render, save, say, sfx, winsText } = kit;

  let shownCells = [];
  let inkedAt = [];

  /* ---------- rules ---------- */

  const target = G => (G.rules && G.rules.target) || 3;

  const isEndless = G => !!(G.rules && G.rules.endless);

  function hideSecrets() {
    return {};
  }

  function setupGame(G) {
    G.cells = Array(9).fill(-1);
    G.marks = [[], []];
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
    G.marks = isEndless(G) ? placeEndless(G.marks, pi, square) : G.marks;
    if (isEndless(G)) G.cells = cellsOf(G.marks);
    else G.cells[square] = pi;
    sfx.pencil();
    const line = winningLine(G.cells);
    if (line) {
      G.line = line;
      G.wins[pi] += 1;
      G.phase = 'break';
      online.event({ big: `${MARKS[pi]} WINS`, mood: 'good', text: `${player.name} wins round ${G.round}`, color: colorOf(pi), ids: [player.id] });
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
    G.marks = [[], []];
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
    return G.phase === 'break' ? 1800 : (550 + randomInt(500)) * cpuPace();
  }

  function cpuSquare(G, pi) {
    const open = openSquares(G.cells);
    const accuracy = [0, 0.3, 0.75, 1][G.level] || 0.75;
    if (Math.random() < accuracy) {
      const best = isEndless(G) ? bestEndless(G.marks, pi) : bestSquares(G.cells, pi);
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

  const STROKES = ['<path pathLength="1" d="M22 24C40 42 60 60 79 77"/><path pathLength="1" d="M78 22C62 40 40 61 21 79"/>', '<path pathLength="1" d="M53 17C22 14 12 44 21 64s44 24 57 2S76 18 45 19"/>'];

  function markHtml(who, square, fading) {
    const since = Math.round(performance.now() - (inkedAt[square] || -1e9));
    const fresh = since < INK_MS;
    const classes = ['mark', fresh ? 'fresh' : '', fading ? 'fading' : ''].join(' ');
    return `<svg class="${classes}" viewBox="0 0 100 100" role="img" aria-label="${MARKS[who]}" style="--since:${fresh ? -since : 0}ms"><g class="edge">${STROKES[who]}</g><g>${STROKES[who]}</g></svg>`;
  }

  const middleOf = square => [square % 3 + 0.5, Math.floor(square / 3) + 0.5];

  function renderCenter(G) {
    const open = G.phase === 'play' && canTap(G);
    G.cells.forEach((c, i) => {
      if (c >= 0 && shownCells[i] !== c) inkedAt[i] = performance.now();
    });
    shownCells = G.cells.slice();
    const leaving = isEndless(G) && G.phase === 'play' && G.marks[G.turn].length === KEEP ? G.marks[G.turn][0] : -1;
    const squares = G.cells.map((c, i) => {
      const win = G.line && G.line.includes(i) ? ' win' : '';
      if (c >= 0) return `<span class="sq${win}" style="--c:${colorOf(c)}">${markHtml(c, i, i === leaving)}</span>`;
      if (!open) return '<span class="sq"></span>';
      return `<button type="button" class="sq open" data-act="${esc(JSON.stringify({ a: 'play', i }))}" aria-label="Square ${i + 1}"></button>`;
    }).join('');
    const score = pi => `<span style="--c:${colorOf(pi)}"><b>${MARKS[pi]}</b>${esc(G.players[pi].name)}<em>${G.wins[pi]}</em></span>`;
    return `<div class="tttscore">${score(0)}${isEndless(G) ? '' : `<span class="draws">Draws<em>${G.draws}</em></span>`}${score(1)}</div>
      <div class="ttt">${squares}${G.line ? strikeHtml(middleOf(G.line[0]), middleOf(G.line[2]), 3, 3) : ''}</div>
      <p class="tttnote">Round ${G.round} · first to ${target(G)}${isEndless(G) ? ' · infinite' : ''}</p>`;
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
          faded: isEndless(G) && G.marks[G.turn].length === KEEP && G.marks[G.turn][0] === i,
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
