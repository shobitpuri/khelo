import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { CATEGORIES, answersFor } from './answers.js';
import { fits, scoreRound } from './rules.js';

/* Name Place Animal Thing without a screen. */

const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVWY';
const GRACE_S = 5;
const REVIEW_S = 30;
const LONGEST = 30;
const MISSES = [0, 0.4, 0.18, 0.05];
const YELLOW = 'var(--p-yellow)';

const nameOf = (G, pi) => G.players[pi].name;
const seconds = G => (G.rules && G.rules.time) || 60;
const isWriting = G => G.phase === 'write' || G.phase === 'stopping';
const humans = G => G.players.map((_, pi) => pi).filter(pi => !G.players[pi].cpu);
export const rounds = G => (G.rules && G.rules.rounds) || 5;
export const categoriesOf = G => CATEGORIES.filter(({ key }) => key !== 'food' || (G.rules && G.rules.food));
export const filledCount = (G, pi) => categoriesOf(G).filter(({ key }) => fits(G.answers[pi][key], G.letter)).length;
export const pointsText = count => (count === 1 ? '1 point' : `${count} points`);
export const votesFor = (G, pi, key) => G.strikes[`${pi}:${key}`] || [];
export const roundTotal = (G, pi) => (G.scores ? categoriesOf(G).reduce((sum, { key }) => sum + G.scores[pi][key], 0) : 0);
const allFilled = (G, pi) => filledCount(G, pi) === categoriesOf(G).length;

/* ---------- writing ---------- */

function startRound(G, tools) {
  const left = [...LETTERS].filter(letter => !G.letters.includes(letter));
  G.round += 1;
  G.letter = left[tools.below(left.length)];
  G.letters.push(G.letter);
  G.phase = 'write';
  G.answers = G.players.map(() => ({}));
  G.strikes = {};
  G.ready = G.players.map(({ cpu }) => cpu);
  G.scores = null;
  G.stopper = -1;
  G.timer = tools.timer(seconds(G));
  G.cpuStops = G.players.map(({ cpu }, pi) => (cpu ? writeForCpu(G, pi, tools) : 0));
  G.msg = `Round ${G.round}: the letter is ${G.letter}!`;
  tools.step({ big: G.letter, text: `Round ${G.round}: write fast!`, color: YELLOW, ids: [] });
}

/* Fills in a CPU player's answers. Says how long before the end it shouts stop, or 0 for never. */
function writeForCpu(G, pi, tools) {
  for (const { key } of categoriesOf(G)) {
    const options = answersFor(key, G.letter);
    if (options.length && tools.random() > MISSES[G.level]) G.answers[pi][key] = options[tools.below(options.length)];
  }
  if (G.level < 3 || !allFilled(G, pi)) return 0;
  return seconds(G) * 1000 * (0.45 - tools.random() * 0.3);
}

function setAnswer(G, pi, key, value) {
  if (!isWriting(G) || !categoriesOf(G).some(category => category.key === key)) return false;
  G.answers[pi][key] = String(value || '').slice(0, LONGEST);
  return true;
}

function stop(G, pi, tools) {
  if (G.phase !== 'write' || !allFilled(G, pi)) return false;
  tools.race();
  const { id, name } = G.players[pi];
  G.phase = 'stopping';
  G.stopper = pi;
  G.timer = tools.timer(GRACE_S);
  G.msg = `${name} says STOP! Five seconds left.`;
  tools.step({ big: 'STOP!', text: `${name} finished first`, color: colourOf(G, pi), ids: [id] });
  moment(G, pi, 'Stop!');
  return true;
}

/* ---------- comparing answers ---------- */

export function isStruck(G, pi, key) {
  const others = humans(G).filter(seat => seat !== pi).length;
  return others > 0 && votesFor(G, pi, key).length > others / 2;
}

function rescore(G) {
  G.scores = scoreRound(G.answers, categoriesOf(G).map(({ key }) => key), G.letter, (pi, key) => isStruck(G, pi, key));
}

function review(G, tools) {
  G.phase = 'review';
  G.timer = tools.timer(REVIEW_S);
  rescore(G);
  const [best] = G.players.map((_, pi) => pi).sort((a, b) => roundTotal(G, b) - roundTotal(G, a));
  G.msg = `Pens down! ${nameOf(G, best)} leads this round with ${pointsText(roundTotal(G, best))}.`;
  tools.step({ sound: 'good' });
}

function challenge(G, pi, target, key) {
  if (G.phase !== 'review' || pi === target || !G.players[target]) return false;
  if (!categoriesOf(G).some(category => category.key === key)) return false;
  const voters = votesFor(G, target, key);
  G.strikes[`${target}:${key}`] = voters.includes(pi) ? voters.filter(seat => seat !== pi) : [...voters, pi];
  rescore(G);
  return true;
}

function markReady(G, pi, tools) {
  if (G.phase !== 'review' || G.ready[pi]) return false;
  G.ready[pi] = true;
  if (G.ready.every((ready, seat) => ready || G.players[seat].cpu)) nextRound(G, tools);
  return true;
}

