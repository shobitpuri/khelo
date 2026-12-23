import { createKit } from '../kit/kit.js';
import { findPlace, lastLetter, placeKey, placesStartingWith } from '../shared/places.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'atlas-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const START_LETTERS = 'abcdgjklmnprst';
  const GAME = {
    title: 'Atlas',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><circle cx="20" cy="20" r="17" fill="#2563e0"/><path d="M9 14c4 1 6-2 9 0s1 6 5 6 5-3 8-1M7 25c3-1 6 1 8 4M24 30c2-3 5-3 8-6" stroke="#5fd38a" stroke-width="3.4" stroke-linecap="round" fill="none"/><circle cx="20" cy="20" r="17" fill="none" stroke="#fffaf0" stroke-width="2"/></svg>',
    lead: 'Name a place that starts with the last letter of the one before. Countries, states and cities all count.',
    min: 2,
    max: 8,
    defaultCpus: 2,
    levels: true,
    hotseat: true,
    cpuLabel: 'Computer players',
    note: 'Share this screen and pass it round, or play the computer. In big picture mode everyone types on their phone.',
    startLabel: 'Start',
    options: [
      { key: 'time', label: 'Time per turn', sub: 'Seconds to answer', choices: [['15 s', 15], ['25 s', 25], ['40 s', 40]], value: 25 },
      { key: 'lives', label: 'Lives', sub: 'Misses before you are out', choices: [['1', 1], ['2', 2], ['3', 3]], value: 2 }
    ],
    rules: `<ul>
      <li>The first player names a place starting with the letter shown. Countries, Indian states and cities, and big world cities all count.</li>
      <li>Each next place must start with the <b>last letter</b> of the place before it. Delhi is followed by an I: India, Indore, Istanbul…</li>
      <li>No place can be used twice in a game.</li>
      <li>Run out of time or give up and you lose a life. Lose them all and you are out.</li>
      <li>The last player still in wins. Each place you name scores a point for the podium.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, toast, winsText } = kit;

  const turnSeconds = G => (G.rules && G.rules.time) || 25;
  const alive = (G, pi) => G.lives[pi] > 0;
  const placesText = n => (n === 1 ? '1 place' : `${n} places`);

  /* ---------- rules ---------- */

  function setupGame(G) {
    const lives = (G.rules && G.rules.lives) || 2;
    G.lives = G.players.map(() => lives);
    G.points = G.players.map(() => 0);
    G.chain = [];
    G.letter = START_LETTERS[randomInt(START_LETTERS.length)];
    G.turn = 0;
    G.note = { n: 0, text: '', to: -1 };
    G.deadline = Date.now() + turnSeconds(G) * 1000;
    say(`${G.players[0].name} starts: a place beginning with ${G.letter.toUpperCase()}.`);
    sfx.deal();
  }

  function restoreGame(G) {
    G.deadline = Date.now() + turnSeconds(G) * 1000;
  }

  function nextAlive(G, from) {
    for (let k = 1; k <= G.players.length; k++) {
      const pi = (from + k) % G.players.length;
      if (alive(G, pi)) return pi;
    }
    return from;
  }

  function freshLetter(G, letter) {
    const used = new Set(G.chain.map(link => link.name));
    if (placesStartingWith(letter).some(name => !used.has(name))) return letter;
    return START_LETTERS[randomInt(START_LETTERS.length)];
  }

  function tell(G, pi, text) {
    G.note = { n: G.note.n + 1, text, to: pi };
    if (!online.active) toast(text);
    sfx.nope();
    render();
    save();
  }

  function sayPlace(G, pi, text) {
    if (G.over || pi !== G.turn) return;
    const name = findPlace(text);
    if (!name) {
      tell(G, pi, `"${text}" isn't on our map. Try another place.`);
      return;
    }
    if (placeKey(name)[0] !== G.letter) {
      tell(G, pi, `${name} starts with ${placeKey(name)[0].toUpperCase()}. You need ${G.letter.toUpperCase()}.`);
      return;
    }
    if (G.chain.some(link => link.name === name)) {
      tell(G, pi, `${name} has already been used.`);
      return;
    }
    G.chain.push({ name, pi });
    G.points[pi] += 1;
    G.letter = freshLetter(G, lastLetter(name));
    G.turn = nextAlive(G, pi);
    G.deadline = Date.now() + turnSeconds(G) * 1000;
    sfx.good();
    say(`${G.players[pi].name}: ${name}! ${G.players[G.turn].name} needs ${G.letter.toUpperCase()}.`);
    render();
    save();
  }

  function loseLife(G, pi, reason) {
    if (G.over || pi !== G.turn) return;
    const player = G.players[pi];
    G.lives[pi] -= 1;
    sfx.bad();
    const left = G.players.filter((p, k) => alive(G, k));
    if (!alive(G, pi)) online.event({ big: 'OUT!', text: `${player.name} is out`, color: colorOf(pi), ids: [player.id] });
    if (left.length <= 1) {
      endGame(G, `${reason} ${player.name} is out.`);
      return;
    }
    G.turn = nextAlive(G, pi);
    G.deadline = Date.now() + turnSeconds(G) * 1000;
    const lost = alive(G, pi) ? `${player.name} loses a life.` : `${player.name} is out!`;
    say(`${reason} ${lost} ${G.players[G.turn].name} needs ${G.letter.toUpperCase()}.`);
    render();
    save();
  }

  function endGame(G, text) {
    const order = G.players.map((p, pi) => pi).sort((a, b) => G.lives[b] - G.lives[a] || G.points[b] - G.points[a]);
    say(`${text} ${G.players[order[0]].name} wins!`);
    finish(order, winsText(G.players[order[0]].name), pi => placesText(G.points[pi]));
  }

  /* ---------- computer players and the clock ---------- */

  function cpuTurn(G) {
    return G.over ? -1 : G.turn;
  }

  function cpuDelay(G) {
    const left = Math.max(0, G.deadline - Date.now());
    if (!G.players[G.turn].cpu) return left;
    return Math.min(left, 1500 + randomInt(2500));
  }

  function cpuPlay(G, pi) {
    const player = G.players[pi];
    if (!player.cpu) {
      if (Date.now() >= G.deadline - 50) loseLife(G, pi, 'Time up!');
      return;
    }
    const used = new Set(G.chain.map(link => link.name));
    const options = placesStartingWith(G.letter).filter(name => !used.has(name));
    const slip = [0, 0.3, 0.12, 0.03][G.level] || 0.12;
    if (!options.length || Math.random() < slip) {
      loseLife(G, pi, `${player.name} can't think of one.`);
      return;
    }
    sayPlace(G, pi, options[randomInt(options.length)]);
  }

  /* ---------- views ---------- */

  function hearts(G, pi) {
    const full = (G.rules && G.rules.lives) || 2;
    return '♥'.repeat(Math.max(0, G.lives[pi])) + '♡'.repeat(Math.max(0, full - G.lives[pi]));
  }

  function seatInfo(G, pi) {
    return { sub: `${hearts(G, pi)} · ${placesText(G.points[pi])}`, count: 0, on: !G.over && G.turn === pi, out: !alive(G, pi) };
  }

  function renderCenter(G) {
    const left = Math.max(0, (G.deadline - Date.now()) / 1000);
    const total = turnSeconds(G);
    const recent = G.chain.slice(-8).map((link, k, list) => {
      const last = k === list.length - 1 ? ' last' : '';
      return `<span class="atlink${last}" style="--c:${colorOf(link.pi)}">${esc(link.name)}</span>`;
    }).join('<i>→</i>');
    const timer = G.over ? '' : `<div class="attimer"><i style="--from:${(left / total).toFixed(3)};animation-duration:${left.toFixed(1)}s"></i></div>`;
    return `<div class="atletter"><small>Next place starts with</small><b>${G.letter.toUpperCase()}</b></div>${timer}
      <div class="atchain">${recent || '<span class="atempty">No places yet</span>'}</div>
      <p class="atcount">${placesText(G.chain.length)} named</p>`;
  }

  function phoneView(pi) {
    const G = game();
    const live = !G.over && G.turn === pi && alive(G, pi);
    const seconds = Math.max(0, Math.round((G.deadline - Date.now()) / 1000));
    const view = {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: `${hearts(G, pi)} · ${placesText(G.points[pi])}` },
      turn: live,
      status: G.msg,
      prompt: live ? `A place starting with ${G.letter.toUpperCase()}` : alive(G, pi) ? '' : 'You are out. Cheer the others on!',
      board: { kind: 'text', key: `atlas-${G.chain.length}`, placeholder: `Starts with ${G.letter.toUpperCase()}`, label: 'Say it', act: { a: 'say' }, live, max: 40, timer: live ? { left: seconds, total: turnSeconds(G) } : null },
      buttons: live ? [{ label: 'Give up (lose a life)', warn: true, act: { a: 'pass' } }] : []
    };
    if (G.note.to === pi && G.note.text) view.note = { n: G.note.n, text: G.note.text };
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G) return;
    if (action.a === 'say') sayPlace(G, pi, String(action.text || '').slice(0, 40));
    if (action.a === 'pass') loseLife(G, pi, `${G.players[pi].name} gives up.`);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
