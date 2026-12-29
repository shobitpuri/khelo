import { createKit } from '../kit/kit.js';
import { esc } from '../shared/util.js';
import { engine, isAlone, pointsText, rounds, wordShown } from './engine.js';
import { MAX_MISSES } from './rules.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Hangman',
    sides: true,
    min: 1,
    max: 8,
    defaultCpus: 2,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>Everyone guesses the same hidden word. You know its category and how many letters it has.</li>
      <li>On your turn pick a letter. If it is in the word you score 10 points for each time it appears and go again.</li>
      <li>A wrong letter adds a line to the drawing and the turn passes on. Seven wrong guesses and nobody gets the word.</li>
      <li>Think you know it? Solve it on your turn for 5 points per hidden letter plus a 20 point bonus. A wrong answer counts as a wrong letter.</li>
      <li>Most points after the last word wins.</li>
      <li><b>Alone</b> you keep going until you miss a word. Khelo remembers your best run on this device.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'hangman-v1', engine, renderCenter, seatInfo });

  let shown = { round: 0, misses: 0, letters: '' };

  function drawing(misses) {
    const parts = [
      '<circle cx="70" cy="44" r="12"/>',
      '<path d="M70 56v34"/>',
      '<path d="M70 64l-16 14"/>',
      '<path d="M70 64l16 14"/>',
      '<path d="M70 90l-14 22"/>',
      '<path d="M70 90l14 22"/>',
      '<path class="face" d="M65 41h.1M75 41h.1M65 50q5-4 10 0"/>'
    ];
    const drawn = parts.slice(0, misses).map((part, k) => (k >= shown.misses ? `<g class="new">${part}</g>` : part));
    return `<svg class="hang" viewBox="0 0 120 130" aria-label="${misses} of ${MAX_MISSES} wrong guesses"><path class="gallows" d="M14 124h60M30 124V8h40v24"/><g class="man">${drawn.join('')}</g></svg>`;
  }

  function tilesHtml(G) {
    const letters = wordShown(G);
    return [...letters].map((ch, i) => {
      if (ch === ' ') return '<i class="gap"></i>';
      const missed = G.phase === 'break' && G.guessed[ch.toLowerCase()] !== 'hit';
      const fresh = ch !== '_' && shown.letters[i] !== ch;
      return `<i class="${missed ? 'missed' : ''}${fresh ? ' new' : ''}">${ch === '_' ? '' : esc(ch)}</i>`;
    }).join('');
  }

  function seatInfo(G, pi) {
    return { sub: pointsText(G.scores[pi]), count: 0, on: !G.over && G.phase === 'play' && G.turn === pi };
  }

  function renderCenter(G) {
    const misses = Object.keys(G.guessed).filter(l => G.guessed[l] === 'miss').map(l => l.toUpperCase()).sort();
    if (shown.round !== G.round) shown = { round: G.round, misses: 0, letters: '' };
    const html = `<div class="hmtop"><span class="hmcat">${esc(G.category)}</span><span class="hmround">Word ${G.round}${isAlone(G) ? '' : ` of ${rounds(G)}`}</span></div>
      <div class="hmbody">${drawing(G.misses)}<div class="hmright"><div class="hmword" style="--n:${G.word.length}">${tilesHtml(G)}</div>
      <p class="hmmiss">${misses.length ? `Wrong: ${misses.map(l => `<s>${l}</s>`).join(' ')}` : 'No wrong guesses yet'} · ${MAX_MISSES - G.misses} left</p></div></div>`;
    shown = { round: G.round, misses: G.misses, letters: wordShown(G) };
    return html;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
