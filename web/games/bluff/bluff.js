import { createKit } from '../kit/kit.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'bluff-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Bluff',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="4" y="8" width="20" height="28" rx="3" fill="#fffdf7" transform="rotate(-10 14 22)"/><rect x="16" y="6" width="20" height="28" rx="3" fill="#b32b30" stroke="#fff" stroke-width="2"/><text x="26" y="26" text-anchor="middle" font-size="16" font-weight="800" fill="#fff" font-family="Baloo 2,sans-serif">?</text></svg>',
    lead: 'Play cards face down and say what they are. Lie if you like, but get caught and you pick up the pile.',
    min: 2,
    max: 6,
    defaultCpus: 3,
    levels: true,
    cpuDelay: 1100,
    options: [{ key: 'window', label: 'Time to call bluff', sub: 'Seconds after each play', choices: [['4 s', 4], ['8 s', 8], ['12 s', 12], ['20 s', 20]], value: 8 }],
    rules: `<ul>
      <li>All the cards are dealt out. The first player puts 1 to 4 cards face down and says what rank they are, for example "three Kings".</li>
      <li>Going round, each player either adds 1 to 4 cards that they <b>say</b> are the same rank, or passes. They can lie.</li>
      <li>After every play there are a few seconds (8 unless you change it) when <b>anyone</b> can call <b>Bluff!</b> The cards are turned over. If any of them isn't the rank that was said, the liar picks up the whole pile. If they were honest, the caller picks it up.</li>
      <li>Whoever wins a bluff call starts a new pile with any rank. If everyone else passes, the pile is cleared away and the last player to play starts again.</li>
      <li>First to get rid of all their cards, without being caught on their last play, wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame });
  const { SUITS, cardName, colorOf, esc, face, finish, fullDeck, game, randomInt, rankOf, render, save, say, sfx, shuffle, stdFace, suitOf, toast, winsText } = kit;


  let windowTimer = 0;
  let callTimers = [];

  /* ---------- rules ---------- */

  function sortHand(hand) {
    hand.sort((a, b) => rankOf(a) - rankOf(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)));
  }

  function setupGame(G) {
    const deck = shuffle(fullDeck());
    G.hands = G.players.map(() => []);
    deck.forEach((id, k) => G.hands[k % G.players.length].push(id));
    G.hands.forEach(sortHand);
    G.pile = [];
    G.claim = 0;
    G.last = null;
    G.passes = 0;
    G.window = null;
    G.reveal = null;
    G.turn = 0;
    say(`${G.players[0].name} starts. Play some cards and say what they are.`);
    sfx.deal();
  }

  function restoreGame(G) {
    if (G.window) G.window = null;
  }

  const rankWord = (r, n) => {
    const words = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' };
    const word = words[r] || String(r);
    return n === 1 ? word : word + 's';
  };
  const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];
  const claimText = (n, r) => `${COUNT_WORDS[n] || n} ${rankWord(r, n)}`;
  const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
  const windowMs = G => ((G.rules && G.rules.window) || 8) * 1000;
  const cardsText = n => `${n} ${n === 1 ? 'card' : 'cards'}`;

  function active(G) {
    return G.players.map((p, i) => i).filter(i => G.hands[i].length || (G.last && G.last.pi === i && G.window));
  }

  function nextWithCards(G, from) {
    const n = G.players.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + k) % n;
      if (G.hands[i].length) return i;
    }
    return from;
  }

  function playCards(G, pi, ids, rank) {
    const hand = G.hands[pi];
    if (G.turn !== pi || G.window || !Array.isArray(ids)) return false;
    const unique = [...new Set(ids)];
    if (unique.length < 1 || unique.length > 4 || unique.some(id => !hand.includes(id))) return false;
    const claim = G.claim || +rank;
    if (!(claim >= 1 && claim <= 13)) return false;
    G.hands[pi] = hand.filter(id => !unique.includes(id));
    G.pile.push(...unique);
    G.claim = claim;
    G.last = { pi, ids: unique, n: unique.length };
    G.passes = 0;
    G.reveal = null;
    sfx.card();
    say(`${G.players[pi].name} says ${claimText(unique.length, claim)}.${G.hands[pi].length ? '' : ' That was their last card!'} Bluff?`);
    openWindow(G);
    return true;
  }

  function passTurn(G, pi) {
    if (G.turn !== pi || G.window || !G.claim) return;
    G.passes += 1;
    const others = active(G).filter(i => i !== G.last.pi).length;
    if (G.passes >= others || !G.hands[nextWithCards(G, pi)].length) {
      const starter = G.hands[G.last.pi].length ? G.last.pi : nextWithCards(G, G.last.pi);
      say(`Everyone passed. The pile of ${G.pile.length} is cleared away. ${G.players[starter].name} starts a new pile.`);
      G.pile = [];
      G.claim = 0;
      G.last = null;
      G.passes = 0;
      G.turn = starter;
      toast('Pile cleared');
    } else {
      G.turn = nextWithCards(G, pi);
      say(`${G.players[pi].name} passes. ${G.players[G.turn].name}, play ${rankWord(G.claim, 2)} or pass.`);
    }
    render();
    save();
  }

  function openWindow(G) {
    G.window = Date.now() + windowMs(G);
    clearTimeout(windowTimer);
    windowTimer = setTimeout(() => closeWindow(G), windowMs(G));
    planCpuCalls(G);
    render();
    save();
  }

  function closeWindow(G) {
    if (game() !== G || !G.window) return;
    G.window = null;
    callTimers.forEach(clearTimeout);
    const pi = G.last.pi;
    if (!G.hands[pi].length) {
      say(`Nobody called bluff. ${G.players[pi].name} is out of cards and wins!`);
      win(G, pi);
      return;
    }
    G.turn = nextWithCards(G, pi);
    say(`${G.players[G.turn].name}, play ${rankWord(G.claim, 2)} or pass.`);
    render();
    save();
  }

  function callBluff(G, caller) {
    if (!G.window || !G.last || caller === G.last.pi) return;
    clearTimeout(windowTimer);
    callTimers.forEach(clearTimeout);
    G.window = null;
    const liar = G.last.ids.some(id => rankOf(id) !== G.claim);
    const player = G.last.pi;
    const loser = liar ? player : caller;
    const winner = liar ? caller : player;
    const count = G.pile.length;
    G.reveal = { ids: G.last.ids, liar };
    G.hands[loser].push(...G.pile);
    sortHand(G.hands[loser]);
    G.pile = [];
    G.claim = 0;
    G.passes = 0;
    const callerName = G.players[caller].name;
    const playerName = G.players[player].name;
    if (liar) {
      sfx.good();
      online.event({ big: 'CAUGHT!', text: `${callerName} caught ${playerName} bluffing. ${playerName} picks up ${cardsText(count)}`, color: colorOf(caller), ids: [G.players[caller].id, G.players[player].id] });
      say(`${callerName} called bluff and was right! ${playerName} picks up ${cardsText(count)}.`);
    } else {
      sfx.bad();
      online.event({ big: 'HONEST!', text: `${playerName} told the truth. ${callerName} picks up ${cardsText(count)}`, color: colorOf(player), ids: [G.players[caller].id, G.players[player].id] });
      say(`${callerName} called bluff, but ${playerName} was honest. ${callerName} picks up ${cardsText(count)}.`);
    }
    G.last = null;
    if (!G.hands[player].length) {
      win(G, player);
      return;
    }
    G.turn = G.hands[winner].length ? winner : nextWithCards(G, winner);
    G.msg += ` ${G.players[G.turn].name} starts a new pile.`;
    render();
    save();
  }

  function win(G, pi) {
    clearTimeout(windowTimer);
    online.event({ big: 'WINNER!', text: `${G.players[pi].name} got rid of every card`, color: colorOf(pi), ids: [G.players[pi].id], win: true });
    const order = G.players.map((p, i) => i).sort((a, b) => G.hands[a].length - G.hands[b].length);
    finish(order, winsText(G.players[pi].name), i => (G.hands[i].length ? `${G.hands[i].length} cards left` : 'Out of cards'));
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    return !G.window && G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuPlay(G, pi) {
    const hand = G.hands[pi];
    const byRank = {};
    hand.forEach(id => { (byRank[rankOf(id)] = byRank[rankOf(id)] || []).push(id); });
    if (!G.claim) {
      const rank = Object.keys(byRank).sort((a, b) => byRank[b].length - byRank[a].length)[0];
      const cards = byRank[rank].slice(0, 4);
      const extra = hand.filter(id => rankOf(id) !== +rank);
      if (G.level > 1 && extra.length && cards.length < 4 && randomInt(3) === 0) cards.push(extra[randomInt(extra.length)]);
      playCards(G, pi, cards, +rank);
      return;
    }
    const honest = byRank[G.claim] || [];
    if (honest.length) {
      playCards(G, pi, honest.slice(0, 4), G.claim);
      return;
    }
    const odds = [0, 45, 60, 70][G.level] + (hand.length <= 3 ? 20 : 0);
    if (randomInt(100) < odds) {
      const fake = hand.slice().sort((a, b) => (byRank[rankOf(a)].length - byRank[rankOf(b)].length))[0];
      playCards(G, pi, [fake], G.claim);
    } else {
      passTurn(G, pi);
    }
  }

  function suspicion(G, pi) {
    const held = G.hands[pi].filter(id => rankOf(id) === G.claim).length;
    if (held + G.last.n > 4) return 100;
    let chance = 6 + G.last.n * 8 + held * 12;
    if (!G.hands[G.last.pi].length) chance += 35;
    else if (G.hands[G.last.pi].length <= 2) chance += 15;
    if (G.pile.length > 8) chance -= 8;
    return chance * [0, 0.7, 1, 1.15][G.level];
  }

  function planCpuCalls(G) {
    callTimers.forEach(clearTimeout);
    callTimers = [];
    G.players.forEach((p, pi) => {
      if (!p.cpu || pi === G.last.pi) return;
      if (randomInt(100) >= suspicion(G, pi)) return;
      const delay = 900 + randomInt(Math.min(windowMs(G), 6000) - 1500);
      callTimers.push(setTimeout(() => {
        if (game() === G && G.window && G.players[pi].cpu) callBluff(G, pi);
      }, delay));
    });
  }

  /* ---------- views ---------- */

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    return { sub: count ? `${count} cards` : 'Out of cards', count, on: !G.over && G.turn === pi && !G.window };
  }

  function renderCenter(G) {
    const parts = [];
    if (G.reveal) {
      parts.push(`<p class="label">Turned over: ${G.reveal.liar ? 'a bluff!' : 'all true'}</p><div class="reveal">${G.reveal.ids.map(id => face(stdFace(id))).join('')}</div>`);
    }
    const heap = Array.from({ length: Math.min(G.pile.length, 6) }, (_, k) => `<span class="crd back" style="transform:rotate(${(k * 37) % 30 - 15}deg)"></span>`).join('');
    parts.push(`<div class="pilebox"><div class="heap">${heap}</div><p class="label">${G.pile.length} cards in the pile</p></div>`);
    if (G.claim && G.last) {
      parts.push(`<p class="claim"><small>${esc(G.players[G.last.pi].name)} says</small>${capital(claimText(G.last.n, G.claim))}</p>`);
    } else if (G.claim) {
      parts.push(`<p class="claim"><small>Pile of</small>${rankWord(G.claim, 2)}</p>`);
    } else {
      parts.push(`<p class="claim"><small>New pile</small>${esc(G.players[G.turn].name)} picks the rank</p>`);
    }
    if (G.window) parts.push(`<div class="timer"><i style="--t:${Math.max(0, G.window - Date.now())}ms"></i></div>`);
    return parts.join('');
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && !G.window && G.turn === pi && !G.players[pi].cpu && G.hands[pi].length > 0;
    const view = {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: `${G.hands[pi].length} cards` },
      turn: myTurn,
      status: G.msg,
      prompt: '',
      board: {
        kind: 'cards',
        table: [G.reveal && !G.pile.length ? { title: G.reveal.liar ? 'Turned over: a bluff!' : 'Turned over: all true', cards: G.reveal.ids.map(stdFace) } : { title: `${cardsText(G.pile.length)} in the pile${G.claim ? ` · ${rankWord(G.claim, 2)}` : ''}`, cards: [] }],
        hand: { pick: myTurn ? 'many' : 'none', max: 4, cards: G.hands[pi].map(id => ({ ...stdFace(id), name: cardName(id) })) },
        multi: []
      },
      buttons: []
    };
    if (myTurn && !G.claim) {
      view.prompt = 'Pick 1 to 4 cards, then say what they are';
      const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
      view.board.multi = ranks.map((rank, k) => ({ label: rank, act: { a: 'play', rank: k + 1 } }));
      view.board.multiCols = 7;
    }
    if (myTurn && G.claim) {
      view.prompt = `Play 1 to 4 ${rankWord(G.claim, 2)} (or pretend to), or pass`;
      view.board.multi = [{ label: `Play as ${rankWord(G.claim, 2)}`, act: { a: 'play', rank: G.claim } }];
      view.buttons = [{ label: 'Pass', alt: true, act: { a: 'pass' } }];
    }
    if (G.window && G.last && G.last.pi !== pi && !G.players[pi].cpu) {
      view.ask = {
        title: `${G.players[G.last.pi].name} says ${claimText(G.last.n, G.claim)}`,
        text: 'Think they are lying?',
        quiet: true,
        buttons: [{ label: 'Bluff!', warn: true, act: { a: 'bluff' } }]
      };
    }
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'play') playCards(G, pi, action.cards, action.rank);
    if (action.a === 'pass') passTurn(G, pi);
    if (action.a === 'bluff') callBluff(G, pi);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
