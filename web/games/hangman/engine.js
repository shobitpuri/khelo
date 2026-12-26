import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { MAX_MISSES, bestLetter, candidates, frequentLetter, isSolved, lettersIn, pattern, sameAnswer } from './rules.js';
import { CATEGORIES } from './words.js';

/* Hangman without a screen. */

const WORD_STAYS_MS = 3200;
const BROWN = '#6b5844';
const LETTER_POINTS = 10;
const HIDDEN_POINTS = 5;
const BONUS = 20;

export const isAlone = G => G.players.length === 1;
export const rounds = G => (G.rules && G.rules.rounds) || 5;
const wordsAlone = G => G.round - 1;
const wordsText = count => (count === 1 ? '1 word' : `${count} words`);
export const pointsText = count => (count === 1 ? '1 point' : `${count} points`);
export const isOpen = G => G.phase === 'break' || G.over;
export const wordShown = G => (isOpen(G) ? G.word : pattern(G.word, G.guessed));

/* ---------- rules ---------- */

function pickWord(G, tools) {
  const names = Object.keys(CATEGORIES);
  for (let tries = 0; tries < 50; tries++) {
    const category = names[tools.below(names.length)];
    const [word] = tools.shuffle(CATEGORIES[category].slice());
    if (!G.used.includes(word)) return { category, word };
  }
  return { category: names[0], word: CATEGORIES[names[0]][0] };
}

function startRound(G, tools) {
  const { category, word } = pickWord(G, tools);
  G.used.push(word);
  G.round += 1;
  G.category = category;
  G.word = word;
  G.guessed = {};
  G.misses = 0;
  G.phase = 'play';
  G.starter = (G.starter + 1) % G.players.length;
  G.turn = G.starter;
  G.msg = isAlone(G) ? `Word ${G.round}: ${category}.` : `Word ${G.round}: ${category}. ${G.players[G.turn].name} goes first.`;
  tools.step({ sound: 'card' });
}

function guess(G, pi, letter, tools) {
  if (!/^[a-z]$/.test(letter) || G.guessed[letter]) return false;
  tools.known(!G.word.includes('_'));
  const { name } = G.players[pi];
  const capital = letter.toUpperCase();
  const found = [...G.word].filter(ch => ch === capital).length;
  if (!found) {
    G.guessed[letter] = 'miss';
    missed(G, `No ${capital}.`, tools);
    return true;
  }
  G.guessed[letter] = 'hit';
  G.scores[pi] += found * LETTER_POINTS;
  if (isSolved(G.word, G.guessed)) {
    G.scores[pi] += BONUS;
    endRound(G, `${name} found the last letter: ${G.word}! +20 bonus.`, pi, tools);
    return true;
  }
  tools.step({ sound: 'good' });
  G.msg = `${name} found ${found} ${capital}${found > 1 ? 's' : ''}. Another guess!`;
  return true;
}

function missed(G, text, tools) {
  G.misses += 1;
  if (G.misses >= MAX_MISSES) {
    endRound(G, `The drawing is finished. The word was ${G.word}.`, -1, tools);
    return;
  }
  tools.step({ sound: 'bad' });
  G.turn = (G.turn + 1) % G.players.length;
  G.msg = isAlone(G) ? text : `${text} ${G.players[G.turn].name}'s turn.`;
}

function solve(G, pi, text, tools) {
  if (!text) return false;
  tools.known(!G.word.includes('_'));
  const { name } = G.players[pi];
  if (!sameAnswer(text, G.word)) {
    missed(G, `${name} tried ${text.toUpperCase()}. Not it.`, tools);
    return true;
  }
  const hidden = [...G.word].filter(ch => ch !== ' ' && G.guessed[ch.toLowerCase()] !== 'hit').length;
  const points = hidden * HIDDEN_POINTS + BONUS;
  G.scores[pi] += points;
  lettersIn(G.word).forEach(ch => { G.guessed[ch.toLowerCase()] = 'hit'; });
  endRound(G, `${name} solved it: ${G.word}! +${points}`, pi, tools);
  return true;
}

function endRound(G, text, winner, tools) {
  G.phase = 'break';
  G.msg = text;
  if (winner >= 0) {
    const { id, name } = G.players[winner];
    moment(G, winner, 'Got it!');
    tools.step({ big: G.word, mood: 'good', text: `${name} got it`, color: colourOf(G, winner), ids: [id] });
  } else {
    tools.step({ big: G.word, mood: 'bad', text: isAlone(G) ? 'That was the word' : 'Nobody got it this time', color: BROWN, ids: [] });
  }
  if (isAlone(G) && winner >= 0) return;
  if (isAlone(G)) {
    const words = wordsAlone(G);
    G.msg = `${wordsText(words)} in a row. This one was ${G.word}.`;
    finish(G, [0], words ? 'Well done!' : 'Good try!', () => pointsText(G.scores[0]));
    return;
  }
  if (G.round < rounds(G)) return;
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.scores[b] - G.scores[a]);
  finish(G, order, winsText(G.players[order[0]].name), pi => pointsText(G.scores[pi]));
}

/* ---------- CPU players ---------- */

const below = n => Math.floor(Math.random() * n);

function think(G) {
  const shown = pattern(G.word, G.guessed);
  const options = candidates(G.category, shown, G.guessed);
  const hidden = [...shown].filter(ch => ch === '_').length;
  const sure = options.length === 1 && hidden <= (G.level === 3 ? 4 : 2);
  if (G.level > 1 && sure) return { a: 'solve', text: options[0] };
  if (G.level === 3 && options.length) return { a: 'guess', letter: bestLetter(options, G.guessed) };
  return { a: 'guess', letter: frequentLetter(G.guessed, below(G.level === 1 ? 10 : 3)) };
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  options: [{ key: 'rounds', label: 'Words', sub: 'Rounds in the game', choices: [['3', 3], ['5', 5], ['8', 8]], value: 5 }],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, scores: players.map(() => 0), used: [], round: 0, starter: -1 };
    startRound(G, tools);
    return G;
  },

  act(G, seat, { a, letter, text }, tools) {
    if (G.over || G.phase !== 'play') return false;
    if (a === 'solve' && seat !== G.turn) return 'Wait for your turn to solve';
    if (seat !== G.turn) return false;
    if (a === 'guess') return guess(G, seat, String(letter || '').toLowerCase(), tools);
    return a === 'solve' && solve(G, seat, String(text || '').slice(0, 30), tools);
  },

  next(G) {
    if (G.over) return null;
    if (G.phase === 'break') return { kind: 'word', wait: WORD_STAYS_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 900, vary: 700 } : null;
  },

  advance: (G, due, tools) => startRound(G, tools),
  think,
  view: G => ({ ...G, word: wordShown(G), used: [] }),
  best: G => ({ key: 'words', value: wordsAlone(G), text: `${wordsText(wordsAlone(G))} in a row` }),

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const live = !G.over && !busy && G.phase === 'play' && G.turn === seat;
    return {
      me: { name: G.players[seat].name, color: colourOf(G, seat), sub: pointsText(G.scores[seat]) },
      turn: live,
      status: G.msg,
      prompt: live ? 'Pick a letter, or solve the word' : '',
      board: {
        kind: 'keys',
        word: wordShown(G),
        used: G.guessed,
        live,
        act: { a: 'guess' },
        solve: { key: `solve-${G.started}-${G.round}`, placeholder: `Solve: ${G.category}`, label: 'Solve', act: { a: 'solve' }, max: 30 }
      },
      buttons: []
    };
  }
};
