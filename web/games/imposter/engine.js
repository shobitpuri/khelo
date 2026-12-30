import { finish, moment, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { ALL_KINDS, KINDS, chosenKinds } from './words.js';

/* Imposter without a screen: everybody knows the word, except one. */

const NOBODY = -1;
const VOTED = -2;
const LAPS = 2;
const TO_PICK_FROM = 8;
const LONGEST_CLUE = 20;
const SURPRISE_CHANCE = 0.12;
const SUSPENSE_MS = 1900;
const REMEMBER = 300;
const [FOR_FRIENDS, FOR_ESCAPE, FOR_GUESS] = [1, 2, 1];
const RED = 'var(--p-red)';
const YELLOW = 'var(--p-yellow)';

const nameOf = (G, seat) => G.players[seat].name;
const seats = G => G.players.map((_, seat) => seat);
const people = G => seats(G).filter(seat => !G.players[seat].cpu);
export const rounds = G => G.rules.rounds || 5;
export const isTyped = G => !!G.online && G.rules.clues === 1;
export const pointsText = count => (count === 1 ? '1 point' : `${count} points`);
export const countFor = (players, wanted = 1) => Math.max(1, Math.min(wanted, Math.floor((players - 1) / 2)));

/* ---------- a round ---------- */

/* A word nobody at this table had lately. */
function pickWord(G, tools) {
  const chosen = chosenKinds(G.rules.kinds || ALL_KINDS);
  const all = chosen.flatMap(kind => KINDS[kind].words.map(word => ({ kind, word })));
  const fresh = all.filter(({ word }) => !G.used.includes(word));
  const list = fresh.length ? fresh : all;
  const { kind, word } = list[tools.below(list.length)];
  G.used = [...G.used, word].slice(-REMEMBER);
  G.kind = kind;
  G.word = word;
}

function startRound(G, tools) {
  G.round += 1;
  pickWord(G, tools);
  const order = tools.shuffle(seats(G));
  G.everybody = !!G.rules.surprise && tools.random() < SURPRISE_CHANCE;
  G.imposters = G.everybody ? order : order.slice(0, G.many);
  G.starter = tools.below(G.players.length);
  G.phase = 'look';
  G.seen = G.players.map(() => false);
  G.ready = G.players.map(() => false);
  G.votes = G.players.map(() => NOBODY);
  G.clues = [];
  G.accused = NOBODY;
  G.words = [];
  G.guess = '';
  G.gained = [];
  G.caught = false;
  G.timer = null;
  G.turn = 0;
  G.msg = G.online ? `Round ${G.round}: look at your card, and keep a straight face.` : `Round ${G.round}: pass it round. Everyone looks alone.`;
  tools.step({ sound: 'card' });
}

function look(G, seat, tools) {
  if (G.seen[seat] || (!G.online && seat !== G.turn)) return false;
  G.seen[seat] = true;
  const next = G.seen.indexOf(false);
  if (next < 0) startTalk(G, tools);
  else if (!G.online) G.turn = next;
  return true;
}

function startTalk(G, tools) {
  const starter = nameOf(G, G.starter);
  G.phase = 'talk';
  G.turn = G.starter;
  G.timer = G.rules.time ? tools.timer(G.rules.time * 60) : null;
  G.msg = isTyped(G) ? `${starter} starts. Write one word about it.` : `${starter} starts. One after the other, say one word about it.`;
  tools.step({ big: G.many > 1 ? 'WHO ARE THEY?' : 'WHO IS IT?', mood: 'good', text: `${starter} starts`, color: YELLOW, ids: [G.players[G.starter].id] });
}

/* ---------- clues, for friends who are far away ---------- */

const plain = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function giveClue(G, seat, said, tools) {
  const text = String(typeof said === 'string' ? said : '').replace(/\s+/g, ' ').trim().slice(0, LONGEST_CLUE);
  if (!isTyped(G) || G.phase !== 'talk' || seat !== G.turn || !plain(text)) return false;
  const before = G.clues.find(clue => plain(clue.text) === plain(text));
  if (before) return `${nameOf(G, before.seat)} said that already`;
  G.clues.push({ seat, text });
  tools.step({ sound: 'pencil' });
  if (G.clues.length >= LAPS * G.players.length) {
    startVote(G, tools);
    return true;
  }
  G.turn = (seat + 1) % G.players.length;
  G.msg = `${nameOf(G, seat)} wrote \u201c${text}\u201d. Now ${nameOf(G, G.turn)}.`;
  return true;
}

/* ---------- the vote ---------- */

export const readyNeeded = G => Math.floor(people(G).length / 2) + 1;
export const readyCount = G => people(G).filter(seat => G.ready[seat]).length;

/* On one screen a tap is enough. On own devices more than half have to want it. */
function wantVote(G, seat, tools) {
  if (G.phase !== 'talk' || G.ready[seat]) return false;
  G.ready[seat] = true;
  if (!G.online || readyCount(G) >= readyNeeded(G)) startVote(G, tools);
  return true;
}

function startVote(G, tools) {
  G.phase = 'vote';
  G.timer = null;
  G.msg = G.online ? 'Who is the imposter? Everyone votes.' : 'Count to three and point at the imposter. Who got the most fingers?';
  tools.step({ big: 'VOTE!', mood: 'good', text: 'Who is the imposter?', color: YELLOW, ids: [] });
}

function vote(G, seat, target, tools) {
  if (G.phase !== 'vote' || !Number.isInteger(target) || !G.players[target]) return false;
  if (!G.online) {
    accuse(G, target, tools);
    return true;
  }
  if (target === seat || G.votes[seat] !== NOBODY) return false;
  G.votes[seat] = target;
  if (G.votes.includes(NOBODY)) return true;
  tools.race();
  accuse(G, mostVoted(G), tools);
  return true;
}

export const votesFor = (G, target) => G.votes.filter(voted => voted === target).length;

/* A tie means nobody is accused. */
function mostVoted(G) {
  const counts = seats(G).map(seat => votesFor(G, seat));
  const most = Math.max(...counts);
  return counts.filter(count => count === most).length > 1 ? NOBODY : counts.indexOf(most);
}

function accuse(G, target, tools) {
  tools.race();
  G.accused = target;
  if (target === NOBODY) {
    endRound(G, tools);
    return;
  }
  tools.step({ sound: 'open', set: { phase: 'suspense', accused: target, msg: `${nameOf(G, target)} is\u2026` } });
  tools.step({ ms: SUSPENSE_MS });
  G.caught = G.imposters.includes(target);
  if (!G.caught || G.everybody || !G.rules.guess) {
    endRound(G, tools);
    return;
  }
  const others = tools.shuffle(KINDS[G.kind].words.filter(word => word !== G.word)).slice(0, TO_PICK_FROM - 1);
  G.words = tools.shuffle([G.word, ...others]);
  G.phase = 'guess';
  G.turn = target;
  G.msg = `Caught! ${nameOf(G, target)} has one last chance: which word was it?`;
  moment(G, target, 'Caught!');
  tools.step({ big: 'THE IMPOSTER!', mood: 'good', text: `It was ${nameOf(G, target)}`, color: colourOf(G, target), ids: [G.players[target].id] });
}

function guess(G, seat, k, tools) {
  if (G.phase !== 'guess' || seat !== G.accused || !(k in G.words) || !Number.isInteger(k)) return false;
  tools.race();
  G.guess = G.words[k];
  endRound(G, tools);
  return true;
}

/* ---------- the end of a round ---------- */

function gainOf(G, seat) {
  if (G.everybody) return 0;
  const isImposter = G.imposters.includes(seat);
  if (!G.caught) return isImposter ? FOR_ESCAPE : 0;
  if (G.guess === G.word) return isImposter ? FOR_GUESS : 0;
  return isImposter ? 0 : FOR_FRIENDS;
}

const namesText = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);

