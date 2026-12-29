import { finish, moment, winsText } from './ending.js';
import { colourOf } from './people.js';

/*
 * The same challenge for everyone, the best points win. Alone: no time limit.
 * On own devices everybody plays at once, on one screen they take turns.
 *
 * A challenge may let the players choose their time: limit(rules) in minutes, 0 for none.
 * A challenge gives: seconds(rules), deal(rules, tools), act(board, action, tools), done(board), points(board),
 * progress(board): { text, part }, hide(board), prompt(board), buttons(board), best(G, board).
 */

const REST_MS = 6000;
const FOR_EVER_S = 24 * 3600;
const LAST_MINUTE_MS = 60000;
const LONG_S = 120;
const LONGEST_LIMIT_S = 3600;
const CLEARED = 100;
const BONUS_EACH_S = 0.5;
const HALF = 0.5;

export const ROUNDS = { key: 'rounds', label: 'Rounds', sub: 'Together: how often you play', choices: [['1', 1], ['3', 3], ['5', 5]], value: 1 };

export const isAlone = G => G.players.length === 1;
export const inTurns = G => !G.online && !isAlone(G);
export const isTimed = G => !!G.timer && G.timer.total <= LONGEST_LIMIT_S;
export const pointsText = count => (count === 1 ? '1 point' : `${count} points`);
export const clockText = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const pointsNow = (G, seat) => G.totals[seat] + (G.gains[seat] ?? (G.shown[seat] ? G.shown[seat].points : 0));

const rounds = G => (isAlone(G) ? 1 : G.rules.rounds || 1);
const nameOf = (G, seat) => G.players[seat].name;
const isPlaying = (G, seat) => G.phase === 'play' && !!G.boards[seat] && G.gains[seat] === null && (!inTurns(G) || G.turn === seat);

