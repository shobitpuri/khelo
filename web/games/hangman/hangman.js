import { createKit } from '../kit/kit.js';
import { CATEGORIES } from './words.js';
import { MAX_MISSES, bestLetter, candidates, frequentLetter, isSolved, lettersIn, pattern, sameAnswer } from './rules.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'hangman-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Hangman',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="2" y="2" width="36" height="36" rx="8" fill="#fffaf0"/><path d="M8 34h16M12 34V7h14v5" stroke="#6b4423" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="26" cy="16" r="4" fill="none" stroke="#2b1d12" stroke-width="2.4"/><path d="M26 20v7M26 23l-4 3M26 23l4 3M26 27l-3 5M26 27l3 5" stroke="#2b1d12" stroke-width="2.4" stroke-linecap="round"/></svg>',
    lead: 'Guess the hidden word one letter at a time before the drawing is finished.',
    min: 2,
    max: 8,
    defaultCpus: 2,
    levels: true,
    hotseat: true,
    cpuLabel: 'Computer players',
    note: 'Share this screen and pass it round, or play the computer. In big picture mode everyone guesses from their phone.',
    startLabel: 'Start',
    options: [{ key: 'rounds', label: 'Words', sub: 'Rounds in the game', choices: [['3', 3], ['5', 5], ['8', 8]], value: 5 }],
    rules: `<ul>
      <li>Everyone guesses the same hidden word. You know its category and how many letters it has.</li>
      <li>On your turn pick a letter. If it is in the word you score 10 points for each time it appears and go again.</li>
      <li>A wrong letter adds a line to the drawing and the turn passes on. Seven wrong guesses and nobody gets the word.</li>
      <li>Think you know it? Solve it on your turn for 5 points per hidden letter plus a 20 point bonus. A wrong answer counts as a wrong letter.</li>
      <li>Most points after the last word wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, shuffle, toast, winsText } = kit;

  const rounds = G => (G.rules && G.rules.rounds) || 5;
  let shown = { round: 0, misses: 0, letters: '' };
  const pointsText = n => (n === 1 ? '1 point' : `${n} points`);

  /* ---------- rules ---------- */

  function setupGame(G) {
    G.scores = G.players.map(() => 0);
    G.used = [];
    G.round = 0;
    G.starter = -1;
    startRound(G);
    sfx.deal();
  }

  function pickWord(G) {
    const names = Object.keys(CATEGORIES);
    for (let tries = 0; tries < 50; tries++) {
      const category = names[randomInt(names.length)];
      const word = shuffle(CATEGORIES[category].slice())[0];
      if (!G.used.includes(word)) return { category, word };
    }
    return { category: names[0], word: CATEGORIES[names[0]][0] };
  }

  function startRound(G) {
    const { category, word } = pickWord(G);
    G.used.push(word);
    G.round += 1;
    G.category = category;
    G.word = word;
    G.guessed = {};
    G.misses = 0;
    G.phase = 'play';
    G.result = '';
    G.starter = (G.starter + 1) % G.players.length;
    G.turn = G.starter;
    say(`Word ${G.round}: ${category}. ${G.players[G.turn].name} guesses first.`);
  }

  function passTurn(G) {
    G.turn = (G.turn + 1) % G.players.length;
  }

  function guess(G, pi, letter) {
    if (G.phase !== 'play' || pi !== G.turn || !/^[a-z]$/.test(letter) || G.guessed[letter]) return;
    const player = G.players[pi];
    const found = [...G.word].filter(ch => ch.toLowerCase() === letter).length;
    if (found) {
      G.guessed[letter] = 'hit';
      G.scores[pi] += found * 10;
      sfx.good();
      if (isSolved(G.word, G.guessed)) {
        G.scores[pi] += 20;
        endRound(G, `${player.name} found the last letter: ${G.word}! +20 bonus.`, pi);
        return;
      }
      say(`${player.name} found ${found} ${letter.toUpperCase()}${found > 1 ? 's' : ''}. Another guess!`);
    } else {
      G.guessed[letter] = 'miss';
      missed(G, `No ${letter.toUpperCase()}.`);
      if (G.phase !== 'play') return;
    }
    render();
    save();
  }

  function missed(G, text) {
    G.misses += 1;
    sfx.bad();
    if (G.misses >= MAX_MISSES) {
      endRound(G, `The drawing is finished. The word was ${G.word}.`, -1);
      return;
    }
    passTurn(G);
    say(`${text} ${G.players[G.turn].name}'s turn.`);
  }

  function solve(G, pi, text) {
    if (G.phase !== 'play' || pi !== G.turn || !text) return;
    const player = G.players[pi];
    if (!sameAnswer(text, G.word)) {
      missed(G, `${player.name} tried ${text.toUpperCase()}. Not it.`);
      if (G.phase === 'play') {
        render();
        save();
      }
      return;
    }
    const hidden = [...G.word].filter(ch => ch !== ' ' && G.guessed[ch.toLowerCase()] !== 'hit').length;
    G.scores[pi] += hidden * 5 + 20;
    lettersIn(G.word).forEach(ch => { G.guessed[ch.toLowerCase()] = 'hit'; });
    sfx.good();
    endRound(G, `${player.name} solved it: ${G.word}! +${hidden * 5 + 20}`, pi);
  }

  function endRound(G, text, winner) {
    G.phase = 'break';
    G.result = G.word;
    say(text);
    if (winner >= 0) online.event({ big: G.word, text: `${G.players[winner].name} got it`, color: colorOf(winner), ids: [G.players[winner].id] });
    else online.event({ big: G.word, text: 'Nobody got it this time', color: '#6b5844', ids: [] });
    if (G.round >= rounds(G)) {
      const order = G.players.map((p, pi) => pi).sort((a, b) => G.scores[b] - G.scores[a]);
      finish(order, winsText(G.players[order[0]].name), pi => pointsText(G.scores[pi]));
      return;
    }
    render();
    save();
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    if (G.over) return -1;
    if (G.phase === 'break') return G.turn;
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuDelay(G) {
    return G.phase === 'break' ? 3200 : 900 + randomInt(700);
  }

  function cpuPlay(G, pi) {
    if (G.phase === 'break') {
      startRound(G);
      sfx.deal();
      render();
      save();
      return;
    }
    const shown = pattern(G.word, G.guessed);
    const options = candidates(G.category, shown, G.guessed);
    const hidden = [...shown].filter(ch => ch === '_').length;
    if (G.level > 1 && options.length === 1 && hidden <= (G.level === 3 ? 4 : 2)) {
      solve(G, pi, options[0]);
      return;
    }
    if (G.level === 3 && options.length) {
      guess(G, pi, bestLetter(options, G.guessed));
      return;
    }
    const skip = G.level === 1 ? randomInt(10) : randomInt(3);
    guess(G, pi, frequentLetter(G.guessed, skip));
  }

  /* ---------- views ---------- */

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
    const letters = G.phase === 'break' ? G.word : pattern(G.word, G.guessed);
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
    const html = `<div class="hmtop"><span class="hmcat">${esc(G.category)}</span><span class="hmround">Word ${G.round} of ${rounds(G)}</span></div>
      <div class="hmbody">${drawing(G.misses)}<div class="hmright"><div class="hmword">${tilesHtml(G)}</div>
      <p class="hmmiss">${misses.length ? `Wrong: ${misses.map(l => `<s>${l}</s>`).join(' ')}` : 'No wrong guesses yet'} · ${MAX_MISSES - G.misses} left</p></div></div>`;
    shown = { round: G.round, misses: G.misses, letters: G.phase === 'break' ? G.word : pattern(G.word, G.guessed) };
    return html;
  }

  function phoneView(pi) {
    const G = game();
    const live = !G.over && G.phase === 'play' && G.turn === pi;
    return {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: pointsText(G.scores[pi]) },
      turn: live,
      status: G.msg,
      prompt: live ? 'Pick a letter, or solve the word' : '',
      board: {
        kind: 'keys',
        word: G.phase === 'break' ? G.word : pattern(G.word, G.guessed),
        used: G.guessed,
        live,
        act: { a: 'guess' },
        solve: { key: `solve-${G.round}`, placeholder: `Solve: ${G.category}`, label: 'Solve', act: { a: 'solve' }, max: 30 }
      },
      buttons: []
    };
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G) return;
    if (action.a === 'guess') guess(G, pi, String(action.letter || '').toLowerCase());
    if (action.a === 'solve') {
      if (pi !== G.turn) toast('Wait for your turn to solve');
      solve(G, pi, String(action.text || ''));
    }
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