function nextRound(G, tools) {
  G.totals = G.totals.map((total, pi) => total + roundTotal(G, pi));
  if (G.round < rounds(G)) {
    startRound(G, tools);
    return;
  }
  const order = G.players.map((_, pi) => pi).sort((a, b) => G.totals[b] - G.totals[a]);
  const winner = nameOf(G, order[0]);
  G.msg = `That was the last letter. ${winner} wins!`;
  finish(G, order, winsText(winner), pi => pointsText(G.totals[pi]));
}

/* ---------- what a player sees ---------- */

/* Others see how much somebody wrote, never what. */
function covered(G, answers) {
  return Object.fromEntries(Object.keys(answers).map(key => [key, fits(answers[key], G.letter) ? G.letter.repeat(3) : '']));
}

function writingBoard(G, seat) {
  const fields = categoriesOf(G).map(({ key, label }) => ({
    key: `npat-${G.started}-${G.round}-${key}`,
    label,
    value: G.answers[seat][key] || '',
    placeholder: `${G.letter}…`,
    send: { a: 'answer', cat: key },
    max: LONGEST
  }));
  const button = G.phase === 'write' ? { label: 'Stop!', act: { a: 'stop' }, off: !allFilled(G, seat) } : null;
  return { kind: 'form', live: isWriting(G), timer: G.timer, fields, button };
}

function reviewItem(G, seat, target, { key, label }) {
  const mine = votesFor(G, target, key).includes(seat);
  const name = nameOf(G, target);
  return {
    key: `${target}:${key}`,
    label: G.answers[target][key],
    sub: `${name} · ${label}`,
    info: `${name} · ${label} · ${G.scores[target][key]} points`,
    dim: isStruck(G, target, key),
    color: colourOf(G, target),
    buttons: [{ label: mine ? 'Take back challenge' : 'Challenge', alt: !mine, act: { a: 'challenge', target, cat: key } }]
  };
}

function reviewList(G, seat) {
  if (humans(G).length < 2) return [];
  const others = G.players.map((_, pi) => pi).filter(pi => pi !== seat);
  return others.flatMap(target => categoriesOf(G).filter(({ key }) => fits(G.answers[target][key], G.letter)).map(category => reviewItem(G, seat, target, category)));
}

function reviewView(G, seat) {
  const ready = G.ready[seat];
  const items = reviewList(G, seat);
  const next = { label: G.round >= rounds(G) ? 'See the results' : 'Next letter', act: { a: 'ready' } };
  return {
    turn: !ready,
    prompt: ready ? 'Waiting for the others' : `You scored ${roundTotal(G, seat)} this round`,
    buttons: G.over || ready ? [] : [next],
    list: items.length ? { items, hint: 'Think one is made up? Tap it to challenge' } : undefined
  };
}

/* ---------- the engine ---------- */

export const engine = {
  options: [
    { key: 'rounds', label: 'Rounds', sub: 'Letters in the game', choices: [['3', 3], ['5', 5], ['8', 8]], value: 5 },
    { key: 'time', label: 'Time per letter', sub: 'Seconds to write', choices: [['45 s', 45], ['60 s', 60], ['90 s', 90]], value: 60 },
    { key: 'food', label: 'Categories', sub: 'Add a fifth column', choices: [['Classic four', 0], ['Add Food', 1]], value: 0 }
  ],
  turnOf: G => (G.over ? -1 : 0),
  anytime: () => true,

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, totals: players.map(() => 0), round: 0, letters: [] };
    startRound(G, tools);
    return G;
  },

  act(G, seat, { a, cat, value, target }, tools) {
    if (G.over) return false;
    if (a === 'answer') return setAnswer(G, seat, cat, value);
    if (a === 'stop') return stop(G, seat, tools);
    if (a === 'challenge') return challenge(G, seat, target, cat);
    return a === 'ready' && markReady(G, seat, tools);
  },

  next(G) {
    if (G.over) return null;
    const first = G.phase === 'write' ? Math.max(...G.cpuStops) : 0;
    if (first) return { kind: 'stop', at: G.timer.until - first };
    return { kind: 'time', at: G.timer.until };
  },

  advance(G, { kind }, tools) {
    if (kind === 'stop') stop(G, G.cpuStops.indexOf(Math.max(...G.cpuStops)), tools);
    else if (isWriting(G)) review(G, tools);
    else nextRound(G, tools);
  },

  view(G, seat) {
    if (G.phase === 'review') return { ...G, cpuStops: [] };
    const answers = G.answers.map((row, pi) => {
      if (pi === seat) return row;
      return G.players[pi].cpu ? {} : covered(G, row);
    });
    return { ...G, cpuStops: [], answers };
  },

  remote(G, seat) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const me = { name: nameOf(G, seat), color: colourOf(G, seat), sub: pointsText(G.totals[seat]) };
    if (G.phase === 'review') return { me, status: G.msg, ...reviewView(G, seat) };
    const prompt = G.phase === 'stopping' ? 'STOP! Finish your last answer' : `Letter ${G.letter}: fill every box`;
    return { me, status: G.msg, turn: true, prompt, board: writingBoard(G, seat), buttons: [] };
  }
};
