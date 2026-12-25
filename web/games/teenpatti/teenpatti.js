import { createKit } from '../kit/kit.js';
import { cpuPace } from '../shared/pace.js';
import { chips, compareScores, payOut } from '../shared/pots.js';
import { potHtml } from '../shared/chipstack.js';
import { betsFor, handName, scoreHand, stakeAfter, strength } from './rules.js';

const REVEAL_MS = 9000;

export function mount(root, ctx) {
  const online = ctx.online;
  const STORE_KEY = 'teenpatti-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Teen Patti',
    min: 2,
    max: 6,
    defaultCpus: 3,
    levels: true,
    options: [{ key: 'chips', label: 'Chips each', sub: 'Play money, not real', value: 1000, choices: [['500', 500], ['1,000', 1000], ['5,000', 5000], ['10,000', 10000]] }, { key: 'boot', label: 'Boot', sub: 'What everyone puts in first', value: 10, choices: [['10', 10], ['20', 20], ['50', 50], ['100', 100]] }, { key: 'hands', label: 'Hands', sub: 'Most chips at the end wins', value: 10, choices: [['5', 5], ['10', 10], ['20', 20], ['To the end', 0]] }],
    rules: `<ul>
      <li>Everyone starts with the same play chips (no real money) and puts in a <b>boot</b>. Set both under Game options. You get three cards, face down.</li>
      <li><b>Blind or seen:</b> play blind for the current stake, or up to double. Once you look at your cards you pay twice as much: two to four times the stake.</li>
      <li>Bet, or <b>pack</b> to drop out. If everyone else packs, you take the pot without showing.</li>
      <li><b>Side show:</b> when three or more are left and all have seen their cards, bet the least and ask the player before you to compare in secret. The weaker hand packs; on a tie, whoever asked does.</li>
      <li><b>Show:</b> with two players left, pay to turn the cards over. On a tie, whoever paid loses. If you have seen your cards, you can't ask a blind player to show.</li>
      <li>Hands, best first: three of a kind, pure run, run, colour, pair, high card. The best run is A-2-3, then A-K-Q.</li>
      <li>Out of chips? You're all in: you stay to the end and can win what you matched.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, cpuDelay, phoneView, phoneAct, hideSecrets });
  const { cardName, colorOf, esc, face, finish, fullDeck, game, moment, randomInt, render, save, say, sfx, shuffle, stdFace, winsText } = kit;

  const ruleOf = (G, key, usual) => (G.rules && G.rules[key]) || usual;
  const startChips = G => ruleOf(G, 'chips', 1000);
  const bootOf = G => ruleOf(G, 'boot', 10);
  const nameOf = (G, pi) => G.players[pi].name;
  const inHand = (G, pi) => !G.out[pi] && !G.packed[pi];
  const live = G => G.players.map((p, pi) => pi).filter(pi => inHand(G, pi));
  const canBet = (G, pi) => inHand(G, pi) && G.chips[pi] > 0;

  function after(G, pi, ok) {
    const n = G.players.length;
    for (let k = 1; k <= n; k++) {
      const next = (pi + k) % n;
      if (ok(G, next)) return next;
    }
    return -1;
  }

  function hideSecrets(G, pi) {
    const visible = k => G.shown.includes(k) || (k === pi && G.seen[k]);
    return { hands: G.hands.map((hand, k) => (visible(k) ? hand : hand.map(() => ''))), peek: G.peek && G.peek.seats.includes(pi) ? G.peek : null };
  }

  /* ---------- a hand ---------- */

  function setupGame(G) {
    G.chips = G.players.map(() => startChips(G));
    G.out = G.players.map(() => false);
    G.round = 0;
    G.dealer = randomInt(G.players.length);
    G.betCount = 0;
    startHand(G);
  }

  function startHand(G) {
    const none = value => G.players.map(() => value);
    const deck = shuffle(fullDeck());
    G.round += 1;
    G.packed = none(false);
    G.seen = none(false);
    G.paid = none(0);
    G.hands = G.players.map((p, pi) => (G.out[pi] ? [] : deck.splice(0, 3)));
    G.stake = bootOf(G);
    G.pile = [];
    G.shown = [];
    G.won = null;
    G.peek = null;
    G.side = null;
    G.phase = 'bet';
    live(G).forEach(pi => pay(G, pi, bootOf(G)));
    G.lastBet = -1;
    G.turn = after(G, G.dealer, canBet);
    if (G.turn < 0) {
      reveal(G, -1);
      return;
    }
    say(`Everyone puts in ${bootOf(G)}. ${nameOf(G, G.turn)} starts.`);
    sfx.deal();
  }

  function pay(G, pi, amount) {
    const given = Math.min(amount, G.chips[pi]);
    G.chips[pi] -= given;
    G.paid[pi] += given;
    G.betCount += 1;
    G.pile = [...G.pile, { id: `chip${G.betCount}`, amount: given }].slice(-16);
    return given;
  }

  const potOf = G => G.paid.reduce((sum, amount) => sum + amount, 0);

  function look(G, pi) {
    if (G.phase !== 'bet' || G.turn !== pi || G.seen[pi]) return;
    G.seen[pi] = true;
    say(`${nameOf(G, pi)} looked at the cards.`);
    sfx.card();
    render();
    save();
  }

  function bet(G, pi, raise) {
    if (G.phase !== 'bet' || G.turn !== pi) return;
    const { least, most } = betsFor(G.stake, G.seen[pi]);
    const asked = raise ? most : least;
    const given = pay(G, pi, asked);
    sfx.chip();
    if (given === asked) G.stake = stakeAfter(asked, G.seen[pi]);
    G.lastBet = pi;
    say(`${nameOf(G, pi)} ${raise ? 'raised with' : 'bet'} ${chips(given)}${G.seen[pi] ? '' : ' blind'}.`);
    if (!G.chips[pi]) goAllIn(G, pi);
    moveOn(G, pi);
  }

  function goAllIn(G, pi) {
    moment(pi, 'All in!');
    online.event({ big: 'ALL IN!', text: `${nameOf(G, pi)} has everything in the pot`, color: colorOf(pi), ids: [G.players[pi].id] });
  }

  function pack(G, pi) {
    if (G.phase !== 'bet' || G.turn !== pi) return;
    G.packed[pi] = true;
    say(`${nameOf(G, pi)} packed.`);
    sfx.card();
    moveOn(G, pi);
  }

  function moveOn(G, pi) {
    const left = live(G);
    if (left.length === 1) {
      winUnseen(G, left[0]);
      return;
    }
    const next = after(G, pi, canBet);
    if (next < 0 || (next === pi && left.length > 1)) {
      reveal(G, -1);
      return;
    }
    G.phase = 'bet';
    G.turn = next;
    render();
    save();
  }

  /* ---------- side show and show ---------- */

  function sideTarget(G, pi) {
    const left = live(G);
    if (left.length < 3 || !left.every(seat => G.seen[seat])) return -1;
    const n = G.players.length;
    for (let k = 1; k < n; k++) {
      const seat = (pi - k + n) % n;
      if (inHand(G, seat)) return G.chips[seat] > 0 ? seat : -1;
    }
    return -1;
  }

  function askSideShow(G, pi) {
    const target = sideTarget(G, pi);
    const { least } = betsFor(G.stake, true);
    if (G.phase !== 'bet' || G.turn !== pi || target < 0 || G.chips[pi] <= least) return;
    pay(G, pi, least);
    sfx.chip();
    G.lastBet = pi;
    G.phase = 'side';
    G.side = { from: pi, to: target };
    G.turn = target;
    say(`${nameOf(G, pi)} asks ${nameOf(G, target)} for a side show.`);
    render();
    save();
  }

  function answerSideShow(G, pi, yes) {
    if (G.phase !== 'side' || G.side.to !== pi) return;
    const { from, to } = G.side;
    G.side = null;
    G.phase = 'bet';
    if (!yes) {
      say(`${nameOf(G, to)} refused the side show.`);
      moveOn(G, from);
      return;
    }
    const loser = compareScores(scoreHand(G.hands[from]), scoreHand(G.hands[to])) > 0 ? to : from;
    G.peek = { seats: [from, to], hands: { [from]: G.hands[from], [to]: G.hands[to] } };
    G.packed[loser] = true;
    say(`${nameOf(G, loser)} lost the side show and packed.`);
    moment(loser, 'Packed!', 'bad');
    moveOn(G, from);
  }

  function showCost(G, pi) {
    const left = live(G);
    if (left.length !== 2) return 0;
    const other = left.find(seat => seat !== pi);
    if (!G.seen[pi]) return G.stake;
    return G.seen[other] || !G.chips[other] ? G.stake * 2 : 0;
  }

  function callShow(G, pi) {
    const cost = showCost(G, pi);
    if (G.phase !== 'bet' || G.turn !== pi || !cost) return;
    pay(G, pi, cost);
    sfx.chip();
    reveal(G, pi);
  }

  /* ---------- the end of a hand ---------- */

  function winUnseen(G, pi) {
    G.won = G.players.map((p, seat) => (seat === pi ? potOf(G) : 0));
    G.chips[pi] += potOf(G);
    say(`Everyone else packed. ${nameOf(G, pi)} takes ${chips(potOf(G))}.`);
    endHand(G, pi);
  }

  function reveal(G, payer) {
    const left = live(G);
    const scores = G.hands.map((hand, pi) => (hand.length ? [...scoreHand(hand), 0, 0, 0].slice(0, 4).concat(pi === payer ? 0 : 1) : [0]));
    const n = G.players.length;
    const order = Array.from({ length: n }, (_, k) => (G.dealer + 1 + k) % n);
    G.shown = left;
    G.won = payOut(G.paid, G.players.map((p, pi) => !inHand(G, pi)), scores, order);
    G.won.forEach((amount, pi) => { G.chips[pi] += amount; });
    const best = left.reduce((top, pi) => (compareScores(scores[pi], scores[top]) > 0 ? pi : top));
    say(`${nameOf(G, best)} wins with ${wordy(handName(scoreHand(G.hands[best])))}.`);
    endHand(G, best);
  }

  const wordy = text => (/^(Pair|Run|Pure|Colour)/.test(text) ? 'a ' : '') + text[0].toLowerCase() + text.slice(1);

  const handsIn = G => (G.rules && G.rules.hands !== undefined ? G.rules.hands : 10);

  function endHand(G, winner) {
    G.phase = 'reveal';
    sfx.good();
    moment(winner, `+${chips(G.won[winner])}`, 'good');
    G.out = G.chips.map(amount => amount === 0);
    const playing = G.out.filter(out => !out).length;
    const people = G.players.some((p, pi) => !p.cpu && !G.out[pi]) || G.players.every(p => p.cpu);
    G.last = playing < 2 || !people || (handsIn(G) > 0 && G.round >= handsIn(G));
    render();
    save();
  }

  function nextHand(G) {
    if (G.phase !== 'reveal' || G.over) return;
    if (G.last) {
      endGame(G);
      return;
    }
    G.dealer = after(G, G.dealer, (H, pi) => !H.out[pi]);
    startHand(G);
    render();
    save();
  }

  function endGame(G) {
    const order = G.players.map((p, pi) => pi).sort((a, b) => G.chips[b] - G.chips[a]);
    const [first, second] = order;
    const tie = G.chips[first] === G.chips[second];
    say(tie ? 'It\u2019s a tie at the top.' : `${nameOf(G, first)} finished with the most chips.`);
    if (!tie) online.event({ big: 'WINNER!', text: `${nameOf(G, first)} wins with ${chips(G.chips[first])} chips`, color: colorOf(first), ids: [G.players[first].id], win: true });
    finish(order, tie ? 'It\u2019s a tie!' : winsText(nameOf(G, first)), pi => `${chips(G.chips[pi])} chips`);
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    if (G.phase === 'reveal') return 0;
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuDelay(G) {
    return G.phase === 'reveal' ? REVEAL_MS : (700 + randomInt(500)) * cpuPace();
  }

  function cpuPlay(G, pi) {
    if (G.phase === 'reveal') {
      nextHand(G);
      return;
    }
    const rivals = Math.max(1, live(G).length - 1);
    const odds = strength(G.hands[pi], rivals);
    if (G.phase === 'side') {
      answerSideShow(G, pi, odds > 0.3 && randomInt(100) < 75);
      return;
    }
    const turns = G.paid[pi] / bootOf(G);
    if (!G.seen[pi]) {
      if (turns >= 2 + randomInt(3) || G.stake > bootOf(G) * 4) look(G, pi);
      else bet(G, pi, randomInt(100) < 18);
      return;
    }
    playSeen(G, pi, odds, rivals);
  }

  function playSeen(G, pi, odds, rivals) {
    const { least } = betsFor(G.stake, true);
    const guess = G.level === 1 ? (odds + Math.random()) / 2 : odds;
    const risk = least / (least + potOf(G)) + Math.min(0.25, G.paid[pi] / (startChips(G) * 2));
    const bluff = randomInt(100) < [0, 4, 6, 10][G.level];
    if (guess < risk && !bluff) {
      pack(G, pi);
      return;
    }
    if (rivals === 1 && showCost(G, pi) && G.paid[pi] > bootOf(G) * 6 && (guess < 0.8 || randomInt(100) < 35)) {
      callShow(G, pi);
      return;
    }
    if (sideTarget(G, pi) >= 0 && guess > 0.3 && randomInt(100) < 25 && G.chips[pi] > least) {
      askSideShow(G, pi);
      return;
    }
    bet(G, pi, (guess > 0.72 || bluff) && randomInt(100) < 55);
  }

  /* ---------- views ---------- */

  function stateOf(G, pi) {
    if (G.out[pi] && G.phase !== 'reveal') return 'Out';
    if (G.packed[pi]) return 'Packed';
    if (!G.chips[pi] && G.phase !== 'reveal') return 'All in';
    return G.seen[pi] ? 'Seen' : 'Blind';
  }

  function seatInfo(G, pi) {
    const state = stateOf(G, pi);
    const gone = state === 'Packed' || state === 'Out';
    return { sub: gone ? state : `${chips(G.chips[pi])} \u00b7 ${state}`, count: 0, on: !G.over && G.phase !== 'reveal' && G.turn === pi, out: G.packed[pi] || G.out[pi] };
  }

  function shownHtml(G) {
    return `<div class="shown">${G.shown.map(pi => `<figure class="${G.won[pi] ? 'won' : ''}" style="--c:${colorOf(pi)}"><span class="fanned">${G.hands[pi].map(id => face(stdFace(id))).join('')}</span><figcaption><b>${esc(nameOf(G, pi))}</b> ${handName(scoreHand(G.hands[pi]))}</figcaption></figure>`).join('')}</div>`;
  }

  function renderCenter(G) {
    const hands = handsIn(G) ? `Hand ${G.round} of ${handsIn(G)}` : `Hand ${G.round}`;
    const pot = potHtml(potOf(G), G.pile);
    if (G.phase === 'reveal' && G.shown.length) return `${shownHtml(G)}<p class="label">Pot ${chips(potOf(G))} \u00b7 ${hands}</p>`;
    return `${pot}<p class="stakes"><span>Blind <b>${chips(G.stake)}</b></span><span>Seen <b>${chips(G.stake * 2)}</b></span></p><p class="label">${hands}</p>`;
  }

  function actionsFor(G, pi) {
    const { least, most } = betsFor(G.stake, G.seen[pi]);
    const own = G.chips[pi];
    const bets = [{ label: own <= least ? `All in ${chips(own)}` : `Bet ${chips(least)}`, act: { a: 'bet' } }];
    if (own > least) bets.push({ label: own <= most ? `All in ${chips(own)}` : `Raise ${chips(most)}`, act: { a: 'raise' } });
    const cost = showCost(G, pi);
    if (cost) bets.push({ label: `Show ${chips(Math.min(cost, own))}`, act: { a: 'show' } });
    if (sideTarget(G, pi) >= 0 && own > least) bets.push({ label: `Side show ${chips(least)}`, act: { a: 'side' } });
    const peek = G.seen[pi] ? [] : [{ label: 'See cards', alt: true, act: { a: 'look' } }];
    return [{ label: 'Pack', alt: true, act: { a: 'pack' } }, ...peek, ...bets];
  }

  function handFor(G, pi) {
    const open = G.seen[pi] || G.shown.includes(pi);
    return G.hands[pi].map((id, k) => (open ? { ...stdFace(id), name: cardName(id) } : { id: `back${G.round}-${k}`, back: true, name: 'Face down' }));
  }

  function noteFor(G, pi) {
    if (!G.peek || !G.peek.seats.includes(pi)) return '';
    const other = G.peek.seats.find(seat => seat !== pi);
    return `${nameOf(G, other)} had ${wordy(handName(scoreHand(G.peek.hands[other])))}.`;
  }

  function promptFor(G, pi, myTurn) {
    if (G.phase === 'reveal') return '';
    if (G.out[pi]) return 'You are out of chips';
    const own = G.seen[pi] ? handName(scoreHand(G.hands[pi])) : 'Playing blind';
    if (myTurn) return `Your turn \u00b7 ${own}`;
    return noteFor(G, pi) || (G.packed[pi] ? 'You packed' : own);
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && !G.players[pi].cpu && G.turn === pi && G.phase !== 'reveal';
    const view = {
      me: { name: nameOf(G, pi), color: colorOf(pi), sub: `${chips(G.chips[pi])} chips` },
      turn: myTurn,
      status: G.msg,
      prompt: promptFor(G, pi, myTurn),
      board: { kind: 'cards', table: [{ title: `Pot ${chips(potOf(G))}`, cards: [] }], hand: { pick: 'none', cards: handFor(G, pi) } },
      buttons: myTurn && G.phase === 'bet' ? actionsFor(G, pi) : []
    };
    if (myTurn && G.phase === 'side') {
      view.ask = { title: `${nameOf(G, G.side.from)} asks for a side show`, text: 'Compare in secret. The weaker hand packs.', buttons: [{ label: 'Compare', act: { a: 'answer', yes: true } }, { label: 'Refuse', act: { a: 'answer', yes: false } }] };
    }
    if (G.phase === 'reveal' && !G.over) view.buttons = [{ label: G.last ? 'See the result' : 'Next hand', act: { a: 'next' } }];
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'look') look(G, pi);
    if (action.a === 'bet') bet(G, pi, false);
    if (action.a === 'raise') bet(G, pi, true);
    if (action.a === 'pack') pack(G, pi);
    if (action.a === 'show') callShow(G, pi);
    if (action.a === 'side') askSideShow(G, pi);
    if (action.a === 'answer') answerSideShow(G, pi, !!action.yes);
    if (action.a === 'next') nextHand(G);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