export function createContest(challenge) {
  const usual = G => (isAlone(G) ? FOR_EVER_S : challenge.seconds(G.rules));
  const limit = G => (challenge.limit ? challenge.limit(G.rules) * 60 || FOR_EVER_S : usual(G));
  const secondsPlayed = (G, tools) => Math.max(0, G.timer.total - (G.timer.until - tools.later(0)) / 1000);
  const progressOf = board => ({ ...challenge.progress(board), points: Math.max(0, challenge.points(board)) });

  const partOf = board => challenge.progress(board).part;

  /* Only for who did it: the others are busy. */
  function tellHalf(G, seat, tools) {
    tools.step({ big: 'HALFWAY!', mood: 'good', text: challenge.progress(G.boards[seat]).text, color: colourOf(G, seat), ids: [G.players[seat].id], only: seat });
  }

  function go(G, seats, tools) {
    const board = challenge.deal(G.rules, tools);
    seats.forEach(seat => { G.boards[seat] = structuredClone(board); });
    G.phase = 'play';
    G.timer = tools.timer(limit(G));
    G.warned = false;
    G.msg = inTurns(G) ? `${nameOf(G, G.turn)} is playing.` : challenge.start;
    tools.step({ sound: 'card' });
  }

  function startRound(G, tools) {
    G.round += 1;
    G.boards = G.players.map(() => null);
    G.gains = G.players.map(() => null);
    G.cleared = G.players.map(() => false);
    G.spent = G.players.map(() => 0);
    G.turn = (G.round - 1) % G.players.length;
    if (inTurns(G)) waitFor(G, G.turn);
    else go(G, G.players.map((_, seat) => seat), tools);
  }

  function waitFor(G, seat) {
    G.turn = seat;
    G.phase = 'ready';
    G.timer = null;
    G.msg = `${nameOf(G, seat)}'s turn.`;
  }

  /* The server's clock decides the bonus. */
  function endRun(G, seat, tools, late = false) {
    tools.race();
    const board = G.boards[seat];
    const seconds = Math.round(secondsPlayed(G, tools));
    const cleared = challenge.done(board);
    const left = Math.max(0, challenge.seconds(G.rules) - seconds);
    const bonus = cleared ? CLEARED + Math.round(left * BONUS_EACH_S) : 0;
    G.gains[seat] = Math.max(0, challenge.points(board)) + bonus;
    G.cleared[seat] = cleared;
    G.spent[seat] = seconds;
    if (cleared) {
      if (!isAlone(G)) moment(G, seat, 'Done!');
      tools.step({ big: 'DONE!', mood: 'good', text: `${nameOf(G, seat)} finished in ${clockText(seconds)}`, color: colourOf(G, seat), ids: [G.players[seat].id] });
    }
    const next = G.players.findIndex((_, k) => G.gains[k] === null);
    if (next < 0) endRound(G, tools, late);
    else if (inTurns(G)) waitFor(G, G.players.map((_, k) => (seat + 1 + k) % G.players.length).find(k => G.gains[k] === null));
    else G.msg = `${nameOf(G, seat)} has ${pointsText(G.gains[seat])}.`;
  }

  function endRound(G, tools, late) {
    G.timer = null;
    G.totals = G.totals.map((total, seat) => total + G.gains[seat]);
    const order = G.players.map((_, seat) => seat).sort((a, b) => G.totals[b] - G.totals[a] || G.spent[a] - G.spent[b]);
    if (G.round < rounds(G)) {
      G.phase = 'rest';
      G.msg = `${nameOf(G, order[0])} leads with ${pointsText(G.totals[order[0]])}.`;
      tools.step({ sound: 'good' });
      return;
    }
    G.phase = 'over';
    if (isAlone(G)) {
      G.msg = (late ? 'Time is up. ' : '') + challenge.ending(G.boards[0], G.cleared[0], clockText(G.spent[0]));
      finish(G, order, G.cleared[0] ? 'Well done!' : 'Good try!', seat => pointsText(G.totals[seat]));
      return;
    }
    const winner = nameOf(G, order[0]);
    G.msg = `${winner} wins with ${pointsText(G.totals[order[0]])}.`;
    finish(G, order, winsText(winner), seat => pointsText(G.totals[seat]));
  }

  function viewOf(G, seat) {
    const boards = (G.boards || []).map((board, owner) => (board && (owner === seat || isAlone(G)) ? challenge.hide(board) : null));
    const shown = G.players.map((_, owner) => (G.boards[owner] ? progressOf(G.boards[owner]) : (G.shown && G.shown[owner]) || null));
    return { ...G, boards, shown };
  }

  function remote(G, seat) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const me = { name: nameOf(G, seat), color: colourOf(G, seat), sub: pointsText(pointsNow(viewOf(G, seat), seat)) };
    const base = { me, status: G.msg, board: null, buttons: [] };
    if (G.over) return base;
    if (G.phase === 'ready') return { ...base, turn: true, prompt: 'Ready?', buttons: [{ label: 'Start', act: { a: 'go' } }] };
    if (G.phase === 'rest') return { ...base, prompt: 'The next round is coming up' };
    if (!isPlaying(G, seat)) return { ...base, prompt: 'Waiting for the others' };
    const board = G.boards[seat];
    return { ...base, turn: true, prompt: challenge.prompt(board), buttons: [...challenge.buttons(board), { label: 'Stop', alt: true, confirm: 'Stop here?', act: { a: 'stop' } }] };
  }

  return {
    passAround: true,
    wholeBoard: true,
    keepsTime: true,
    options: [...challenge.options, ROUNDS],
    turnOf: G => (G.over ? -1 : G.turn),
    anytime: () => true,

    setup({ players, level = 2, rules = {}, online = false }, tools) {
      const G = { players, level, rules, online, turn: 0, over: false, round: 0, totals: players.map(() => 0) };
      startRound(G, tools);
      return G;
    },

    act(G, seat, action, tools) {
      if (G.over) return false;
      if (G.phase === 'ready') {
        if (action.a !== 'go' || seat !== G.turn) return false;
        go(G, [seat], tools);
        return true;
      }
      if (!isPlaying(G, seat)) return false;
      if (action.a !== 'stop') {
        const before = partOf(G.boards[seat]);
        const result = challenge.act(G.boards[seat], action, tools);
        if (result !== true) return result;
        if (!challenge.done(G.boards[seat])) {
          if (before < HALF && partOf(G.boards[seat]) >= HALF) tellHalf(G, seat, tools);
          return true;
        }
      }
      endRun(G, seat, tools);
      return true;
    },

    next(G) {
      if (G.over || G.phase === 'ready') return null;
      if (G.phase === 'rest') return { kind: 'round', wait: REST_MS };
      const left = G.players.findIndex((player, seat) => player.cpu && isPlaying(G, seat));
      if (left >= 0) return { kind: 'cpu', seat: left, wait: 500 };
      if (!isTimed(G)) return null;
      const warn = G.timer.total > LONG_S && G.warned === false;
      return warn ? { kind: 'minute', at: G.timer.until - LAST_MINUTE_MS } : { kind: 'time', at: G.timer.until };
    },

    advance(G, { kind }, tools) {
      if (kind === 'round') {
        startRound(G, tools);
        return;
      }
      if (kind === 'minute') {
        G.warned = true;
        tools.step({ big: 'ONE MINUTE LEFT!', mood: 'bad', text: 'Hurry up', color: colourOf(G, G.turn), ids: [] });
        return;
      }
      const { round, phase } = G;
      G.players.forEach((_, seat) => {
        if (G.round === round && G.phase === phase && isPlaying(G, seat)) endRun(G, seat, tools, true);
      });
    },

    /* Who is still busy: a room doesn't wait for people who are gone. */
    waitingFor: G => G.players.map((_, seat) => seat).filter(seat => isPlaying(G, seat) && !G.players[seat].cpu),

    /* Whoever left the room stops playing. */
    think: () => ({ a: 'stop' }),
    view: viewOf,
    remote,
    best: G => challenge.best && challenge.best(G)
  };
}
