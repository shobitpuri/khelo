/* How many play each game (people: no CPU players), and the emojis. The server uses it too. */

export const RULES = {
  ludo: { min: 2, max: 4 },
  snakes: { min: 2, max: 4 },
  business: { min: 2, max: 4 },
  chess: { min: 2, max: 2, levels: true },
  partychess: { min: 3, max: 4, levels: true },
  wordtiles: { min: 2, max: 4, levels: true },
  checkers: { min: 2, max: 6, counts: [2, 3, 4, 6] },
  connect4: { min: 2, max: 2, levels: true },
  clash: { min: 2, max: 8, levels: true },
  bluff: { min: 2, max: 6, levels: true },
  donkey: { min: 3, max: 6, levels: true },
  tambola: { min: 2, max: 12 },
  seep: { min: 2, max: 4, counts: [2, 4], levels: true },
  teendopaanch: { min: 3, max: 3, levels: true },
  teenpatti: { min: 2, max: 6, levels: true },
  poker: { min: 2, max: 6, levels: true },
  tictactoe: { min: 2, max: 2, levels: true },
  dots: { min: 2, max: 4, levels: true },
  hangman: { min: 1, max: 8, levels: true },
  atlas: { min: 2, max: 8, levels: true },
  rmcs: { min: 4, max: 4 },
  npat: { min: 2, max: 8, levels: true },
  mahjong: { min: 1, max: 8, people: true },
  solitaire: { min: 1, max: 8, people: true },
  marbles: { min: 1, max: 8, people: true },
  sudoku: { min: 1, max: 8, people: true },
  queens: { min: 1, max: 8, people: true },
  crossword: { min: 1, max: 8, people: true },
  tippy: { min: 1, max: 8, people: true },
  imposter: { min: 3, max: 12, people: true },
  zindagi: { min: 2, max: 6, levels: true }
};

export const REACTIONS = ['😂', '🔥', '😱', '👏', '😡', '🎉', '😭', '🤯', '👍'];
