import { createContest } from '../shared/contest.js';
import { KINDS, newCrossword } from './rules.js';

/* Crossword without a screen. The answers stay on the server. */

const WORD = 10;
const HELP = 5;
const CHECK = 5;
const MINUTES = { 1: 8, 2: 12, 3: 16 };
const NAMES = { 1: 'small', 2: 'medium', 3: 'big' };

const kindOf = rules => (KINDS[rules.grid] ? rules.grid : 1);
const solvedIn = board => board.words.filter(word => word.solved).length;
const wordsText = count => (count === 1 ? '1 word' : `${count} words`);
export const isLocked = (board, i) => board.words.some(word => word.solved && word.squares.includes(i));
const isOpen = (board, i) => Number.isInteger(i) && board.used[i] === true && !isLocked(board, i);

/* A word is checked as soon as its last letter is in. */
function checkWords(board, i, tools) {
  const full = board.words.filter(word => !word.solved && word.squares.includes(i) && word.squares.every(square => board.letters[square]));
  const right = full.filter(word => word.squares.every(square => tools.known(board.answer[square]) === board.letters[square]));
  right.forEach(word => {
    word.solved = true;
    word.squares.forEach(square => { board.wrong[square] = false; });
  });
  return right.length > 0;
}

function put(board, i, letter, tools) {
  if (!isOpen(board, i) || !/^[A-Z]?$/.test(letter) || board.letters[i] === letter) return false;
  board.letters[i] = letter;
  board.wrong[i] = false;
  tools.step({ sound: letter && checkWords(board, i, tools) ? 'good' : 'pencil' });
  return true;
}

function help(board, i, tools) {
  if (!isOpen(board, i)) return false;
  board.letters[i] = tools.known(board.answer[i]);
  board.wrong[i] = false;
  board.helped += 1;
  tools.step({ sound: checkWords(board, i, tools) ? 'good' : 'pencil' });
  return true;
}

function check(board, tools) {
  const open = board.letters.flatMap((letter, i) => (letter && !isLocked(board, i) ? [i] : []));
  if (!open.length) return false;
  open.forEach(i => { board.wrong[i] = tools.known(board.answer[i]) !== board.letters[i]; });
  board.checks += 1;
  tools.step({ sound: open.some(i => board.wrong[i]) ? 'bad' : 'good' });
  return true;
}

export const engine = createContest({
  start: 'Read the clue, fill in the word.',
  options: [{ key: 'grid', label: 'Crossword', sub: 'More words, harder clues', choices: [['Small', 1], ['Medium', 2], ['Big', 3]], value: 1 }],
  seconds: rules => MINUTES[kindOf(rules)] * 60,

  deal(rules, tools) {
    const { rows, columns, answer, words } = newCrossword(kindOf(rules), tools);
    return { rows, columns, answer, used: answer.map(Boolean), letters: answer.map(() => ''), wrong: answer.map(() => false), words: words.map(word => ({ ...word, solved: false })), helped: 0, checks: 0 };
  },

  act(board, { a, i, letter }, tools) {
    if (a === 'put') return put(board, i, String(letter ?? ''), tools);
    if (a === 'help') return help(board, i, tools);
    return a === 'check' && check(board, tools);
  },

  done: board => board.words.every(word => word.solved),
  points: board => solvedIn(board) * WORD - board.helped * HELP - board.checks * CHECK,
  progress: board => ({ text: `${solvedIn(board)} of ${wordsText(board.words.length)}`, part: solvedIn(board) / board.words.length }),
  hide: board => ({ ...board, answer: board.answer.map(() => '') }),
  prompt: () => 'A right word turns green',
  buttons: board => [{ label: 'Check', alt: true, off: !board.letters.some((letter, i) => letter && !isLocked(board, i)), act: { a: 'check' } }],
  ending: (board, cleared, time) => (cleared ? `All ${wordsText(board.words.length)} in ${time}.` : `${solvedIn(board)} of ${wordsText(board.words.length)} were right.`),
  best: G => ({ key: NAMES[kindOf(G.rules)], value: G.totals[0], text: `${G.totals[0]} points` })
});