function tellEnd(G, tools) {
  const who = namesText(G.imposters.map(seat => nameOf(G, seat)));
  const were = G.imposters.length > 1 ? 'were the imposters' : 'was the imposter';
  const ids = G.imposters.map(seat => G.players[seat].id);
  if (G.everybody) {
    G.msg = 'There was no word at all. Everybody was the imposter!';
    tools.step({ big: 'EVERYBODY!', mood: 'good', text: 'You were all imposters', color: RED, ids });
    return;
  }
  if (!G.caught) {
    G.msg = `${G.accused === NOBODY ? 'A tie, so nobody was picked.' : `${nameOf(G, G.accused)} knew the word.`} ${who} ${were}!`;
    G.imposters.forEach(seat => moment(G, seat, 'Got away!'));
    tools.step({ big: 'GOT AWAY!', mood: 'bad', text: `${who} ${were}`, color: RED, ids });
    return;
  }
  if (G.guess === G.word) {
    G.msg = `${nameOf(G, G.accused)} was caught, but knew the word: ${G.word}!`;
    tools.step({ big: 'RIGHT!', mood: 'bad', text: `It was ${G.word}`, color: RED, ids });
    return;
  }
  G.msg = `Caught! ${who} ${were}. The word was ${G.word}.`;
  if (!G.guess) moment(G, G.accused, 'Caught!');
  tools.step({ big: G.guess ? 'WRONG!' : 'THE IMPOSTER!', mood: 'good', text: G.guess ? `It was ${G.word}, not ${G.guess}` : `${who} ${were}`, color: YELLOW, ids: [] });
}

