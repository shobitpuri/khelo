import { createKit } from '../kit/kit.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'donkey-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Donkey',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="2" y="2" width="36" height="36" rx="9" fill="#8d5a3b"/><text x="20" y="29" text-anchor="middle" font-size="24">\uD83E\uDECF</text></svg>',
    lead: 'Follow suit, dodge the pick-ups and get rid of your cards. The last one holding cards is the donkey.',
    min: 3,
    max: 6,
    defaultCpus: 3,
    levels: true,
    cpuDelay: 800,
    rules: `<ul>
      <li>All the cards are dealt. Whoever has the <b>Ace of spades</b> leads it to start.</li>
      <li>Everyone must play a card of the suit that was led, if they have one. Aces are high.</li>
      <li>If everyone follows suit, the cards are thrown away and the highest card leads the next round.</li>
      <li>If you can't follow suit, play any card: a <b>cut</b>. The round stops at once, and whoever played the highest card of the led suit <b>picks up every card</b> in the round, then leads next.</li>
      <li>Get rid of all your cards and you're safe. The last player left holding cards is the <b>Donkey</b>!</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame });
  const { REDUCED, SUITS, SUIT_NAME, SUIT_SYMBOL, cardName, colorOf, esc, face, finish, fullDeck, game, ordinal, randomInt, rankOf, render, save, say, sfx, shuffle, stdFace, suitOf, toast } = kit;


  let resolveTimer = 0;

  /* ---------- rules ---------- */

  const power = id => (rankOf(id) === 1 ? 14 : rankOf(id));

  function sortHand(hand) {
    hand.sort((a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)) || power(a) - power(b));
  }

  function setupGame(G) {
    const deck = shuffle(fullDeck());
    G.hands = G.players.map(() => []);
    deck.forEach((id, k) => G.hands[k % G.players.length].push(id));
    G.hands.forEach(sortHand);
    G.out = [];
    G.trick = [];
    G.pending = null;
    G.lastTrick = null;
    G.turn = G.hands.findIndex(hand => hand.includes('S1'));
    G.order = seatsFrom(G, G.turn);
    say(`${G.players[G.turn].name} has the Ace of spades and leads it.`);
    sfx.deal();
  }

  function restoreGame(G) {
    if (G.pending) resolveTrick(G);
  }

  function seatsFrom(G, leader) {
    const n = G.players.length;
    const seats = [];
    for (let k = 0; k < n; k++) {
      const pi = (leader + k) % n;
      if (G.hands[pi].length) seats.push(pi);
    }
    return seats;
  }

  const ledSuit = G => (G.trick.length ? suitOf(G.trick[0].id) : null);

  function legalCards(G, pi) {
    const hand = G.hands[pi];
    if (!G.trick.length) return G.out.length === 0 && hand.includes('S1') && G.lastTrick === null ? ['S1'] : hand.slice();
    const follow = hand.filter(id => suitOf(id) === ledSuit(G));
    return follow.length ? follow : hand.slice();
  }

  function highestOfSuit(G) {
    const suit = ledSuit(G);
    return G.trick.filter(t => suitOf(t.id) === suit).sort((a, b) => power(b.id) - power(a.id))[0];
  }

  function playCard(G, pi, id) {
    if (G.over || G.pending || G.turn !== pi || !legalCards(G, pi).includes(id)) return false;
    G.hands[pi] = G.hands[pi].filter(card => card !== id);
    const cut = G.trick.length && suitOf(id) !== ledSuit(G);
    G.trick.push({ pi, id, cut });
    sfx.card();
    const name = G.players[pi].name;
    if (!G.hands[pi].length && !cut) markOut(G, pi);
    if (cut) {
      const picker = highestOfSuit(G).pi;
      const count = G.trick.length;
      say(`${name} can't follow suit and cuts! ${G.players[picker].name} picks up ${count} cards.`);
      online.event({ big: 'CUT!', text: `${name} cuts. ${G.players[picker].name} picks up ${count} cards`, color: colorOf(pi), ids: [G.players[pi].id, G.players[picker].id] });
      sfx.bad();
      if (!G.hands[pi].length) markOut(G, pi);
      G.pending = { kind: 'cut', who: picker };
    } else if (G.trick.length === G.order.length) {
      const top = highestOfSuit(G).pi;
      say(`Everyone followed suit. The cards are thrown away and ${G.players[top].name} played highest.`);
      G.pending = { kind: 'clean', who: top };
    } else {
      G.turn = G.order[G.trick.length];
      say(`${name} played ${cardName(id)}. ${G.players[G.turn].name}'s turn.`);
    }
    if (G.pending) {
      kit.busy = true;
      clearTimeout(resolveTimer);
      resolveTimer = setTimeout(() => resolveTrick(G), REDUCED ? 300 : 1600);
    }
    render();
    save();
    return true;
  }

  function markOut(G, pi) {
    if (G.out.includes(pi)) return;
    G.out.push(pi);
    const place = G.out.length;
    online.event({ big: 'SAFE!', text: `${G.players[pi].name} is out of cards (${ordinal(place)})`, color: colorOf(pi), ids: [G.players[pi].id] });
    toast(`${G.players[pi].name} is safe!`);
    sfx.good();
  }

  function resolveTrick(G) {
    if (game() !== G || !G.pending) return;
    kit.busy = false;
    const { kind, who } = G.pending;
    G.lastTrick = { cards: G.trick.map(t => t.id), kind, who };
    if (kind === 'cut') {
      G.hands[who].push(...G.trick.map(t => t.id));
      sortHand(G.hands[who]);
      G.out = G.out.filter(pi => pi !== who);
    }
    G.trick = [];
    G.pending = null;
    const left = G.players.map((p, i) => i).filter(i => G.hands[i].length);
    if (left.length <= 1) {
      const donkey = left.length ? left[0] : who;
      const name = G.players[donkey].name;
      say(`${name} is the Donkey!`);
      online.event({ big: 'DONKEY!', text: `${name} is left holding the cards \uD83E\uDECF`, color: '#8d5a3b', ids: [G.players[donkey].id], win: true });
      const order = [...G.out.filter(i => i !== donkey), donkey];
      G.players.forEach((p, i) => { if (!order.includes(i)) order.splice(order.length - 1, 0, i); });
      finish(order, `${name} is the Donkey!`, i => (i === donkey ? `${G.hands[i].length} cards left` : 'Safe'));
      return;
    }
    const leader = G.hands[who].length ? who : seatsFrom(G, who)[0];
    G.turn = leader;
    G.order = seatsFrom(G, leader);
    G.msg = kind === 'cut' ? `${G.players[who].name} picked up the cards and leads.` : `${G.players[leader].name} leads.`;
    render();
    save();
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    return !G.pending && G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuPlay(G, pi) {
    const legal = legalCards(G, pi);
    if (G.level === 1) return playCard(G, pi, legal[randomInt(legal.length)]);
    const hand = G.hands[pi];
    if (!G.trick.length) {
      const counts = {};
      hand.forEach(id => { counts[suitOf(id)] = (counts[suitOf(id)] || 0) + 1; });
      const lowest = legal.slice().sort((a, b) => power(a) - power(b) || counts[suitOf(b)] - counts[suitOf(a)]);
      return playCard(G, pi, lowest[0]);
    }
    const following = suitOf(legal[0]) === ledSuit(G);
    if (!following) {
      const dump = legal.slice().sort((a, b) => power(b) - power(a));
      return playCard(G, pi, dump[0]);
    }
    const last = G.trick.length === G.order.length - 1;
    const best = power(highestOfSuit(G).id);
    if (last) return playCard(G, pi, legal.slice().sort((a, b) => power(b) - power(a))[0]);
    const under = legal.filter(id => power(id) < best).sort((a, b) => power(b) - power(a));
    if (under.length) return playCard(G, pi, under[0]);
    return playCard(G, pi, legal.slice().sort((a, b) => power(a) - power(b))[0]);
  }

  /* ---------- views ---------- */

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    const safe = G.out.includes(pi);
    return { sub: safe ? `Safe (${ordinal(G.out.indexOf(pi) + 1)})` : `${count} cards`, count, on: !G.over && !G.pending && G.turn === pi, out: safe };
  }

  function renderCenter(G) {
    const cards = G.trick.length ? G.trick : [];
    const top = G.trick.length ? highestOfSuit(G) : null;
    const items = cards.map(t => `<figure class="${t.cut ? 'cut' : top && t === top ? 'top' : ''}" style="--c:${colorOf(t.pi)}">${face(stdFace(t.id), 'big')}<figcaption>${esc(G.players[t.pi].name)}</figcaption></figure>`).join('');
    const suit = ledSuit(G);
    const head = suit ? `<p class="suit">${SUIT_SYMBOL[suit]} ${SUIT_NAME[suit]} led</p>` : `<p class="suit">${esc(G.players[G.turn].name)} leads</p>`;
    return `${head}<div class="trick">${items || '<p class="label">Waiting for the lead</p>'}</div>`;
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && !G.pending && G.turn === pi && !G.players[pi].cpu;
    const legal = myTurn ? legalCards(G, pi) : [];
    const suit = ledSuit(G);
    const view = {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: G.out.includes(pi) ? 'Safe!' : `${G.hands[pi].length} cards` },
      turn: myTurn,
      status: G.msg,
      prompt: myTurn ? (!suit ? 'Your lead: play any card' : legal.length && suitOf(legal[0]) === suit ? `Follow suit: play a ${SUIT_NAME[suit].slice(0, -1)}` : `No ${SUIT_NAME[suit]}! Cut with any card`) : '',
      board: {
        kind: 'cards',
        table: [{ title: suit ? `${SUIT_NAME[suit]} led` : 'Waiting for the lead', cards: G.trick.map(t => stdFace(t.id)) }],
        hand: {
          pick: 'one',
          quick: true,
          cards: G.hands[pi].map(id => ({ ...stdFace(id), name: cardName(id), off: !legal.includes(id), moves: legal.includes(id) ? [{ label: `Play ${cardName(id)}`, act: { a: 'play', id } }] : [] }))
        }
      },
      buttons: []
    };
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (G && action.a === 'play') playCard(G, pi, action.id);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
