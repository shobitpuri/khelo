import { GAMES } from '../app/registry.js';

/*
 * The achievements. Each one counts something from a person's numbers up to a goal.
 * The server gives them, the pages show how far you are.
 */

const PUZZLES = ['mahjong', 'solitaire', 'marbles', 'sudoku', 'queens', 'crossword'];
const CARDS = Object.keys(GAMES).filter(id => GAMES[id].kinds.includes('cards'));
const BOARDS = Object.keys(GAMES).filter(id => GAMES[id].kinds.includes('board'));

const of = (numbers, id) => numbers.games[id] || { plays: 0, wins: 0, cleared: 0 };
const playedOf = (numbers, ids) => ids.filter(id => of(numbers, id).plays).length;
const wonOf = (numbers, ids) => ids.filter(id => of(numbers, id).wins || of(numbers, id).cleared).length;
const sum = (numbers, ids, what) => ids.reduce((total, id) => total + (of(numbers, id)[what] || 0), 0);
const plays = goal => ({ goal, count: numbers => numbers.plays });
const wins = goal => ({ goal, count: numbers => numbers.wins });
const winsIn = (id, goal) => ({ goal, count: numbers => of(numbers, id).wins });
const clears = (id, goal) => ({ goal, count: numbers => of(numbers, id).cleared });

export const AWARDS = [
  { id: 'first', title: 'First of many', text: 'Finish a game', picture: 'balloon', ...plays(1) },
  { id: 'plays25', title: 'Regular', text: 'Finish 25 games', picture: 'tea', ...plays(25) },
  { id: 'plays100', title: 'Part of the furniture', text: 'Finish 100 games', picture: 'chair', ...plays(100) },
  { id: 'win1', title: 'Beginner\u2019s luck', text: 'Win a game', picture: 'ribbon', ...wins(1) },
  { id: 'win25', title: 'Getting good', text: 'Win 25 games', picture: 'trophy', ...wins(25) },
  { id: 'streak3', title: 'Three in a row', text: 'Win 3 games in a row', picture: 'bolt', goal: 3, count: numbers => numbers.streak },
  { id: 'days3', title: 'Back again', text: 'Play on 3 days in a row', picture: 'sunflower', goal: 3, count: numbers => numbers.days },
  { id: 'days7', title: 'A whole week', text: 'Play on 7 days in a row', picture: 'moon', goal: 7, count: numbers => numbers.days },
  { id: 'games10', title: 'Tries everything', text: 'Play 10 different games', picture: 'boxes', goal: 10, count: numbers => playedOf(numbers, Object.keys(GAMES)) },
  { id: 'gamesall', title: 'The whole shelf', text: 'Play every game', picture: 'school', goal: Object.keys(GAMES).length, count: numbers => playedOf(numbers, Object.keys(GAMES)) },
  { id: 'cards', title: 'Card shark', text: 'Win at every card game', picture: 'whale', goal: CARDS.length, count: numbers => wonOf(numbers, CARDS) },
  { id: 'boards', title: 'Board of directors', text: 'Win at every board game', picture: 'office', goal: BOARDS.length, count: numbers => wonOf(numbers, BOARDS) },
  { id: 'together', title: 'Good company', text: 'Finish a game with another account', picture: 'dance', goal: 1, count: numbers => numbers.together },
  { id: 'party', title: 'Full house', text: 'Finish a game with 4 accounts or more', picture: 'firecracker', goal: 1, count: numbers => numbers.crowded },
  { id: 'rivals10', title: 'Knows everybody', text: 'Play against 10 different accounts', picture: 'city', goal: 10, count: numbers => numbers.rivals },
  { id: 'friends3', title: 'A small gang', text: 'Have 3 friends', picture: 'kite', goal: 3, count: numbers => numbers.friends },
  { id: 'ludo10', title: 'Home, sweet home', text: 'Win 10 games of Ludo', picture: 'hut', ...winsIn('ludo', 10) },
  { id: 'snakes10', title: 'Snake charmer', text: 'Win 10 games of Snakes & Ladders', picture: 'jar', ...winsIn('snakes', 10) },
  { id: 'business5', title: 'Tycoon', text: 'Win 5 games of Business', picture: 'rupee', ...winsIn('business', 5) },
  { id: 'chess10', title: 'Thinks ahead', text: 'Win 10 games of Chess', picture: 'candle', ...winsIn('chess', 10) },
  { id: 'bluff10', title: 'Straight face', text: 'Win 10 games of Bluff', picture: 'mask', ...winsIn('bluff', 10) },
  { id: 'poker5', title: 'All in', text: 'Win 5 games of Poker or Teen Patti', picture: 'dice', goal: 5, count: numbers => sum(numbers, ['poker', 'teenpatti'], 'wins') },
  { id: 'zindagi5', title: 'A life well lived', text: 'Win 5 games of Zindagi', picture: 'auto', ...winsIn('zindagi', 5) },
  { id: 'puzzle1', title: 'Got it!', text: 'Finish a puzzle to the end', picture: 'gift', goal: 1, count: numbers => sum(numbers, PUZZLES, 'cleared') },
  { id: 'puzzle50', title: 'Can\u2019t stop', text: 'Finish 50 puzzles', picture: 'popcorn', goal: 50, count: numbers => sum(numbers, PUZZLES, 'cleared') },
  { id: 'puzzles', title: 'All-rounder', text: 'Finish every kind of puzzle', picture: 'lotus', goal: PUZZLES.length, count: numbers => wonOf(numbers, PUZZLES) },
  { id: 'sudoku10', title: 'Nine by nine', text: 'Finish 10 Sudokus', picture: 'abacus', ...clears('sudoku', 10) },
  { id: 'mahjong10', title: 'Clean table', text: 'Clear 10 boards of Mahjong Tiles', picture: 'crane', ...clears('mahjong', 10) }
];

/* How far somebody is with each, from their numbers. */
export const progressOf = numbers => AWARDS.map(({ id, goal, count }) => ({ id, goal, now: Math.min(goal, count(numbers) || 0) }));

export const reached = numbers => progressOf(numbers).filter(({ goal, now }) => now >= goal).map(({ id }) => id);
