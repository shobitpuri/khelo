import { createKit } from '../kit/kit.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'tambola-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Tambola',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="2" y="8" width="36" height="24" rx="5" fill="#f5b800"/><g fill="#fffdf7"><rect x="5" y="11" width="8" height="8" rx="2"/><rect x="16" y="21" width="8" height="8" rx="2"/><rect x="27" y="11" width="8" height="8" rx="2"/></g><circle cx="20" cy="15" r="5" fill="#e03a3e"/></svg>',
    lead: 'Numbers are called out. Mark them on your ticket and be first to claim each prize.',
    min: 2,
    max: 12,
    defaultCpus: 3,
    levels: false,
    cpuLabel: 'Computer players',
    note: 'On one screen you play against the computer. To play with family, use online mode from the games menu: the TV calls the numbers and everyone marks a ticket on their phone.',
    startLabel: 'Get my ticket',
    panelFirst: true,
    options: [{ key: 'pace', label: 'Calling speed', sub: 'Seconds between numbers', choices: [['Relaxed', 9], ['Normal', 6], ['Quick', 4]], value: 6 }],
    rules: `<ul>
      <li>Everyone gets a ticket with 15 numbers in 3 rows. Numbers 1 to 90 are called one at a time.</li>
      <li>Tap a called number on your ticket to mark it.</li>
      <li>Claim a prize as soon as you have it: <b>Early Five</b> (any 5 numbers), <b>Top Line</b>, <b>Middle Line</b>, <b>Bottom Line</b> and <b>Full House</b> (all 15).</li>
      <li>Each prize goes to the first correct claim. Claim too early and you get a big <b>BOGEY!</b> in front of everyone.</li>
      <li>The game ends when someone wins Full House.</li>
    </ul>`
  };
  const PRIZES = [
    { key: 'early', label: 'Early Five', worth: 1 },
    { key: 'top', label: 'Top Line', worth: 1 },
    { key: 'middle', label: 'Middle Line', worth: 1 },
    { key: 'bottom', label: 'Bottom Line', worth: 1 },
    { key: 'full', label: 'Full House', worth: 2 }
  ];
  const CALLS = {
    1: 'Kelly\u2019s eye', 2: 'One little duck', 3: 'Cup of tea', 4: 'Knock at the door', 5: 'Man alive', 6: 'Half a dozen', 7: 'Lucky seven', 8: 'One fat lady',
    9: 'Doctor\u2019s orders', 10: 'Cock and hen', 11: 'Legs eleven', 12: 'One dozen', 13: 'Unlucky for some', 16: 'Sweet sixteen', 18: 'Coming of age', 20: 'One score',
    21: 'Key of the door', 22: 'Two little ducks', 25: 'Duck and dive', 26: 'Pick and mix', 28: 'Overweight', 30: 'Dirty Gertie', 32: 'Buckle my shoe', 33: 'All the threes',
    36: 'Three dozen', 39: 'Steps', 40: 'Naughty forty', 44: 'All the fours', 45: 'Halfway there', 48: 'Four dozen', 50: 'Half a century', 52: 'Deck of cards',
    55: 'All the fives', 57: 'Heinz varieties', 59: 'Brighton line', 60: 'Five dozen', 64: 'Almost retired', 66: 'Clickety click', 69: 'Either way up', 73: 'Queen bee',
    76: 'Trombones', 77: 'Two little crutches', 80: 'Eight and blank', 81: 'Stop and run', 85: 'Staying alive', 86: 'Between the sticks', 88: 'Two fat ladies', 89: 'Nearly there', 90: 'Top of the house'
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, shuffle, toast, winsText } = kit;


  let claimTimers = [];
  let shownBall = 0;

  /* ---------- tickets ---------- */

  function makeTicket() {
    for (let attempt = 0; attempt < 500; attempt++) {
      const counts = Array(9).fill(1);
      let extra = 6;
      while (extra > 0) {
        const c = randomInt(9);
        if (counts[c] < 3) {
          counts[c] += 1;
          extra -= 1;
        }
      }
      const rows = [0, 0, 0];
      const layout = Array.from({ length: 3 }, () => Array(9).fill(false));
      const order = counts.map((n, c) => c).sort((a, b) => counts[b] - counts[a] || randomInt(3) - 1);
      let ok = true;
      for (const c of order) {
        const choice = [0, 1, 2].sort((a, b) => rows[a] - rows[b] || randomInt(3) - 1).slice(0, counts[c]);
        if (choice.some(r => rows[r] >= 5)) {
          ok = false;
          break;
        }
        choice.forEach(r => {
          layout[r][c] = true;
          rows[r] += 1;
        });
      }
      if (!ok || rows.some(n => n !== 5)) continue;
      const cells = Array(27).fill(0);
      for (let c = 0; c < 9; c++) {
        const low = c === 0 ? 1 : c * 10;
        const high = c === 8 ? 90 : c * 10 + 9;
        const pool = [];
        for (let n = low; n <= high; n++) pool.push(n);
        const picked = shuffle(pool).slice(0, counts[c]).sort((a, b) => a - b);
        let k = 0;
        for (let r = 0; r < 3; r++) {
          if (layout[r][c]) cells[r * 9 + c] = picked[k++];
        }
      }
      return cells;
    }
    throw new Error('could not make a ticket');
  }

  function needed(ticket, prize) {
    const numbers = row => ticket.slice(row * 9, row * 9 + 9).filter(Boolean);
    if (prize === 'top') return numbers(0);
    if (prize === 'middle') return numbers(1);
    if (prize === 'bottom') return numbers(2);
    return ticket.filter(Boolean);
  }

  function hasPrize(ticket, marked, prize) {
    const set = new Set(marked);
    if (prize === 'early') return ticket.filter(n => n && set.has(n)).length >= 5;
    return needed(ticket, prize).every(n => set.has(n));
  }

  /* ---------- rules ---------- */

  function setupGame(G) {
    G.tickets = G.players.map(() => makeTicket());
    G.marked = G.players.map(() => []);
    G.bag = shuffle(Array.from({ length: 90 }, (_, k) => k + 1));
    G.called = [];
    G.won = {};
    G.points = G.players.map(() => 0);
    G.nextCall = Date.now() + 2500;
    G.turn = 0;
    say('Tickets are out. The first number is coming up!');
    sfx.deal();
  }

  function restoreGame(G) {
    G.nextCall = Date.now() + 2500;
  }

  function speak(text) {
    if (!kit.S.sound) return;
    if (online.speak) {
      online.speak(text);
      return;
    }
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const line = new SpeechSynthesisUtterance(text);
      line.rate = 0.95;
      speechSynthesis.speak(line);
    } catch (e) {}
  }

  function callNumber(G) {
    if (G.over) return;
    if (!G.bag.length) {
      endGame(G, 'All 90 numbers have been called.');
      return;
    }
    const n = G.bag.pop();
    G.called.push(n);
    G.nextCall = Date.now() + ((G.rules && G.rules.pace) || 6) * 1000;
    const phrase = CALLS[n] || '';
    say(phrase ? `${phrase}: ${n}` : `Number ${n}`);
    online.event({ big: String(n), text: phrase || `Number ${n}`, color: '#f5b800', ids: [] });
    speak(phrase ? `${phrase}, ${n}` : `Number ${n}`);
    sfx.card();
    G.players.forEach((p, pi) => {
      if (p.cpu && G.tickets[pi].includes(n)) G.marked[pi].push(n);
    });
    planCpuClaims(G);
    render();
    save();
  }

  function markNumber(G, pi, n) {
    if (!G.tickets[pi].includes(n)) return;
    const list = G.marked[pi];
    if (list.includes(n)) {
      G.marked[pi] = list.filter(x => x !== n);
    } else if (G.called.includes(n)) {
      list.push(n);
      sfx.card();
    } else {
      return;
    }
    render();
    save();
  }

  function claim(G, pi, key) {
    const prize = PRIZES.find(p => p.key === key);
    if (!prize || G.over) return;
    const name = G.players[pi].name;
    if (G.won[key] !== undefined) {
      toast(`${prize.label} has already gone to ${G.players[G.won[key]].name}`);
      return;
    }
    if (!hasPrize(G.tickets[pi], G.marked[pi], key)) {
      online.event({ big: 'BOGEY!', text: `${name}'s ${prize.label} claim doesn't add up`, color: '#e03a3e', ids: [G.players[pi].id] });
      say(`Bogey! ${name} claimed ${prize.label} too early.`);
      sfx.bad();
      render();
      save();
      return;
    }
    G.won[key] = pi;
    G.points[pi] += prize.worth;
    online.event({ big: prize.label.toUpperCase() + '!', text: `${name} wins ${prize.label}`, color: colorOf(pi), ids: [G.players[pi].id], win: key === 'full' });
    say(`${name} wins ${prize.label}!`);
    sfx.good();
    if (key === 'full') {
      endGame(G, `${name} got Full House.`);
      return;
    }
    render();
    save();
  }

  function endGame(G, text) {
    claimTimers.forEach(clearTimeout);
    say(text);
    const order = G.players.map((p, i) => i).sort((a, b) => G.points[b] - G.points[a] || G.marked[b].length - G.marked[a].length);
    const leader = order[0];
    const won = pi => PRIZES.filter(p => G.won[p.key] === pi).map(p => p.label).join(', ') || 'No prizes';
    finish(order, G.points[leader] ? winsText(G.players[leader].name) : 'Game over', won);
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    return G.over ? -1 : 0;
  }

  function cpuDelay(G) {
    return Math.max(150, (G.nextCall || 0) - Date.now());
  }

  function cpuPlay(G) {
    callNumber(G);
  }

  function planCpuClaims(G) {
    G.players.forEach((p, pi) => {
      if (!p.cpu) return;
      for (const prize of PRIZES) {
        if (G.won[prize.key] !== undefined || !hasPrize(G.tickets[pi], G.marked[pi], prize.key)) continue;
        claimTimers.push(setTimeout(() => {
          if (game() === G && G.players[pi].cpu) claim(G, pi, prize.key);
        }, 1200 + randomInt(2500)));
      }
    });
  }

  /* ---------- views ---------- */

  function seatInfo(G, pi) {
    const prizes = PRIZES.filter(p => G.won[p.key] === pi).map(p => p.label);
    const left = G.tickets[pi].filter(n => n && !G.marked[pi].includes(n)).length;
    return { sub: prizes.length ? prizes.join(', ') : `${left} to go`, count: 0, on: false };
  }

  function renderCenter(G) {
    const last = G.called[G.called.length - 1];
    const phrase = last ? CALLS[last] || `Number ${last}` : 'Get ready';
    const nums = Array.from({ length: 90 }, (_, k) => {
      const n = k + 1;
      const on = G.called.includes(n);
      return `<span class="${on ? 'on' : ''}${n === last ? ' last' : ''}">${n}</span>`;
    }).join('');
    const prizes = PRIZES.map(p => {
      const who = G.won[p.key];
      return who === undefined ? `<span>${p.label}</span>` : `<span class="won" style="--c:${colorOf(who)}">${p.label}: ${esc(G.players[who].name)}</span>`;
    }).join('');
    const fresh = last && last !== shownBall;
    shownBall = last;
    return `<div class="callrow"><div class="ball${fresh ? ' fresh' : ''}">${last || '?'}</div><p class="phrase"><small>${G.called.length} of 90 called</small>${esc(phrase)}</p></div>
      <div class="prizes">${prizes}</div><div class="nums">${nums}</div>`;
  }

  function phoneView(pi) {
    const G = game();
    const last = G.called[G.called.length - 1];
    const view = {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: `${G.points[pi]} prize points` },
      turn: false,
      status: G.msg,
      prompt: last ? `Last number: ${last}${CALLS[last] ? ` · ${CALLS[last]}` : ''}` : 'Waiting for the first number',
      board: { kind: 'ticket', cells: G.tickets[pi], marked: G.marked[pi], called: G.called, last: last || 0 },
      buttons: G.over ? [] : PRIZES.filter(p => G.won[p.key] === undefined).map(p => ({
        label: `Claim ${p.label}`,
        alt: !hasPrize(G.tickets[pi], G.marked[pi], p.key),
        act: { a: 'claim', prize: p.key }
      }))
    };
    const won = PRIZES.filter(p => G.won[p.key] !== undefined);
    if (won.length) view.list = { title: 'Prizes won', items: won.map(p => ({ label: p.label, sub: G.players[G.won[p.key]].name, color: colorOf(G.won[p.key]), buttons: [] })) };
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'mark') markNumber(G, pi, action.n);
    if (action.a === 'claim') claim(G, pi, action.prize);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
