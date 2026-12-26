import { PALETTE } from '../shared/people.js';
import { chooseMove } from './ai.js';
import { QUEEN, inCheck, kindOf, legalMoves, ownerOf, play, replay, resign, startPosition } from './rules.js';

/* Party Chess without a screen: turns, who is out, and how a game ends. */

export const ARRIVE_MS = 260;
export const COLOURS = [0, 3, 2, 1];
const THINK_MS = 450;
const PURPLE = 'var(--p-purple)';

export const DRAW_REASONS = {
  stalemate: 'Stalemate: no legal move, but not in check.',
  material: 'Nobody has enough pieces left to checkmate.',
  repetition: 'The same position came up three times.',
  fifty: '50 rounds without a capture or pawn move.'
};

export const nameOf = (G, player) => G.players[player].name;
export const colorOf = (G, player) => PALETTE[G.players[player].color];
const asCpu = name => (/cpu/i.test(name) ? name : name + ' (CPU)');
const turnOf = G => (G.over ? -1 : G.pos.turn);

/* ---------- words ---------- */

function outText(G, { player, reason }) {
  const name = nameOf(G, player);
  if (reason === 'checkmate') return `${name} is checkmated and out.`;
  if (reason === 'captured') return `${name}'s king is captured. They are out.`;
  if (reason === 'stuck') return `${name} has no legal move and is out.`;
  return `${name} resigned.`;
}

export const resultTitle = (G, { winner }) => (winner < 0 ? 'Draw' : `${nameOf(G, winner)} wins!`);

export function statusOf(G) {
  const { pos, over, players } = G;
  if (over) return pos.result.winner < 0 ? `Draw. ${DRAW_REASONS[pos.result.reason]}` : resultTitle(G, pos.result);
  const name = nameOf(G, pos.turn);
  if (players[pos.turn].cpu) return `${asCpu(name)} is thinking.`;
  return inCheck(pos, pos.turn) ? `Check! ${name} must save the king.` : `${name} to move.`;
}

/* ---------- moves ---------- */

function follow(G, before, move, tools) {
  G.over = !!G.pos.result;
  const { pos, moves, last, over } = G;
  const capture = !!(move && before.board[move.to]);
  tools.step({ t: 'move', move, capture, ms: move ? ARRIVE_MS : 0, soft: true, set: { pos, moves, last, over } });
  tell(G, before, move, tools);
}

function tell(G, before, move, tools) {
  const { pos, players } = G;
  const fallen = pos.out.slice(before.out.length);
  for (const loss of fallen) {
    tools.step({ big: loss.reason === 'checkmate' ? 'CHECKMATE!' : 'OUT!', text: outText(G, loss), color: colorOf(G, loss.player).c, ids: [players[loss.player].id] });
  }
  if (pos.result) {
    tellResult(G, tools);
    return;
  }
  if (fallen.length) return;
  if (inCheck(pos, pos.turn)) {
    tools.step({ big: 'CHECK!', text: `${nameOf(G, pos.turn)} is in check`, color: colorOf(G, pos.turn).c, ids: [players[pos.turn].id] });
    return;
  }
  const victim = move ? ownerOf(move.capture) : -1;
  if (move && kindOf(move.capture) === QUEEN && before.alive[victim]) {
    tools.step({ big: 'QUEEN TAKEN!', mood: 'bad', text: `${nameOf(G, before.turn)} captures ${nameOf(G, victim)}'s queen`, color: colorOf(G, before.turn).c, ids: [players[victim].id] });
  }
}

function tellResult(G, tools) {
  const { result } = G.pos;
  if (result.winner < 0) tools.step({ big: 'DRAW!', text: DRAW_REASONS[result.reason], color: PURPLE, ids: [] });
  else tools.step({ big: 'WINNER!', text: resultTitle(G, result), color: colorOf(G, result.winner).c, ids: [G.players[result.winner].id], win: true });
}

function move(G, { from, to }, tools) {
  const before = G.pos;
  const found = legalMoves(before).find(option => option.from === from && option.to === to);
  if (!found) return false;
  G.moves.push({ from, to });
  G.last[before.turn] = { from, to };
  G.pos = play(before, found);
  follow(G, before, found, tools);
  return true;
}

function leave(G, seat, tools) {
  const before = G.pos;
  if (!before.alive[seat]) return false;
  G.moves.push({ resign: seat });
  G.pos = resign(before, seat);
  follow(G, before, null, tools);
  return true;
}

function lastMoves(G, positions) {
  const last = G.players.map(() => null);
  G.moves.forEach((played, i) => {
    if (!('resign' in played)) last[positions[i].turn] = played;
  });
  return last;
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  wholeBoard: true,
  turnOf,
  anytime: ({ a }) => a === 'resign',

  setup({ players, level = 2 }) {
    const seated = players.map((player, i) => ({ ...player, color: player.color ?? COLOURS[i] }));
    return { players: seated, level, moves: [], last: players.map(() => null), over: false, pos: startPosition(players.length) };
  },

  act(G, seat, action, tools) {
    if (G.over) return false;
    if (action.a === 'resign') return leave(G, seat, tools);
    return action.a === 'move' && turnOf(G) === seat && move(G, action, tools);
  },

  next: G => (!G.over && G.players[G.pos.turn].cpu ? { kind: 'cpu', seat: G.pos.turn, wait: THINK_MS } : null),

  think(G) {
    const { from, to } = chooseMove(G.pos, G.level);
    return { a: 'move', from, to };
  },

  view: G => G,
  remote: G => ({ status: statusOf(G), buttons: [] }),

  /* Back to the last moment a person could choose. */
  undo(G) {
    if (!G.moves.length) return;
    const positions = replay(G.players.length, G.moves);
    const noPeople = G.players.every(player => player.cpu);
    let keep = G.moves.length - 1;
    while (keep > 0 && !noPeople && G.players[positions[keep].turn].cpu) keep -= 1;
    G.moves = G.moves.slice(0, keep);
    G.last = lastMoves(G, positions);
    G.pos = positions[keep];
    G.over = false;
  }
};
