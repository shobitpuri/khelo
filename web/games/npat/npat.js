import { createKit } from '../kit/kit.js';
import { CATEGORIES, answersFor, isKnown } from './answers.js';
import { fits, scoreRound } from './rules.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'npat-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVWY';
  const GRACE_MS = 5000;
  const REVIEW_MS = 30000;
  const GAME = {
    title: 'Name Place Animal Thing',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="6" y="3" width="28" height="34" rx="4" fill="#fffaf0"/><path d="M11 12h18M11 19h18M11 26h18M11 33h12" stroke="#c9b89a" stroke-width="2" stroke-linecap="round"/><circle cx="30" cy="9" r="7" fill="#e03a3e"/><text x="30" y="12.5" text-anchor="middle" font-size="10" font-weight="800" fill="#fff" font-family="Baloo 2,sans-serif">M</text></svg>',
    lead: 'A letter is drawn. Write a name, a place, an animal and a thing that start with it, fast.',
    min: 2,
    max: 8,
    defaultCpus: 2,
    levels: true,
    cpuLabel: 'Computer players',
    note: 'Answers are secret until the round ends, so on one screen you play the computer. To play with family, use big picture mode: everyone writes on their phone.',
    startLabel: 'Draw a letter',
    options: [
      { key: 'rounds', label: 'Rounds', sub: 'Letters in the game', choices: [['3', 3], ['5', 5], ['8', 8]], value: 5 },
      { key: 'time', label: 'Time per letter', sub: 'Seconds to write', choices: [['45 s', 45], ['60 s', 60], ['90 s', 90]], value: 60 },
      { key: 'food', label: 'Categories', sub: 'Add a fifth column', choices: [['Classic four', 0], ['Add Food', 1]], value: 0 }
    ],
    rules: `<ul>
      <li>Each round a letter is drawn. Write a <b>Name</b>, a <b>Place</b>, an <b>Animal</b> and a <b>Thing</b> starting with it.</li>
      <li>Filled every box? Press <b>Stop!</b> Everyone else gets five more seconds, then pens down.</li>
      <li>An answer nobody else wrote scores 10. An answer someone else also wrote scores 5. Blank or wrong letter scores 0.</li>
      <li>After each round, players can challenge an answer they think is made up. If most of the other players agree, it scores 0. On one screen against the computer, your answers are taken on trust.</li>
      <li>Most points after the last letter wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, winsText } = kit;

  const rounds = G => (G.rules && G.rules.rounds) || 5;
  const seconds = G => (G.rules && G.rules.time) || 60;
  const categoriesOf = G => CATEGORIES.filter(c => c.key !== 'food' || (G.rules && G.rules.food));
  const humans = G => G.players.map((p, pi) => pi).filter(pi => !G.players[pi].cpu);
  const filledCount = (G, pi) => categoriesOf(G).filter(c => fits(G.answers[pi][c.key], G.letter)).length;
  const allFilled = (G, pi) => filledCount(G, pi) === categoriesOf(G).length;
  const pointsText = n => (n === 1 ? '1 point' : `${n} points`);

  /* ---------- rounds ---------- */

  function setupGame(G) {
    G.totals = G.players.map(() => 0);
    G.round = 0;
    G.letters = [];
    G.turn = 0;
    startRound(G);
  }

  function restoreGame(G) {
    if (G.phase === 'write') G.deadline = Date.now() + seconds(G) * 1000;
    if (G.phase === 'stopping') G.deadline = Date.now() + GRACE_MS;
    if (G.phase === 'review') G.deadline = Date.now() + REVIEW_MS;
  }

  function drawLetter(G) {
    const left = [...LETTERS].filter(l => !G.letters.includes(l));
    return left[randomInt(left.length)];
  }

  function startRound(G) {
    G.round += 1;
    G.letter = drawLetter(G);
    G.letters.push(G.letter);
    G.phase = 'write';
    G.answers = G.players.map(() => ({}));
    G.strikes = {};
    G.ready = G.players.map(p => p.cpu);
    G.scores = null;
    G.stopper = -1;
    G.deadline = Date.now() + seconds(G) * 1000;
    G.cpuStops = G.players.map((p, pi) => (p.cpu ? planCpu(G, pi) : 0));
    say(`Round ${G.round}: the letter is ${G.letter}!`);
    online.event({ big: G.letter, text: `Round ${G.round}: write fast!`, color: '#f5b800', ids: [] });
    sfx.deal();
  }

  function planCpu(G, pi) {
    const miss = [0, 0.4, 0.18, 0.05][G.level] || 0.18;
    for (const cat of categoriesOf(G)) {
      const options = answersFor(cat.key, G.letter);
      if (options.length && Math.random() > miss) G.answers[pi][cat.key] = options[randomInt(options.length)];
    }
    if (G.level < 3 || !allFilled(G, pi)) return 0;
    return Date.now() + seconds(G) * 1000 * (0.55 + Math.random() * 0.3);
  }

  function setAnswer(G, pi, cat, value) {
    if (!['write', 'stopping'].includes(G.phase) || !categoriesOf(G).some(c => c.key === cat)) return;
    G.answers[pi][cat] = String(value || '').slice(0, 30);
    render();
    save();
  }

  function stop(G, pi) {
    if (G.phase !== 'write' || !allFilled(G, pi)) return;
    G.phase = 'stopping';
    G.stopper = pi;
    G.deadline = Date.now() + GRACE_MS;
    say(`${G.players[pi].name} says STOP! Five seconds left.`);
    online.event({ big: 'STOP!', text: `${G.players[pi].name} finished first`, color: colorOf(pi), ids: [G.players[pi].id] });
    sfx.bad();
    render();
    save();
  }

  function isStruck(G, pi, cat) {
    const voters = (G.strikes[`${pi}:${cat}`] || []).length;
    const others = humans(G).filter(h => h !== pi).length;
    return others > 0 && voters > others / 2;
  }

  function rescore(G) {
    G.scores = scoreRound(G.answers, categoriesOf(G).map(c => c.key), G.letter, (pi, cat) => isStruck(G, pi, cat));
  }

  const roundTotal = (G, pi) => categoriesOf(G).reduce((sum, c) => sum + (G.scores ? G.scores[pi][c.key] : 0), 0);

  function review(G) {
    G.phase = 'review';
    G.deadline = Date.now() + REVIEW_MS;
    rescore(G);
    const best = G.players.map((p, pi) => pi).sort((a, b) => roundTotal(G, b) - roundTotal(G, a))[0];
    say(`Pens down! ${G.players[best].name} leads this round with ${pointsText(roundTotal(G, best))}.`);
    sfx.good();
    render();
    save();
  }

  function challenge(G, pi, target, cat) {
    if (G.phase !== 'review' || pi === target || G.players[pi].cpu) return;
    const key = `${target}:${cat}`;
    const voters = G.strikes[key] || [];
    G.strikes[key] = voters.includes(pi) ? voters.filter(v => v !== pi) : [...voters, pi];
    rescore(G);
    render();
    save();
  }

  function markReady(G, pi) {
    if (G.phase !== 'review') return;
    G.ready[pi] = true;
    if (G.ready.every(Boolean)) nextRound(G);
    else {
      render();
      save();
    }
  }

  function nextRound(G) {
    G.players.forEach((p, pi) => { G.totals[pi] += roundTotal(G, pi); });
    if (G.round >= rounds(G)) {
      const order = G.players.map((p, pi) => pi).sort((a, b) => G.totals[b] - G.totals[a]);
      say(`That was the last letter. ${G.players[order[0]].name} wins!`);
      finish(order, winsText(G.players[order[0]].name), pi => pointsText(G.totals[pi]));
      return;
    }
    startRound(G);
    render();
    save();
  }

  /* ---------- the clock and computer players ---------- */

  function cpuTurn(G) {
    return G.over ? -1 : 0;
  }

  function nextCpuStop(G) {
    const times = G.cpuStops.filter(Boolean);
    return times.length ? Math.min(...times) : Infinity;
  }

  function cpuDelay(G) {
    const at = G.phase === 'write' ? Math.min(G.deadline, nextCpuStop(G)) : G.deadline;
    return Math.max(100, at - Date.now());
  }

  function cpuPlay(G) {
    const now = Date.now();
    if (G.phase === 'write' && now >= nextCpuStop(G) && now < G.deadline) {
      stop(G, G.cpuStops.indexOf(nextCpuStop(G)));
      return;
    }
    if (now < G.deadline - 50) {
      kit.scheduleCpu();
      return;
    }
    if (G.phase === 'write' || G.phase === 'stopping') review(G);
    else if (G.phase === 'review') nextRound(G);
  }

  /* ---------- views ---------- */

  function timerFor(G) {
    const total = G.phase === 'write' ? seconds(G) : G.phase === 'stopping' ? GRACE_MS / 1000 : REVIEW_MS / 1000;
    const left = Math.max(0, Math.round((G.deadline - Date.now()) / 1000));
    return { left, total };
  }

  function seatInfo(G, pi) {
    if (G.phase === 'review') return { sub: `+${roundTotal(G, pi)} · ${pointsText(G.totals[pi])}`, count: 0, on: false, tag: G.ready[pi] && !G.players[pi].cpu ? 'Ready' : '' };
    const filled = G.players[pi].cpu ? 0 : filledCount(G, pi);
    const progress = G.players[pi].cpu ? 'writing…' : `${filled} of ${categoriesOf(G).length}`;
    return { sub: `${progress} · ${pointsText(G.totals[pi])}`, count: 0, on: G.stopper === pi };
  }

  function writeCenter(G) {
    const timer = timerFor(G);
    const chips = categoriesOf(G).map(c => `<span>${c.label}</span>`).join('');
    const stopped = G.phase === 'stopping' ? `<p class="npstop">STOP! called by ${esc(G.players[G.stopper].name)}</p>` : '';
    return `<div class="npletter"><b>${G.letter}</b></div>
      <div class="nptimer${G.phase === 'stopping' ? ' hurry' : ''}"><i style="--from:${(timer.left / timer.total).toFixed(3)};animation-duration:${timer.left}s"></i></div>
      ${stopped}<div class="npcats">${chips}</div><p class="npround">Round ${G.round} of ${rounds(G)}</p>`;
  }

  function reviewCenter(G) {
    const cats = categoriesOf(G);
    const head = `<tr><th></th>${cats.map(c => `<th>${c.label}</th>`).join('')}<th>Round</th></tr>`;
    const rows = G.players.map((p, pi) => {
      const cells = cats.map(c => {
        const text = G.answers[pi][c.key] || '';
        const points = G.scores[pi][c.key];
        const struck = isStruck(G, pi, c.key);
        const unknown = fits(text, G.letter) && !isKnown(c.key, G.letter, text);
        const classes = [struck ? 'struck' : '', points === 10 ? 'ten' : points === 5 ? 'five' : 'zero'].join(' ');
        const votes = (G.strikes[`${pi}:${c.key}`] || []).length;
        return `<td class="${classes}"><span>${esc(text) || '—'}${unknown ? '<sup title="Not in our word list">?</sup>' : ''}</span><em>${points}${votes ? ` · ✋${votes}` : ''}</em></td>`;
      }).join('');
      return `<tr><th style="--c:${colorOf(pi)}">${esc(p.name)}</th>${cells}<td class="sum">+${roundTotal(G, pi)}</td></tr>`;
    }).join('');
    return `<div class="npreview"><p class="nphead">Letter <b>${G.letter}</b> · round ${G.round} of ${rounds(G)}</p><div class="npscroll"><table>${head}${rows}</table></div></div>`;
  }

  function renderCenter(G) {
    return G.phase === 'review' ? reviewCenter(G) : writeCenter(G);
  }

  function writeView(G, pi) {
    const writing = G.phase === 'write' || G.phase === 'stopping';
    return {
      kind: 'form',
      live: writing,
      timer: timerFor(G),
      fields: categoriesOf(G).map(c => ({
        key: `npat-${G.round}-${c.key}`,
        label: c.label,
        value: G.answers[pi][c.key] || '',
        placeholder: `${G.letter}…`,
        send: { a: 'answer', cat: c.key },
        max: 30
      })),
      button: G.phase === 'write' ? { label: 'Stop!', act: { a: 'stop' }, off: !allFilled(G, pi) } : null
    };
  }

  function reviewList(G, pi) {
    const items = [];
    G.players.forEach((p, target) => {
      if (target === pi) return;
      categoriesOf(G).forEach(c => {
        const text = G.answers[target][c.key];
        if (!fits(text, G.letter)) return;
        const mine = (G.strikes[`${target}:${c.key}`] || []).includes(pi);
        items.push({
          label: `${p.name}: ${text}`,
          sub: `${c.label} · ${G.scores[target][c.key]} points${isStruck(G, target, c.key) ? ' · struck out' : ''}`,
          color: colorOf(target),
          buttons: [{ label: mine ? 'Take back challenge' : 'Challenge', alt: !mine, act: { a: 'challenge', target, cat: c.key } }]
        });
      });
    });
    return items;
  }

  function phoneView(pi) {
    const G = game();
    const base = { me: { name: G.players[pi].name, color: colorOf(pi), sub: pointsText(G.totals[pi]) }, status: G.msg };
    if (G.phase !== 'review') {
      const prompt = G.phase === 'stopping' ? 'STOP! Finish your last answer' : `Letter ${G.letter}: fill every box`;
      return { ...base, turn: true, prompt, board: writeView(G, pi), buttons: [] };
    }
    const view = {
      ...base,
      turn: !G.ready[pi],
      prompt: G.ready[pi] ? 'Waiting for the others' : `You scored ${roundTotal(G, pi)} this round`,
      buttons: G.over || G.ready[pi] ? [] : [{ label: G.round >= rounds(G) ? 'See the results' : 'Next letter', act: { a: 'ready' } }]
    };
    const items = humans(G).length > 1 ? reviewList(G, pi) : [];
    if (items.length) view.list = { title: 'Think one is made up? Challenge it', items };
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'answer') setAnswer(G, pi, action.cat, action.value);
    if (action.a === 'stop') stop(G, pi);
    if (action.a === 'challenge') challenge(G, pi, action.target, action.cat);
    if (action.a === 'ready') markReady(G, pi);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
