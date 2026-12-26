import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { chooseLine, drawLine, isFinished, isOpen, newBoard } from './rules.js';

/* Dots and Boxes without a screen. */

const RUN = 3;

export const boxesText = count => (count === 1 ? '1 box' : `${count} boxes`);

/* ---------- rules ---------- */

function line(G, pi, { d, i }, tools) {
  if (pi !== G.turn || !isOpen(G.board, d, i)) return false;
  const taken = drawLine(G.board, d, i, pi).length;
  G.last = { d, i };
  tools.step({ sound: 'pencil' });
  if (taken) {
    takeBoxes(G, pi, taken, tools);
    return true;
  }
  G.chain = 0;
  G.turn = (pi + 1) % G.players.length;
  G.msg = `${G.players[G.turn].name}'s turn.`;
  return true;
}

function takeBoxes(G, pi, taken, tools) {
  const { id, name } = G.players[pi];
  G.scores[pi] += taken;
  G.chain += taken;
  if (G.chain < RUN) {
    tools.step({ sound: 'good' });
  } else {
    moment(G, pi, `${G.chain} boxes!`);
    tools.step({ big: `${G.chain} BOXES`, mood: 'good', text: `${name} is on a run`, color: colourOf(G, pi), ids: [id] });
  }
  if (isFinished(G.board)) endGame(G);
  else G.msg = `${name} takes ${boxesText(taken)}. Another line!`;
}

function endGame(G) {
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.scores[b] - G.scores[a]);
  const top = G.scores[order[0]];
  const { name } = G.players[order[0]];
  const tie = G.scores.filter(score => score === top).length > 1;
  G.msg = tie ? `It's a tie at ${boxesText(top)}!` : `${name} wins with ${boxesText(top)}.`;
  finish(G, order, tie ? 'A tie!' : winsText(name), pi => boxesText(G.scores[pi]));
}

/* ---------- what a player sees ---------- */

export function boardFor(G) {
  return {
    ...G.board,
    colors: G.players.map((_, pi) => colourOf(G, pi)),
    initials: G.players.map(({ name }) => name.trim().charAt(0).toUpperCase()),
    last: G.last
  };
}

const boardOn = (G, live) => ({ kind: 'dots', ...boardFor(G), live, onTable: true });

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  options: [{ key: 'size', label: 'Board size', sub: 'Boxes across', choices: [['3 × 3', 3], ['4 × 4', 4], ['5 × 5', 5]], value: 4 }],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const size = rules.size || 4;
    tools.step({ sound: 'card' });
    return { players, level, rules, turn: 0, over: false, board: newBoard(size, size), scores: players.map(() => 0), last: null, chain: 0, msg: `${players[0].name} draws first.` };
  },

  act: (G, seat, action, tools) => !G.over && action.a === 'line' && line(G, seat, action, tools),

  next(G) {
    if (G.over || !G.players[G.turn].cpu) return null;
    return { kind: 'cpu', seat: G.turn, wait: G.chain ? 420 : 650, vary: G.chain ? 0 : 450 };
  },

  think: G => ({ a: 'line', ...chooseLine(G.board, G.level, list => list[Math.floor(Math.random() * list.length)]) }),
  view: G => G,

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: boardOn(G, false), buttons: [] };
    const live = !G.over && !busy && G.turn === seat;
    const prompt = G.chain ? 'You closed a box. Draw again!' : 'Tap between two dots';
    return {
      me: { name: G.players[seat].name, color: colourOf(G, seat), sub: boxesText(G.scores[seat]) },
      turn: live,
      status: G.msg,
      prompt: live ? prompt : '',
      board: boardOn(G, live),
      buttons: []
    };
  }
};