function endRound(G, tools) {
  G.phase = 'result';
  G.gained = seats(G).map(seat => gainOf(G, seat));
  G.totals = G.totals.map((total, seat) => total + G.gained[seat]);
  G.turn = G.accused === NOBODY ? 0 : G.accused;
  tellEnd(G, tools);
}

function goOn(G, tools) {
  if (G.phase !== 'result') return false;
  if (G.round < rounds(G)) {
    startRound(G, tools);
    return true;
  }
  const order = seats(G).sort((a, b) => G.totals[b] - G.totals[a]);
  const [first, second] = order;
  const tie = G.totals[first] === G.totals[second];
  G.phase = 'over';
  G.msg = tie ? `A tie with ${pointsText(G.totals[first])}.` : `${nameOf(G, first)} wins with ${pointsText(G.totals[first])}.`;
  finish(G, order, tie ? 'It\u2019s a tie!' : winsText(nameOf(G, first)), seat => pointsText(G.totals[seat]));
  return true;
}

/* ---------- what a player sees ---------- */

const isOpen = G => G.phase === 'result' || G.phase === 'over';

/* On one screen a card only shows while it is passed round. */
const cardOf = (G, seat) => (G.online || G.phase === 'look' ? seat : NOBODY);

function imposterText(G) {
  if (G.rules.hint) return `It has to do with: ${KINDS[G.kind].name}`;
  return G.many > 1 ? 'You don\u2019t know the word. Nor who the others are.' : 'You don\u2019t know the word. Don\u2019t let it show!';
}

function secretFor(G, seat) {
  const isImposter = G.imposters.includes(seat);
  return isImposter
    ? { kind: 'secret', title: 'You are the', name: 'Imposter', sub: imposterText(G), color: RED }
    : { kind: 'secret', title: 'The word is', name: G.word, sub: KINDS[G.kind].name, color: 'var(--p-green)' };
}

const pickCells = (G, seat) => seats(G).filter(target => !G.online || target !== seat).map(target => ({ label: nameOf(G, target), color: colourOf(G, target), act: { a: 'vote', target } }));
const waitText = count => (count === 1 ? 'Waiting for 1 more' : `Waiting for ${count} more`);

