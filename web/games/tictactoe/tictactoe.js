import { createKit } from '../kit/kit.js';
import { colourOf } from '../shared/people.js';
import { strikeHtml } from '../shared/strike.js';
import { esc } from '../shared/util.js';
import { MARKS, engine, fadingSquare, isEndless, target } from './engine.js';

const INK_MS = 460;

export function mount(root, ctx) {
  const GAME = {
    title: 'Tic Tac Toe',
    sides: true,
    min: 2,
    max: 2,
    defaultCpus: 1,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>One player is <b>X</b>, the other is <b>O</b>. Take turns putting your mark in an empty square.</li>
      <li>Three of your marks in a row, column or diagonal wins the round. A full board with no line is a draw.</li>
      <li><b>Infinite</b> (under Game options): you only ever have three marks. Placing a fourth rubs out your oldest, which fades first as a warning. There are no draws.</li>
      <li>The starting player swaps every round. First to the target number of round wins takes the match.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'tictactoe-v1', engine, renderCenter, seatInfo });

  let shownCells = [];
  let inkedAt = [];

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
    const open = G.phase === 'play' && kit.canTap(G);
    G.cells.forEach((c, i) => {
      if (c >= 0 && shownCells[i] !== c) inkedAt[i] = performance.now();
    });
    shownCells = G.cells.slice();
    const leaving = G.phase === 'play' ? fadingSquare(G) : -1;
    const squares = G.cells.map((c, i) => {
      const win = G.line && G.line.includes(i) ? ' win' : '';
      if (c >= 0) return `<span class="sq${win}" style="--c:${colourOf(G, c)}">${markHtml(c, i, i === leaving)}</span>`;
      if (!open) return '<span class="sq"></span>';
      return `<button type="button" class="sq open" data-act="${esc(JSON.stringify({ a: 'play', i }))}" aria-label="Square ${i + 1}"></button>`;
    }).join('');
    const score = pi => `<span style="--c:${colourOf(G, pi)}"><b>${MARKS[pi]}</b>${esc(G.players[pi].name)}<em>${G.wins[pi]}</em></span>`;
    return `<div class="tttscore">${score(0)}${isEndless(G) ? '' : `<span class="draws">Draws<em>${G.draws}</em></span>`}${score(1)}</div>
      <div class="ttt">${squares}${G.line ? strikeHtml(middleOf(G.line[0]), middleOf(G.line[2]), 3, 3) : ''}</div>
      <p class="tttnote">Round ${G.round} · first to ${target(G)}${isEndless(G) ? ' · infinite' : ''}</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
