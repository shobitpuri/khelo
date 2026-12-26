import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';

/* Raja Mantri Chor Sipahi without a screen. */

const LOOK_MS = 3200;
const RESULT_MS = 4200;

export const ROLES = [
  { key: 'raja', name: 'Raja', points: 1000, color: '#d99a00', icon: '👑', tip: 'Sit back. You get 1000 points.' },
  { key: 'mantri', name: 'Mantri', points: 800, color: 'var(--p-blue)', icon: '📜', tip: 'Find the Chor to keep your 800 points.' },
  { key: 'chor', name: 'Chor', points: 0, color: 'var(--p-red)', icon: '🦹', tip: 'Act innocent! If the Mantri picks wrong, you take their 800.' },
  { key: 'sipahi', name: 'Sipahi', points: 500, color: 'var(--p-green)', icon: '🛡️', tip: 'Keep a straight face. You get 500 points.' }
];
const [RAJA, MANTRI, CHOR, SIPAHI] = [0, 1, 2, 3];
const OPEN = [RAJA, MANTRI];
const HIDDEN = -1;

const nameOf = (G, pi) => G.players[pi].name;
const holder = (G, role) => G.roles.indexOf(role);
export const rounds = G => (G.rules && G.rules.rounds) || 8;
export const pointsText = points => `${points.toLocaleString('en-IN')} pts`;

/* ---------- rules ---------- */

function deal(G, tools) {
  G.round += 1;
  G.roles = tools.shuffle([RAJA, MANTRI, CHOR, SIPAHI]);
  G.phase = 'deal';
  G.pick = -1;
  G.caught = false;
  G.suspects = [];
  G.turn = holder(G, RAJA);
  G.msg = `Round ${G.round}: the chits are dealt. Look at yours!`;
  tools.step({ sound: 'card' });
}

function reveal(G, tools) {
  const mantri = G.players[holder(G, MANTRI)];
  G.phase = 'guess';
  G.turn = holder(G, MANTRI);
  G.suspects = [0, 1, 2, 3].filter(pi => !OPEN.includes(G.roles[pi]));
  G.msg = `${nameOf(G, holder(G, RAJA))} is the Raja: "${mantri.name}, my Mantri, find the Chor!"`;
  tools.step({ sound: 'card' });
  tools.step({ big: 'FIND THE CHOR!', text: `${mantri.name} is the Mantri`, color: ROLES[MANTRI].color, ids: [mantri.id] });
}

function earned(G, pi) {
  const role = G.roles[pi];
  if (role === MANTRI) return G.caught ? ROLES[MANTRI].points : 0;
  if (role === CHOR) return G.caught ? 0 : ROLES[MANTRI].points;
  return ROLES[role].points;
}

function accuse(G, pi, target, tools) {
  if (G.phase !== 'guess' || pi !== G.turn || !G.suspects.includes(target)) return false;
  tools.known(G.roles[target] !== HIDDEN);
  const chor = holder(G, CHOR);
  G.pick = target;
  G.caught = target === chor;
  G.phase = 'result';
  G.earned = G.players.map((_, seat) => earned(G, seat));
  G.totals = G.totals.map((total, seat) => total + G.earned[seat]);
  tellResult(G, pi, chor, tools);
  if (G.round < rounds(G)) return true;
  const order = G.players.map((_, seat) => seat).sort((a, b) => G.totals[b] - G.totals[a]);
  finish(G, order, winsText(nameOf(G, order[0])), seat => pointsText(G.totals[seat]));
  return true;
}

function tellResult(G, mantri, chor, tools) {
  const text = `${nameOf(G, chor)} was the Chor`;
  if (G.caught) {
    G.msg = `${nameOf(G, mantri)} caught the Chor: ${nameOf(G, chor)}!`;
    tools.step({ big: 'CAUGHT!', mood: 'good', text, color: ROLES[MANTRI].color, ids: [G.players[mantri].id] });
    moment(G, chor, 'Caught!');
  } else {
    G.msg = `Wrong! ${nameOf(G, G.pick)} is the Sipahi. ${nameOf(G, chor)} the Chor takes the Mantri's 800.`;
    tools.step({ big: 'ESCAPED!', mood: 'bad', text, color: ROLES[CHOR].color, ids: [G.players[chor].id] });
    moment(G, chor, 'Escaped!');
  }
}

/* ---------- what a player sees ---------- */

function mayShow(G, pi, viewer) {
  if (G.phase === 'result' || pi === viewer) return true;
  return G.phase === 'guess' && OPEN.includes(G.roles[pi]);
}

export const shownRole = (G, pi, viewer) => (mayShow(G, pi, viewer) ? ROLES[G.roles[pi]] : null);

function promptFor(G, pi, role) {
  if (G.phase === 'deal') return 'Keep your chit secret!';
  if (G.phase === 'result' && G.pick === pi) return G.caught ? 'Caught!' : 'Phew, not you!';
  if (G.phase === 'result') return '';
  if (role === MANTRI) return 'Who is the Chor? Pick one';
  return role === CHOR ? 'Act innocent…' : 'The Mantri is choosing';
}

/* ---------- the engine ---------- */

export const engine = {
  options: [{ key: 'rounds', label: 'Rounds', sub: 'Chits dealt in the game', choices: [['5', 5], ['8', 8], ['12', 12]], value: 8 }],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, totals: players.map(() => 0), earned: [], round: 0 };
    deal(G, tools);
    return G;
  },

  act: (G, seat, { a, target }, tools) => !G.over && a === 'accuse' && accuse(G, seat, target, tools),

  next(G) {
    if (G.over) return null;
    if (G.phase === 'deal') return { kind: 'reveal', wait: LOOK_MS };
    if (G.phase === 'result') return { kind: 'deal', wait: RESULT_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 2200, vary: 1600 } : null;
  },

  advance(G, { kind }, tools) {
    if (kind === 'reveal') reveal(G, tools);
    else deal(G, tools);
  },

  think: G => ({ a: 'accuse', target: G.suspects[Math.floor(Math.random() * 2)] }),

  view(G, seat) {
    const roles = G.roles.map((role, pi) => (mayShow(G, pi, seat) ? role : HIDDEN));
    return { ...G, roles, turn: G.phase === 'deal' ? 0 : G.turn };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const role = G.roles[seat];
    const { icon, name, tip, color } = ROLES[role];
    const live = !G.over && !busy && G.phase === 'guess' && role === MANTRI;
    return {
      me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: pointsText(G.totals[seat]) },
      turn: live,
      status: G.msg,
      prompt: promptFor(G, seat, role),
      board: { kind: 'role', title: `Round ${G.round} · your chit`, name: `${icon} ${name}`, sub: tip, color },
      buttons: live ? G.suspects.map(target => ({ label: `${nameOf(G, target)} is the Chor`, act: { a: 'accuse', target } })) : []
    };
  }
};
