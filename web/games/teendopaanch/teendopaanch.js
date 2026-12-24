import { createKit } from '../kit/kit.js';
import { cpuPace } from '../shared/pace.js';
import { bestReturn, chooseCard, chooseTrump, exchanges, fullPack, legalCards, playingOrder, power, quotaOf, returnable, trickWinner } from './rules.js';

const TRICK_STAYS = 1700;
const TALLY_STAYS = 7000;

export function mount(root, ctx) {
  const online = ctx.online;
  const STORE_KEY = 'teendopaanch-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Teen Do Paanch',
    min: 3,
    max: 3,
    defaultCpus: 2,
    levels: true,
    options: [{ key: 'deals', label: 'Deals', sub: 'Everyone deals equally often', value: 6, choices: [['3', 3], ['6', 6], ['9', 9]] }],
    rules: `<ul>
      <li>Three players and 30 cards: 8 to Ace in every suit, plus the 7 of hearts and the 7 of spades. Aces are high.</li>
      <li>The dealer needs <b>2</b> tricks, the player who goes first needs <b>5</b>, and the other needs <b>3</b>. The deal moves on each time.</li>
      <li>Whoever needs 5 picks the <b>trump</b> suit after seeing only five cards, and leads.</li>
      <li>Follow the suit that was led if you can. If you can't, play anything. The highest trump wins the trick, or else the highest card of the suit led.</li>
      <li><b>Debts:</b> win more than you needed and, in the next deal, you take that many cards unseen from whoever fell short. For each one, give back a card of your choice. Keep at least two cards of that suit, and never return the card you just took.</li>
      <li>Every trick is worth a point. Most points after the last deal wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, cpuDelay, phoneView, phoneAct, restoreGame, hideSecrets });
  const { cardName, colorOf, esc, face, finish, game, moment, randomInt, render, save, say, sfx, shuffle, stdFace, suitOf, SUIT_NAME, SUIT_SYMBOL, SUITS, winsText } = kit;

  let trickTimer = 0;

  const nameOf = (G, pi) => G.players[pi].name;
  const suitName = suit => SUIT_NAME[suit][0].toUpperCase() + SUIT_NAME[suit].slice(1);
  const ledSuit = G => (G.trick.length ? suitOf(G.trick[0].id) : null);
  const quota = (G, pi) => quotaOf(pi, G.dealer);
  const cards = count => `${count} ${count === 1 ? 'card' : 'cards'}`;

  function sortHand(hand) {
    hand.sort((a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)) || power(a) - power(b));
  }

  function hideSecrets(G, pi) {
    const blank = list => list.map(() => '');
    return {
      stock: blank(G.stock),
      fan: blank(G.fan),
      taken: G.taken && G.debts[0].to === pi ? G.taken : '',
      hands: G.hands.map((hand, k) => (k === pi ? hand : blank(hand)))
    };
  }

  /* ---------- the deal ---------- */

  function setupGame(G) {
    G.points = [0, 0, 0];
    G.deal = 0;
    G.dealer = randomInt(3);
    G.extra = [0, 0, 0];
    startDeal(G);
  }

  function startDeal(G) {
    G.deal += 1;
    G.won = [0, 0, 0];
    G.trick = [];
    G.played = [];
    G.trump = '';
    G.debts = [];
    G.fan = [];
    G.taken = '';
    G.pending = false;
    G.stock = shuffle(fullPack());
    G.hands = [[], [], []];
    G.phase = 'trump';
    G.turn = playingOrder(G.dealer)[0];
    dealOut(G, 5);
    say(`${nameOf(G, G.turn)} picks trump, with 5 tricks to win.`);
    sfx.deal();
  }

  function dealOut(G, count) {
    for (const pi of playingOrder(G.dealer)) {
      G.hands[pi].push(...G.stock.splice(0, count));
      sortHand(G.hands[pi]);
    }
  }

  function setTrump(G, pi, suit) {
    if (G.phase !== 'trump' || G.turn !== pi || !SUITS.includes(suit)) return;
    G.trump = suit;
    online.event({ big: `${SUIT_NAME[suit].toUpperCase()}!`, mood: 'good', text: `${nameOf(G, pi)} picked trump`, color: colorOf(pi), ids: [] });
    dealOut(G, 3);
    dealOut(G, 2);
    G.debts = exchanges(playingOrder(G.dealer), G.extra);
    settleNext(G);
    render();
    save();
  }

  /* ---------- debts from the last deal ---------- */

  function settleNext(G) {
    G.taken = '';
    const debt = G.debts[0];
    if (!debt) {
      startPlay(G);
      return;
    }
    G.phase = 'take';
    G.turn = debt.to;
    G.fan = shuffle(G.hands[debt.from]);
    say(`${nameOf(G, debt.to)} takes a card from ${nameOf(G, debt.from)}, who fell short.`);
  }

  function takeCard(G, pi, k) {
    if (G.phase !== 'take' || G.turn !== pi || !G.fan[k]) return;
    const { from } = G.debts[0];
    G.taken = G.fan[k];
    G.fan = [];
    G.hands[from] = G.hands[from].filter(id => id !== G.taken);
    G.hands[pi].push(G.taken);
    sortHand(G.hands[pi]);
    G.phase = 'give';
    say(`${nameOf(G, pi)} took a card from ${nameOf(G, from)}. One goes back.`);
    sfx.card();
    render();
    save();
  }

  function giveCard(G, pi, id) {
    if (G.phase !== 'give' || G.turn !== pi || !returnable(G.hands[pi], G.taken).includes(id)) return;
    const { from } = G.debts.shift();
    G.hands[pi] = G.hands[pi].filter(card => card !== id);
    G.hands[from].push(id);
    sortHand(G.hands[from]);
    sfx.card();
    settleNext(G);
    render();
    save();
  }

  /* ---------- tricks ---------- */

  function startPlay(G) {
    G.phase = 'play';
    G.turn = playingOrder(G.dealer)[0];
    say(`${nameOf(G, G.turn)} leads.`);
  }

  function playCard(G, pi, id) {
    if (G.phase !== 'play' || G.pending || G.turn !== pi || !legalCards(G.hands[pi], ledSuit(G)).includes(id)) return;
    G.hands[pi] = G.hands[pi].filter(card => card !== id);
    G.trick.push({ pi, id });
    sfx.card();
    if (G.trick.length === 3) endTrick(G);
    else {
      G.turn = (pi + 1) % 3;
      say(`${nameOf(G, pi)} played ${cardName(id)}. ${nameOf(G, G.turn)}'s turn.`);
    }
    render();
    save();
  }

  function endTrick(G) {
    const best = trickWinner(G.trick, G.trump);
    G.won[best.pi] += 1;
    G.pending = true;
    const trumped = suitOf(best.id) === G.trump && ledSuit(G) !== G.trump;
    say(`${nameOf(G, best.pi)} wins the trick${trumped ? ' with a trump' : ''}.`);
    if (G.won[best.pi] === quota(G, best.pi)) moment(best.pi, 'Made it!', 'good');
    else if (trumped) moment(best.pi, 'Trumped!', 'good');
    waitForTrick(G);
  }

  function waitForTrick(G) {
    clearTimeout(trickTimer);
    trickTimer = setTimeout(() => clearTrick(G), TRICK_STAYS);
  }

  function clearTrick(G) {
    if (game() !== G || !G.pending) return;
    const best = trickWinner(G.trick, G.trump);
    G.played.push(...G.trick.map(card => card.id));
    G.trick = [];
    G.pending = false;
    G.turn = best.pi;
    if (G.hands.some(hand => hand.length)) say(`${nameOf(G, best.pi)} leads.`);
    else {
      endDeal(G);
      if (G.over) return;
    }
    render();
    save();
  }

  function restoreGame(G) {
    if (G.pending) waitForTrick(G);
  }

  /* ---------- the end of a deal ---------- */

  const dealsIn = G => (G.rules && G.rules.deals) || 6;

  function endDeal(G) {
    G.extra = G.won.map((tricks, pi) => tricks - quota(G, pi));
    G.points = G.points.map((points, pi) => points + G.won[pi]);
    if (G.deal >= dealsIn(G)) {
      endGame(G);
      return;
    }
    G.phase = 'tally';
    say(G.extra.every(extra => !extra) ? 'Everyone made exactly what they needed. No debts.' : 'The deal is done. Debts are paid next deal.');
    sfx.good();
  }

  function nextDeal(G) {
    if (G.phase !== 'tally') return;
    G.dealer = (G.dealer + 1) % 3;
    startDeal(G);
    render();
    save();
  }

  function endGame(G) {
    const most = Math.max(...G.points);
    const order = [0, 1, 2].sort((a, b) => G.points[b] - G.points[a]);
    const tie = G.points.filter(points => points === most).length > 1;
    say(tie ? `It's a tie on ${most} points.` : `${nameOf(G, order[0])} took the most tricks: ${most}.`);
    if (!tie) online.event({ big: 'WINNER!', text: `${nameOf(G, order[0])} wins with ${most} points`, color: colorOf(order[0]), ids: [G.players[order[0]].id], win: true });
    finish(order, tie ? 'It\u2019s a tie!' : winsText(nameOf(G, order[0])), pi => `${G.points[pi]} points`);
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    if (G.pending) return -1;
    if (G.phase === 'tally') return 0;
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuDelay(G) {
    return G.phase === 'tally' ? TALLY_STAYS : 850 * cpuPace();
  }

  function cpuPlay(G, pi) {
    const hand = G.hands[pi];
    if (G.phase === 'tally') nextDeal(G);
    else if (G.phase === 'trump') setTrump(G, pi, chooseTrump(hand));
    else if (G.phase === 'take') takeCard(G, pi, randomInt(G.fan.length));
    else if (G.phase === 'give') giveCard(G, pi, bestReturn(hand, G.taken, G.trump));
    else playCard(G, pi, chooseCard({ legal: legalCards(hand, ledSuit(G)), trick: G.trick, trump: G.trump, played: G.played, level: G.level }));
  }

  /* ---------- views ---------- */

  function seatInfo(G, pi) {
    return { sub: `${G.won[pi]} of ${quota(G, pi)} tricks`, count: G.hands[pi].length, on: !G.over && !G.pending && G.phase !== 'tally' && G.turn === pi };
  }

  function trickHtml(G) {
    const best = G.trick.length ? trickWinner(G.trick, G.trump) : null;
    return G.trick.map(card => `<figure class="${card === best ? 'top' : ''}" style="--c:${colorOf(card.pi)}">${face(stdFace(card.id), 'big')}<figcaption>${esc(nameOf(G, card.pi))}</figcaption></figure>`).join('');
  }

  function debtText(extra) {
    if (extra > 0) return `Takes ${cards(extra)}`;
    return extra < 0 ? `Owes ${cards(-extra)}` : 'Made it';
  }

  function tallyHtml(G) {
    const rows = G.players.map((player, pi) => `<tr style="--c:${colorOf(pi)}"><th scope="row">${esc(player.name)}</th><td>${G.won[pi]} of ${quota(G, pi)}</td><td>${debtText(G.extra[pi])}</td><td>${G.points[pi]}</td></tr>`).join('');
    return `<table class="tally"><thead><tr><th scope="col">Player</th><th scope="col">Tricks</th><th scope="col">Next deal</th><th scope="col">Points</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function middleHtml(G) {
    if (G.phase === 'tally') return tallyHtml(G);
    if (G.phase === 'trump') return `<p class="suit">${esc(nameOf(G, G.turn))} picks trump</p>`;
    if (G.phase !== 'play') {
      const { from, to } = G.debts[0];
      return `<p class="suit">${esc(nameOf(G, to))} ${G.phase === 'take' ? 'takes a card from' : 'gives a card to'} ${esc(nameOf(G, from))}</p>`;
    }
    return `<div class="trick">${trickHtml(G)}</div>`;
  }

  function renderCenter(G) {
    const trump = G.trump ? `<p class="trump"><i class="${G.trump}">${SUIT_SYMBOL[G.trump]}</i> ${suitName(G.trump)} are trump</p>` : '';
    return `${trump}${middleHtml(G)}<p class="label">Deal ${G.deal} of ${dealsIn(G)}</p>`;
  }

  function promptFor(G) {
    const suit = ledSuit(G);
    if (G.phase === 'trump') return 'Pick the trump suit';
    if (G.phase === 'take') return `Take a card from ${nameOf(G, G.debts[0].from)}`;
    if (G.phase === 'give') return `You took ${cardName(G.taken)}. Give one back`;
    if (!suit) return 'Your lead: play any card';
    return `${suitName(suit)} led`;
  }

  function handFor(G, pi, myTurn) {
    if (myTurn && G.phase === 'take') {
      return { pick: 'one', quick: true, cards: G.fan.map((id, k) => ({ id: `back${k}`, back: true, name: `Card ${k + 1}`, moves: [{ label: 'Take', act: { a: 'take', k } }] })) };
    }
    const choices = { give: () => returnable(G.hands[pi], G.taken), play: () => legalCards(G.hands[pi], ledSuit(G)) };
    const usable = myTurn && choices[G.phase] ? choices[G.phase]() : [];
    const label = G.phase === 'give' ? 'Give' : 'Play';
    const card = id => ({
      ...stdFace(id),
      name: cardName(id),
      off: G.phase !== 'trump' && !usable.includes(id),
      moves: usable.includes(id) ? [{ label: `${label} ${cardName(id)}`, act: { a: G.phase, id } }] : []
    });
    return { pick: 'one', quick: true, cards: G.hands[pi].map(card) };
  }

  function buttonsFor(G, myTurn) {
    if (G.phase === 'tally') return [{ label: 'Next deal', act: { a: 'next' } }];
    if (G.phase !== 'trump' || !myTurn) return [];
    return SUITS.map(suit => ({ label: `${SUIT_SYMBOL[suit]} ${suitName(suit)}`, act: { a: 'trump', suit } }));
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && !G.pending && G.phase !== 'tally' && G.turn === pi && !G.players[pi].cpu;
    return {
      me: { name: nameOf(G, pi), color: colorOf(pi), sub: `${G.won[pi]} of ${quota(G, pi)} tricks` },
      turn: myTurn,
      status: G.msg,
      prompt: myTurn ? promptFor(G) : '',
      board: {
        kind: 'cards',
        table: [{ title: G.trump ? `${suitName(G.trump)} are trump` : 'No trump yet', cards: G.trick.map(card => stdFace(card.id)) }],
        hand: handFor(G, pi, myTurn)
      },
      buttons: buttonsFor(G, myTurn)
    };
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'trump') setTrump(G, pi, action.suit);
    if (action.a === 'take') takeCard(G, pi, action.k);
    if (action.a === 'give') giveCard(G, pi, action.id);
    if (action.a === 'play') playCard(G, pi, action.id);
    if (action.a === 'next') nextDeal(G);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
