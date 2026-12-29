/* How far a game is, in a few numbers, and who won. For the owner's page: never a name, never a card. */

const HOME = 56;

const sum = numbers => numbers.reduce((total, n) => total + n, 0);
const highestTwo = numbers => [...numbers].sort((a, b) => b - a).slice(0, 2);
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const move = { see: G => [G.moves.length], say: ([count]) => plural(count, 'move', 'moves') };
const round = { see: G => [G.round], say: ([count]) => `Round ${count}` };
const hand = { see: G => [G.round, G.rules.hands || 0], say: ([count, all]) => (all ? `Hand ${count} of ${all}` : `Hand ${count}`) };
const puzzle = {
  see: G => [Math.round(100 * Math.max(0, ...G.shown.map(shown => (shown ? shown.part : 0))))],
  say: ([percent]) => `${percent}% done`
};

const GLANCES = {
  ludo: {
    see: G => {
      const tokens = Object.values(G.tokens).flat();
      return [tokens.filter(at => at === HOME).length, tokens.length];
    },
    say: ([home, all]) => `${home} of ${all} tokens home`
  },
  snakes: { see: G => [Math.max(...Object.values(G.pos))], say: ([square]) => `The leader is on ${square}` },
  business: { see: G => [G.owner.filter(owner => owner >= 0).length], say: ([sold]) => plural(sold, 'place sold', 'places sold') },
  chess: move,
  partychess: move,
  wordtiles: { see: G => highestTwo(G.players.map(({ score }) => score)), say: ([first, second]) => `${first} to ${second}` },
  checkers: { see: G => [G.moves], say: move.say },
  connect4: move,
  clash: { see: G => [Math.min(...G.hands.map(cards => cards.length))], say: ([cards]) => `The leader has ${plural(cards, 'card', 'cards')}` },
  bluff: { see: G => [Math.min(...G.hands.map(cards => cards.length))], say: ([cards]) => `The leader has ${plural(cards, 'card', 'cards')}` },
  donkey: { see: G => [G.out.length], say: ([safe]) => plural(safe, 'player safe', 'players safe') },
  tambola: { see: G => [G.called.length], say: ([called]) => plural(called, 'number called', 'numbers called') },
  seep: { see: G => [G.plays], say: ([plays]) => plural(plays, 'card played', 'cards played') },
  teendopaanch: { see: G => [G.deal, G.rules.deals || 6], say: ([deal, all]) => `Deal ${deal} of ${all}` },
  teenpatti: hand,
  poker: hand,
  tictactoe: { see: G => highestTwo(G.wins), say: ([first, second]) => `${first} to ${second}` },
  dots: { see: G => [sum(G.scores)], say: ([boxes]) => plural(boxes, 'box closed', 'boxes closed') },
  hangman: { see: G => [G.round], say: ([word]) => `Word ${word}` },
  atlas: { see: G => [G.chain.length], say: ([places]) => plural(places, 'place said', 'places said') },
  rmcs: round,
  npat: round,
  tippy: { see: G => [sum(G.turns)], say: ([flaps]) => plural(flaps, 'flap opened', 'flaps opened') },
  zindagi: { see: G => [G.retired.length, G.players.length], say: ([home, all]) => `${home} of ${all} retired` },
  mahjong: puzzle,
  solitaire: puzzle,
  marbles: puzzle,
  sudoku: puzzle,
  queens: puzzle,
  crossword: puzzle
};

const MOST = 9999;
const isCount = value => Number.isInteger(value) && value >= 0 && value <= MOST;

export function glance(id, G) {
  try {
    const seen = GLANCES[id].see(G);
    return seen.every(isCount) ? seen : [];
  } catch (error) {
    return [];
  }
}

export function glanceText(id, seen) {
  if (!GLANCES[id] || !seen.length) return '';
  return GLANCES[id].say(seen);
}

/* The seat that won, or -1 for a draw. */
const WINNERS = {
  ludo: G => G.players.findIndex(({ color }) => color === G.ranks[0]),
  snakes: G => G.players.findIndex(({ color }) => G.pos[color] === 100),
  business: G => G.ranking[0],
  chess: G => ['w', 'b'].indexOf(G.result.winner),
  connect4: G => G.result.winner ?? -1,
  partychess: G => G.pos.result.winner,
  checkers: G => G.winner,
  wordtiles: G => {
    const scores = G.players.map(({ score }) => score);
    const [first, second] = highestTwo(scores);
    return first === second ? -1 : scores.indexOf(first);
  }
};

export function winnerOf(id, G) {
  const find = WINNERS[id] || (() => G.podium[0].pi);
  return find(G);
}