function talkRemote(G, seat, base, live) {
  const more = readyNeeded(G) - readyCount(G);
  const wants = { label: 'Vote now', act: { a: 'ready' } };
  if (!G.online) return { ...base, prompt: 'Heard enough?', buttons: live ? [wants] : [] };
  const button = G.ready[seat] ? [] : [{ ...wants, label: 'I\u2019m ready to vote', alt: isTyped(G) && G.turn === seat }];
  const secret = secretFor(G, seat);
  if (G.ready[seat]) return { ...base, prompt: more === 1 ? '1 more has to be ready' : `${more} more have to be ready`, board: secret };
  if (!isTyped(G)) return { ...base, prompt: 'Say one word when it\u2019s your turn', board: secret, buttons: live ? button : [] };
  if (G.turn !== seat) return { ...base, prompt: `${nameOf(G, G.turn)} is writing`, board: secret, buttons: live ? button : [] };
  const field = { kind: 'text', key: `clue-${G.started}-${G.round}-${G.clues.length}`, placeholder: 'One word about it', label: 'Send', max: LONGEST_CLUE, act: { a: 'clue' }, live };
  return { ...base, turn: true, prompt: 'Your turn: one word about it', board: { kind: 'stack', parts: [secret, field] } };
}

export const engine = {
  passAround: true,
  wholeBoard: false,
  options: [
    { key: 'imposters', label: 'Imposters', sub: 'Two need 5 players, three need 7', choices: [['1', 1], ['2', 2], ['3', 3]], value: 1 },
    { key: 'hint', label: 'The imposter sees', sub: 'Besides being the imposter', choices: [['Nothing', 0], ['What it\u2019s about', 1]], value: 0 },
    { key: 'guess', label: 'Last chance', sub: 'A caught imposter may guess the word', choices: [['Yes', 1], ['No', 0]], value: 1 },
    { key: 'time', label: 'Time to talk', sub: 'Minutes', choices: [['No limit', 0], ['2', 2], ['4', 4]], value: 0 },
    { key: 'surprise', label: 'Surprises', sub: 'Now and then everybody is the imposter', choices: [['No', 0], ['Yes', 1]], value: 0 },
    { key: 'clues', label: 'Clues', sub: 'On own devices: write them when you can\u2019t hear each other', choices: [['Say them', 0], ['Write them', 1]], value: 0, rooms: true },
    { key: 'rounds', label: 'Rounds', sub: 'In the game', choices: [['3', 3], ['5', 5], ['8', 8]], value: 5 },
    { key: 'kinds', label: 'Words about', sub: 'Pick as many as you like', many: true, choices: KINDS.map(({ name }, k) => [name, 2 ** k]), value: ALL_KINDS }
  ],
  turnOf: G => (G.over ? -1 : G.turn),
  anytime: () => true,

  setup({ players, level = 2, rules = {}, online = false, last = null }, tools) {
    const G = { players, level, rules, online, turn: 0, over: false, round: 0, totals: players.map(() => 0), used: (last && last.used) || [], many: countFor(players.length, rules.imposters) };
    startRound(G, tools);
    return G;
  },

  act(G, seat, { a, k, target, text }, tools) {
    if (G.over) return false;
    if (a === 'seen') return G.phase === 'look' && look(G, seat, tools);
    if (a === 'clue') return giveClue(G, seat, text, tools);
    if (a === 'ready') return wantVote(G, seat, tools);
    if (a === 'vote') return vote(G, seat, target, tools);
    if (a === 'guess') return guess(G, seat, k, tools);
    return a === 'next' && goOn(G, tools);
  },

  /* Only players who are gone have a CPU in their seat: it keeps the game moving. */
  next(G) {
    const cpu = engine.waitingFor(G, true).find(seat => G.players[seat].cpu);
    if (cpu !== undefined) return { kind: 'cpu', seat: cpu, wait: 900, vary: 500 };
    return G.phase === 'talk' && G.timer ? { kind: 'time', at: G.timer.until } : null;
  },

  advance: (G, due, tools) => startVote(G, tools),

  waitingFor(G, all = false) {
    const busy = {
      look: () => (G.online ? seats(G).filter(seat => !G.seen[seat]) : [G.turn]),
      talk: () => (isTyped(G) ? [G.turn] : []),
      vote: () => (G.online ? seats(G).filter(seat => G.votes[seat] === NOBODY) : []),
      guess: () => [G.accused]
    }[G.phase];
    return (busy ? busy() : []).filter(seat => all || !G.players[seat].cpu);
  },

  think(G, seat) {
    if (G.phase === 'look') return { a: 'seen' };
    if (G.phase === 'talk') return isTyped(G) ? { a: 'clue', text: `Pass ${G.clues.length + 1}` } : { a: 'ready' };
    if (G.phase === 'guess') return { a: 'guess', k: Math.floor(Math.random() * G.words.length) };
    if (G.phase !== 'vote') return { a: 'next' };
    const others = seats(G).filter(target => target !== seat);
    return { a: 'vote', target: others[Math.floor(Math.random() * others.length)] };
  },

  view(G, seat) {
    const open = isOpen(G);
    const card = cardOf(G, seat);
    const isImposter = G.imposters.includes(card);
    const knows = open || (card >= 0 && !isImposter && !!G.word);
    const shown = open ? G.imposters : G.phase === 'guess' ? G.imposters.filter(who => who === G.accused || who === card) : isImposter ? [card] : [];
    return {
      ...G,
      word: knows ? G.word : '',
      kind: knows || G.phase === 'guess' || (isImposter && G.rules.hint) ? G.kind : NOBODY,
      imposters: shown,
      everybody: open && G.everybody,
      votes: open || G.phase === 'guess' ? G.votes : G.votes.map((voted, voter) => (voter === seat || voted === NOBODY ? voted : VOTED)),
      used: []
    };
  },

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: null, buttons: [] };
    const live = !G.over && !busy;
    const base = { me: { name: nameOf(G, seat), color: colourOf(G, seat), sub: pointsText(G.totals[seat]) }, turn: false, status: G.msg, board: null, buttons: [] };
    if (G.over || G.phase === 'suspense') return base;
    if (G.phase === 'look') {
      if (G.online && G.seen[seat]) return { ...base, prompt: waitText(G.seen.filter(seen => !seen).length), board: secretFor(G, seat) };
      return { ...base, turn: true, prompt: 'Hold the card to look', board: secretFor(G, seat), buttons: live ? [{ label: G.online ? 'I know it' : 'Seen it, pass it on', act: { a: 'seen' } }] : [] };
    }
    if (G.phase === 'talk') return talkRemote(G, seat, base, live);
    if (G.phase === 'vote') {
      const voted = G.online && G.votes[seat] !== NOBODY;
      if (voted) return { ...base, prompt: `You voted for ${nameOf(G, G.votes[seat])}. ${waitText(G.votes.filter(vote => vote === NOBODY).length)}` };
      return { ...base, turn: G.online, prompt: G.online ? 'Who is the imposter?' : 'Tap who got the most fingers', board: { kind: 'picks', cells: pickCells(G, seat), live } };
    }
    if (G.phase === 'guess') {
      if (G.online && seat !== G.accused) return { ...base, prompt: `${nameOf(G, G.accused)} is guessing the word` };
      return { ...base, turn: true, prompt: 'Which word was it?', board: { kind: 'picks', cells: G.words.map((label, k) => ({ label, act: { a: 'guess', k } })), live } };
    }
    return { ...base, prompt: G.gained[seat] && G.online ? `+${pointsText(G.gained[seat])}` : '', buttons: live ? [{ label: G.round < rounds(G) ? 'Next round' : 'See who won', act: { a: 'next' } }] : [] };
  }
};
