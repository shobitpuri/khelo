import { createKit } from '../kit/kit.js';
import { cpuPace } from '../shared/pace.js';
import { chips, payOut } from '../shared/pots.js';
import { potHtml } from '../shared/chipstack.js';
import { bestFive, equity, fullPack, handName } from './rules.js';

const LEVEL_UP = 6;
const REVEAL_MS = 10000;
const RUNOUT_MS = 1500;
const STREETS = { 0: 'Before the flop', 3: 'Flop', 4: 'Turn', 5: 'River' };

export function mount(root, ctx) {
  const online = ctx.online;
  const STORE_KEY = 'poker-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Poker',
    min: 2,
    max: 6,
    defaultCpus: 3,
    levels: true,
    options: [{ key: 'chips', label: 'Chips each', sub: 'Play money, not real', value: 1000, choices: [['500', 500], ['1,000', 1000], ['5,000', 5000], ['10,000', 10000]] }, { key: 'blind', label: 'Small blind', sub: 'The big blind is double', value: 5, choices: [['5', 5], ['10', 10], ['25', 25], ['50', 50]] }, { key: 'hands', label: 'Hands', sub: 'Most chips at the end wins', value: 10, choices: [['5', 5], ['10', 10], ['20', 20], ['To the end', 0]] }],
    rules: `<ul>
      <li>This is <b>Texas Hold'em</b>, with play chips only (no real money). Everyone starts with the same chips. Set how many, and the blinds, under Game options.</li>
      <li>You get two secret cards. Five more are turned over for everyone: three (the flop), then one (the turn), then one (the river). Your hand is the best five of those seven.</li>
      <li>The two players after the dealer put in the small and big <b>blind</b>. They double every ${LEVEL_UP} hands.</li>
      <li>There is a round of betting before the flop and after each step. <b>Check</b> to stay in for nothing, <b>call</b> to match a bet, <b>raise</b> to ask for more, or <b>fold</b>.</li>
      <li>A raise must be at least as big as the last one. Out of chips? You're all in, and can win what you matched from each player.</li>
      <li>Hands, best first: straight flush, four of a kind, full house, flush, straight, three of a kind, two pairs, pair, high card. Equal hands split the pot.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, cpuDelay, phoneView, phoneAct, hideSecrets });
  const { cardName, colorOf, esc, face, finish, game, moment, randomInt, render, save, say, sfx, shuffle, stdFace, winsText } = kit;

  const ruleOf = (G, key, usual) => (G.rules && G.rules[key]) || usual;
  const startChips = G => ruleOf(G, 'chips', 1000);
  const firstBlind = G => ruleOf(G, 'blind', 5);
  const nameOf = (G, pi) => G.players[pi].name;
  const inHand = (G, pi) => !G.out[pi] && !G.folded[pi];
  const live = G => G.players.map((p, pi) => pi).filter(pi => inHand(G, pi));
  const canAct = (G, pi) => inHand(G, pi) && G.chips[pi] > 0;
  const potOf = G => G.paid.reduce((sum, amount) => sum + amount, 0);
  const owed = (G, pi) => G.current - G.bets[pi];
  const mustAct = (G, pi) => canAct(G, pi) && (!G.acted[pi] || owed(G, pi) > 0);

  function after(G, pi, ok) {
    const n = G.players.length;
    for (let k = 1; k <= n; k++) {
      const next = (pi + k) % n;
      if (ok(G, next)) return next;
    }
    return -1;
  }

  function hideSecrets(G, pi) {
    const visible = k => k === pi || G.shown.includes(k);
    return { deck: G.deck.map(() => ''), hands: G.hands.map((hand, k) => (visible(k) ? hand : hand.map(() => ''))) };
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

  const smallBlind = G => firstBlind(G) * 2 ** Math.floor((G.round - 1) / LEVEL_UP);

  function startHand(G) {
    const none = value => G.players.map(() => value);
    G.round += 1;
    G.deck = shuffle(fullPack());
    G.board = [];
    G.folded = none(false);
    G.paid = none(0);
    G.shown = [];
    G.best = [];
    G.won = null;
    G.pile = [];
    G.hands = G.players.map((p, pi) => (G.out[pi] ? [] : G.deck.splice(0, 2)));
    const seated = (H, pi) => !H.out[pi];
    const headsUp = G.out.filter(out => !out).length === 2;
    const small = headsUp ? G.dealer : after(G, G.dealer, seated);
    const big = after(G, small, seated);
    G.phase = 'bet';
    startRound(G);
    put(G, small, smallBlind(G));
    put(G, big, smallBlind(G) * 2);
    G.current = smallBlind(G) * 2;
    G.lastRaise = G.current;
    say(`${nameOf(G, small)} and ${nameOf(G, big)} put in the blinds.`);
    sfx.deal();
    goOn(G, big);
  }

  function startRound(G) {
    G.bets = G.players.map(() => 0);
    G.acted = G.players.map(() => false);
    G.current = 0;
    G.lastRaise = smallBlind(G) * 2;
  }

  function put(G, pi, amount) {
    const given = Math.min(amount, G.chips[pi]);
    if (!given) return;
    G.chips[pi] -= given;
    G.paid[pi] += given;
    G.bets[pi] += given;
    G.betCount += 1;
    G.pile = [...G.pile, { id: `chip${G.betCount}`, amount: given }].slice(-16);
  }

  /* ---------- betting ---------- */

  const mayAct = (G, pi) => G.phase === 'bet' && G.turn === pi;
  const mayRaise = (G, pi) => !G.acted[pi] || owed(G, pi) >= G.lastRaise;
  const allInTotal = (G, pi) => G.bets[pi] + G.chips[pi];

  function fold(G, pi) {
    if (!mayAct(G, pi)) return;
    G.folded[pi] = true;
    say(`${nameOf(G, pi)} folded.`);
    sfx.card();
    goOn(G, pi);
  }

  function call(G, pi) {
    if (!mayAct(G, pi)) return;
    const amount = Math.min(owed(G, pi), G.chips[pi]);
    put(G, pi, amount);
    G.acted[pi] = true;
    if (amount) sfx.chip();
    else sfx.tap();
    say(`${nameOf(G, pi)} ${amount ? `called ${chips(amount)}` : 'checked'}.`);
    if (!G.chips[pi]) goAllIn(G, pi);
    goOn(G, pi);
  }

  function raiseTo(G, pi, total) {
    if (!mayAct(G, pi) || !mayRaise(G, pi) || !Number.isInteger(total)) return;
    const most = allInTotal(G, pi);
    const least = Math.min(most, G.current + G.lastRaise);
    if (total < least || total > most || total <= G.current) return;
    const step = total - G.current;
    const opening = G.current === 0;
    put(G, pi, total - G.bets[pi]);
    if (step >= G.lastRaise) G.lastRaise = step;
    G.current = total;
    G.acted[pi] = true;
    sfx.chip();
    say(`${nameOf(G, pi)} ${opening ? 'bet' : 'raised to'} ${chips(total)}.`);
    if (!G.chips[pi]) goAllIn(G, pi);
    goOn(G, pi);
  }

  function goAllIn(G, pi) {
    moment(pi, 'All in!');
    online.event({ big: 'ALL IN!', text: `${nameOf(G, pi)} has everything in the pot`, color: colorOf(pi), ids: [G.players[pi].id] });
  }

  function goOn(G, pi) {
    const left = live(G);
    if (left.length === 1) {
      winUnseen(G, left[0]);
      return;
    }
    const next = after(G, pi, mustAct);
    const alone = left.filter(seat => canAct(G, seat)).length < 2;
    if (next < 0 || (alone && owed(G, next) <= 0)) {
      endRound(G);
      return;
    }
    G.phase = 'bet';
    G.turn = next;
    render();
    save();
  }

  /* ---------- the board ---------- */

  function endRound(G) {
    if (G.board.length === 5) {
      showDown(G);
      return;
    }
    if (live(G).filter(pi => canAct(G, pi)).length < 2) {
      G.phase = 'runout';
      G.shown = live(G);
      render();
      save();
      return;
    }
    dealStreet(G);
    G.phase = 'bet';
    G.turn = after(G, G.dealer, canAct);
    render();
    save();
  }

  function dealStreet(G) {
    G.deck.shift();
    G.board = [...G.board, ...G.deck.splice(0, G.board.length ? 1 : 3)];
    startRound(G);
    say(`${STREETS[G.board.length]}: ${G.board.slice(G.board.length === 3 ? 0 : -1).map(cardName).join(', ')}.`);
    sfx.card();
  }

  function runOut(G) {
    if (G.phase !== 'runout') return;
    if (G.board.length === 5) {
      showDown(G);
      return;
    }
    dealStreet(G);
    render();
    save();
  }

  /* ---------- the end of a hand ---------- */

  function winUnseen(G, pi) {
    G.won = G.players.map((p, seat) => (seat === pi ? potOf(G) : 0));
    G.chips[pi] += potOf(G);
    say(`Everyone else folded. ${nameOf(G, pi)} takes ${chips(potOf(G))}.`);
    endHand(G, pi);
  }

  function showDown(G) {
    const left = live(G);
    const results = G.hands.map(hand => (hand.length ? bestFive([...hand, ...G.board]) : { cards: [], score: [0] }));
    const n = G.players.length;
    const order = Array.from({ length: n }, (_, k) => (G.dealer + 1 + k) % n);
    G.shown = left;
    G.won = payOut(G.paid, G.players.map((p, pi) => !inHand(G, pi)), results.map(result => result.score), order);
    G.won.forEach((amount, pi) => { G.chips[pi] += amount; });
    const most = left.reduce((top, pi) => (G.won[pi] > G.won[top] ? pi : top));
    const equal = left.filter(pi => G.won[pi] && results[pi].score.join() === results[most].score.join());
    G.best = results[most].cards;
    const names = equal.map(pi => nameOf(G, pi)).join(' and ');
    say(equal.length > 1 ? `${names} split the pot. ${handName(results[most].score)}.` : `${names} wins the hand. ${handName(results[most].score)}.`);
    endHand(G, most);
  }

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
    if (G.phase !== 'bet') return 0;
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuDelay(G) {
    if (G.phase === 'reveal') return REVEAL_MS;
    if (G.phase === 'runout') return RUNOUT_MS;
    return (700 + randomInt(500)) * cpuPace();
  }

  function cpuPlay(G, pi) {
    if (G.phase === 'reveal') nextHand(G);
    else if (G.phase === 'runout') runOut(G);
    else cpuBet(G, pi);
  }

  function cpuBet(G, pi) {
    const rivals = live(G).length - 1;
    const chance = equity(G.hands[pi], G.board, rivals, [0, 30, 90, 160][G.level]);
    const odds = G.level === 1 ? (chance + Math.random() / rivals) / 2 : chance;
    const cost = Math.min(owed(G, pi), G.chips[pi]);
    const price = cost / (potOf(G) + cost || 1);
    const fair = 1 / (rivals + 1);
    const bluff = randomInt(100) < [0, 3, 6, 9][G.level];
    const choices = raisesFor(G, pi);
    if (choices.length && (odds > fair * 1.55 || bluff) && randomInt(100) < 70) {
      const brave = odds > 0.82 && randomInt(100) < 25;
      raiseTo(G, pi, brave ? choices[choices.length - 1].total : choices[Math.min(choices.length - 1, odds > fair * 2 ? 1 : 0)].total);
      return;
    }
    const caution = cost > G.chips[pi] / 3 ? 0.1 : 0.02;
    if (!cost || odds > price + caution) call(G, pi);
    else fold(G, pi);
  }

  /* ---------- views ---------- */

  function raisesFor(G, pi) {
    const most = allInTotal(G, pi);
    if (!mayRaise(G, pi) || most <= G.current) return [];
    const least = G.current + G.lastRaise;
    const word = G.current ? 'Raise to' : 'Bet';
    const step = smallBlind(G);
    const potSize = Math.round((G.current + potOf(G) + owed(G, pi)) / step) * step;
    const choices = [least, potSize].filter((total, i, all) => total >= least && total < most && all.indexOf(total) === i).map(total => ({ total, label: `${word} ${chips(total)}` }));
    return [...choices, { total: most, label: `All in ${chips(G.chips[pi])}` }];
  }

  function stateOf(G, pi) {
    if (G.out[pi] && G.phase !== 'reveal') return 'Out';
    if (G.folded[pi]) return 'Folded';
    if (!G.chips[pi] && G.phase !== 'reveal') return 'All in';
    return G.bets[pi] && G.phase === 'bet' ? `+${chips(G.bets[pi])}` : '';
  }

  function seatInfo(G, pi) {
    const state = stateOf(G, pi);
    const gone = state === 'Folded' || state === 'Out';
    return { sub: gone ? state : `${chips(G.chips[pi])}${state ? ` \u00b7 ${state}` : ''}`, tag: pi === G.dealer && !G.over ? 'D' : '', count: 0, on: !G.over && G.phase === 'bet' && G.turn === pi, out: G.folded[pi] || G.out[pi] };
  }

  function boardHtml(G) {
    const slots = Array.from({ length: 5 }, (_, k) => {
      const id = G.board[k];
      const used = G.phase === 'reveal' && G.best.includes(id);
      return `<span class="slot${used ? ' used' : ''}">${id ? face(stdFace(id)) : ''}</span>`;
    }).join('');
    return `<div class="boardcards">${slots}</div>`;
  }

  function shownHtml(G) {
    const label = pi => (G.board.length >= 3 ? handName(bestFive([...G.hands[pi], ...G.board]).score) : '');
    return `<div class="shown">${G.shown.map(pi => `<figure class="${G.won && G.won[pi] ? 'won' : ''}" style="--c:${colorOf(pi)}"><span class="fanned">${G.hands[pi].map(id => face(stdFace(id))).join('')}</span><figcaption><b>${esc(nameOf(G, pi))}</b> ${label(pi)}</figcaption></figure>`).join('')}</div>`;
  }

  function renderCenter(G) {
    const hands = handsIn(G) ? `Hand ${G.round} of ${handsIn(G)}` : `Hand ${G.round}`;
    const note = `${hands} \u00b7 blinds ${chips(smallBlind(G))} and ${chips(smallBlind(G) * 2)}`;
    if (G.shown.length) return `${boardHtml(G)}${shownHtml(G)}<p class="label">Pot ${chips(potOf(G))}</p>`;
    return `${boardHtml(G)}${potHtml(potOf(G), G.pile)}<p class="label">${note}</p>`;
  }

  function actionsFor(G, pi) {
    const cost = Math.min(owed(G, pi), G.chips[pi]);
    const stay = cost ? { label: cost === G.chips[pi] ? `All in ${chips(cost)}` : `Call ${chips(cost)}`, act: { a: 'call' } } : { label: 'Check', act: { a: 'call' } };
    const raises = cost === G.chips[pi] ? [] : raisesFor(G, pi).map(({ label, total }) => ({ label, act: { a: 'raise', total } }));
    return [{ label: 'Fold', alt: true, act: { a: 'fold' } }, stay, ...raises];
  }

  function ownHand(G, pi) {
    if (G.board.length >= 3) return handName(bestFive([...G.hands[pi], ...G.board]).score);
    return G.hands[pi][0].slice(1) === G.hands[pi][1].slice(1) ? 'A pair' : '';
  }

  function promptFor(G, pi, myTurn) {
    if (G.phase === 'reveal') return '';
    if (G.out[pi]) return 'You are out of chips';
    if (G.folded[pi]) return 'You folded';
    const own = ownHand(G, pi);
    if (!myTurn) return own;
    return own ? `Your turn \u00b7 ${own}` : 'Your turn';
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && !G.players[pi].cpu && G.phase === 'bet' && G.turn === pi;
    const view = {
      me: { name: nameOf(G, pi), color: colorOf(pi), sub: `${chips(G.chips[pi])} chips` },
      turn: myTurn,
      status: G.msg,
      prompt: promptFor(G, pi, myTurn),
      board: {
        kind: 'cards',
        table: [{ title: `Pot ${chips(potOf(G))}`, cards: G.board.map(stdFace) }],
        hand: { pick: 'none', cards: G.hands[pi].map(id => ({ ...stdFace(id), name: cardName(id) })) }
      },
      buttons: myTurn ? actionsFor(G, pi) : []
    };
    if (G.phase === 'reveal' && !G.over) view.buttons = [{ label: G.last ? 'See the result' : 'Next hand', act: { a: 'next' } }];
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'fold') fold(G, pi);
    if (action.a === 'call') call(G, pi);
    if (action.a === 'raise') raiseTo(G, pi, action.total);
    if (action.a === 'next') nextHand(G);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
