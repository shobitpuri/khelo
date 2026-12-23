import { createKit } from '../kit/kit.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'seep-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Seep',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="2" y="2" width="36" height="36" rx="9" fill="#1f6b45"/><rect x="7" y="10" width="12" height="17" rx="2" fill="#fffdf7"/><rect x="21" y="13" width="12" height="17" rx="2" fill="#fffdf7"/><path d="M10 34c6-5 14-5 20 0" stroke="#f5b800" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
    lead: 'Capture cards from the floor by value, build houses, and sweep the floor clean for 50 points.',
    min: 2,
    max: 4,
    counts: [2, 4],
    defaultCpus: 3,
    levels: true,
    cpuDelay: 1000,
    cpuLabel: 'Computer players (1 for a duel, 3 for two teams)',
    rules: `<ul>
      <li>Two players, or four in two teams (partners sit opposite). Cards count A = 1, numbers as shown, J = 11, Q = 12, K = 13.</li>
      <li><b>Bid:</b> the first player looks at 4 cards and bids 9 to 13 with a card they hold. Their first move must use that value.</li>
      <li>On your turn play one card to <b>capture</b> floor cards that add up to its value (and any house of that value), to <b>build a house</b> worth 9 to 13 (you must keep a card of that value to capture it later), to <b>add to a house</b>, or just <b>throw</b> it on the floor.</li>
      <li>Two houses of the same value join into a fixed house that can't be raised any more.</li>
      <li><b>Seep!</b> Capturing everything on the floor scores 50 (not on the very last play).</li>
      <li>Points: every spade is worth its value, the other three aces 1 each, and the 10 of diamonds 6. That's 100 in all. Cards left at the end go to the last side to capture. Most points wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct });
  const { SUITS, cardName, colorOf, esc, face, finish, fullDeck, game, randomInt, rankOf, render, save, say, sfx, shuffle, stdFace, suitOf, toast, winsText } = kit;


  /* ---------- cards ---------- */

  const valueOf = id => rankOf(id);

  function pointsOf(id) {
    if (suitOf(id) === 'S') return rankOf(id);
    if (rankOf(id) === 1) return 1;
    if (id === 'D10') return 6;
    return 0;
  }

  function sortHand(hand) {
    hand.sort((a, b) => valueOf(a) - valueOf(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)));
  }

  const teamOf = (G, pi) => (G.players.length === 4 ? pi % 2 : pi);
  const teamCount = G => (G.players.length === 4 ? 2 : G.players.length);

  function teamName(G, team) {
    if (G.players.length !== 4) return G.players[team].name;
    return `${G.players[team].name} & ${G.players[team + 2].name}`;
  }

  const itemCards = item => (item.kind === 'card' ? [item.id] : item.cards);

  /* ---------- deal and bid ---------- */

  function setupGame(G) {
    let deck;
    do {
      deck = shuffle(fullDeck());
    } while (!deck.slice(0, 4).some(id => valueOf(id) >= 9));
    G.deck = deck;
    G.hands = G.players.map(() => []);
    G.hands[0] = G.deck.splice(0, 4);
    sortHand(G.hands[0]);
    G.floor = [];
    G.taken = Array.from({ length: teamCount(G) }, () => []);
    G.seeps = Array(teamCount(G)).fill(0);
    G.bid = 0;
    G.phase = 'bid';
    G.turn = 0;
    G.lastCapture = -1;
    G.plays = 0;
    say(`${G.players[0].name} bids first: 9 to 13, using a card in hand.`);
    sfx.deal();
  }

  function placeBid(G, pi, value) {
    if (G.phase !== 'bid' || pi !== 0 || !G.hands[0].some(id => valueOf(id) === value) || value < 9) return;
    G.bid = value;
    G.floor = G.deck.splice(0, 4).map(id => ({ kind: 'card', id }));
    G.phase = 'play';
    say(`${G.players[0].name} bids ${value}. Their first move must use ${value}.`);
    online.event({ big: `BID ${value}`, text: `${G.players[0].name} bids ${value}`, color: colorOf(0), ids: [] });
    sfx.good();
    render();
    save();
  }

  function dealRest(G) {
    const n = G.players.length;
    const each = n === 4 ? 12 : 12;
    G.players.forEach((p, pi) => {
      while (G.hands[pi].length < (pi === 0 && G.plays === 1 ? each - 1 : each) && G.deck.length) G.hands[pi].push(G.deck.pop());
      sortHand(G.hands[pi]);
    });
  }

  /* ---------- moves ---------- */

  function subsets(list) {
    const result = [];
    for (let mask = 1; mask < 1 << list.length; mask++) {
      const picked = [];
      for (let k = 0; k < list.length; k++) if (mask & (1 << k)) picked.push(list[k]);
      result.push(picked);
    }
    return result;
  }

  function bestPartition(loose, value) {
    const n = loose.length;
    const memo = new Map();
    const sums = new Map();
    for (let mask = 1; mask < 1 << n; mask++) {
      let total = 0;
      for (let k = 0; k < n; k++) if (mask & (1 << k)) total += valueOf(loose[k].id);
      sums.set(mask, total);
    }
    function solve(remaining) {
      if (memo.has(remaining)) return memo.get(remaining);
      let best = 0;
      let bestMask = 0;
      for (let sub = remaining; sub; sub = (sub - 1) & remaining) {
        if (sums.get(sub) !== value) continue;
        const rest = solve(remaining & ~sub);
        const covered = rest.count + bitCount(sub);
        if (covered > best) {
          best = covered;
          bestMask = sub | rest.mask;
        }
      }
      const answer = { count: best, mask: bestMask };
      memo.set(remaining, answer);
      return answer;
    }
    const { mask } = solve((1 << n) - 1);
    return loose.filter((item, k) => mask & (1 << k));
  }

  function bitCount(x) {
    let count = 0;
    for (; x; x &= x - 1) count += 1;
    return count;
  }

  function holds(G, pi, value, except) {
    return G.hands[pi].some(id => id !== except && valueOf(id) === value);
  }

  function movesFor(G, pi, card) {
    const v = valueOf(card);
    const moves = [];
    const loose = G.floor.filter(item => item.kind === 'card');
    const houses = G.floor.filter(item => item.kind === 'house');
    const firstBid = G.phase === 'play' && G.plays === 0;
    const name = cardName(card);

    const matchedHouses = houses.filter(h => h.value === v);
    const groups = bestPartition(loose.slice(0, 10), v);
    const take = [...matchedHouses, ...groups];
    if (take.length) {
      const count = take.reduce((s, item) => s + itemCards(item).length, 0);
      moves.push({ type: 'capture', card, take, label: `Capture ${count} with ${name}` });
    }

    const built = new Map();
    for (const group of subsets(loose.slice(0, 10))) {
      const total = v + group.reduce((s, item) => s + valueOf(item.id), 0);
      if (total < 9 || total > 13 || !holds(G, pi, total, card)) continue;
      if (!built.has(total) || built.get(total).length < group.length) built.set(total, group);
    }
    if (v >= 9 && houses.some(h => h.value === v) && holds(G, pi, v, card)) built.set(v, built.get(v) || []);
    for (const [total, group] of built) {
      const existing = houses.find(h => h.value === total);
      if (existing) moves.push({ type: 'build', card, take: group, target: total, label: `Add to the house of ${total}` });
      else moves.push({ type: 'build', card, take: group, target: total, label: `Build a house of ${total}` });
    }

    for (const house of houses) {
      const total = house.value + v;
      if (house.fixed || total > 13 || total <= house.value || !holds(G, pi, total, card)) continue;
      if (houses.some(h => h !== house && h.value === total)) continue;
      moves.push({ type: 'raise', card, take: [house], target: total, label: `Raise the house of ${house.value} to ${total}` });
    }

    const ownsHouse = houses.some(h => h.owner === pi);
    moves.push({ type: 'throw', card, take: [], label: `Throw ${name} on the floor`, blocked: ownsHouse });

    let legal = moves;
    if (firstBid) legal = moves.filter(m => (m.type === 'capture' || m.type === 'throw') ? v === G.bid : m.target === G.bid);
    const open = legal.filter(m => !m.blocked);
    return open.length ? open : legal.map(m => ({ ...m, blocked: false }));
  }

  function allMoves(G, pi) {
    return G.hands[pi].flatMap(card => movesFor(G, pi, card));
  }

  function applyMove(G, pi, move) {
    const hand = G.hands[pi];
    hand.splice(hand.indexOf(move.card), 1);
    G.floor = G.floor.filter(item => !move.take.includes(item));
    const player = G.players[pi];
    const team = teamOf(G, pi);
    const lastPlay = !G.deck.length && G.hands.every(h => !h.length);
    if (move.type === 'capture') {
      const cards = [move.card, ...move.take.flatMap(itemCards)];
      G.taken[team].push(...cards);
      G.lastCapture = team;
      const points = cards.reduce((s, id) => s + pointsOf(id), 0);
      say(`${player.name} captured ${cards.length} cards with ${cardName(move.card)}${points ? ` (${points} points)` : ''}.`);
      sfx.good();
      if (!G.floor.length && !lastPlay) {
        G.seeps[team] += 1;
        online.event({ big: 'SEEP!', text: `${player.name} swept the floor: 50 points`, color: colorOf(pi), ids: [player.id] });
        toast(`Seep! ${player.name} swept the floor`);
        G.msg += ' SEEP! 50 points.';
      }
    } else if (move.type === 'throw') {
      G.floor.push({ kind: 'card', id: move.card });
      say(`${player.name} threw ${cardName(move.card)} on the floor.`);
      sfx.card();
    } else {
      const cards = [move.card, ...move.take.flatMap(itemCards)];
      const existing = G.floor.find(item => item.kind === 'house' && item.value === move.target);
      if (existing && move.type === 'build') {
        existing.cards.push(...cards);
        existing.fixed = true;
        existing.owner = pi;
        say(`${player.name} added to the house of ${move.target}. It's now fixed.`);
      } else {
        G.floor.push({ kind: 'house', value: move.target, cards, owner: pi, fixed: false });
        say(`${player.name} ${move.type === 'raise' ? 'raised a house' : 'built a house'} of ${move.target}.`);
        online.event({ big: `HOUSE OF ${move.target}`, text: `${player.name} ${move.type === 'raise' ? 'raised' : 'built'} a house`, color: colorOf(pi), ids: [] });
      }
      sfx.card();
    }
    G.plays += 1;
    if (G.plays === 1) dealRest(G);
    advance(G, pi);
  }

  function advance(G, pi) {
    const n = G.players.length;
    if (G.hands.every(h => !h.length)) {
      if (G.deck.length) {
        G.players.forEach((p, k) => {
          G.hands[k] = G.deck.splice(0, 12);
          sortHand(G.hands[k]);
        });
        G.msg += ' Fresh cards are dealt.';
      } else {
        endDeal(G);
        return;
      }
    }
    G.turn = (pi + 1) % n;
    render();
    save();
  }

  function teamScore(G, team) {
    return G.taken[team].reduce((s, id) => s + pointsOf(id), 0) + G.seeps[team] * 50;
  }

  function endDeal(G) {
    const leftover = G.floor.flatMap(itemCards);
    if (leftover.length && G.lastCapture >= 0) G.taken[G.lastCapture].push(...leftover);
    G.floor = [];
    const scores = Array.from({ length: teamCount(G) }, (_, team) => teamScore(G, team));
    const best = scores.indexOf(Math.max(...scores));
    const tie = scores.filter(s => s === scores[best]).length > 1;
    say(tie ? `It's a tie on ${scores[best]} points.` : `${teamName(G, best)} win with ${scores[best]} points to ${Math.min(...scores)}.`);
    const winner = G.players.findIndex((p, pi) => teamOf(G, pi) === best);
    if (!tie) online.event({ big: 'WINNER!', text: `${teamName(G, best)}: ${scores[best]} points`, color: colorOf(winner), ids: G.players.filter((p, pi) => teamOf(G, pi) === best).map(p => p.id), win: true });
    const order = G.players.map((p, i) => i).sort((a, b) => scores[teamOf(G, b)] - scores[teamOf(G, a)]);
    const title = tie ? 'It\u2019s a tie!' : G.players.length === 4 ? `${teamName(G, best)} win!` : winsText(G.players[best].name);
    finish(order, title, pi => `${scores[teamOf(G, pi)]} points${G.seeps[teamOf(G, pi)] ? `, ${G.seeps[teamOf(G, pi)]} seep` : ''}`);
  }

  function playMove(G, pi, card, index) {
    if (G.phase !== 'play' || G.turn !== pi || !G.hands[pi].includes(card)) return;
    const move = movesFor(G, pi, card)[index];
    if (move) applyMove(G, pi, move);
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function moveScore(G, pi, move) {
    const cards = [move.card, ...move.take.flatMap(itemCards)];
    const points = cards.reduce((s, id) => s + pointsOf(id), 0);
    if (move.type === 'capture') {
      const sweep = G.floor.length === move.take.length ? 50 : 0;
      return 20 + points * 2 + cards.length + sweep;
    }
    if (move.type === 'build' || move.type === 'raise') return 12 + points + cards.length;
    return -pointsOf(move.card) * 2 - valueOf(move.card) / 4 - (G.floor.length === 0 ? 0 : 1);
  }

  function cpuPlay(G, pi) {
    if (G.phase === 'bid') {
      const options = G.hands[0].map(valueOf).filter(v => v >= 9);
      placeBid(G, 0, G.level === 1 ? options[randomInt(options.length)] : Math.max(...options));
      return;
    }
    const moves = allMoves(G, pi);
    const pickMove = G.level === 1 ? moves[randomInt(moves.length)] : moves.sort((a, b) => moveScore(G, pi, b) - moveScore(G, pi, a))[0];
    applyMove(G, pi, pickMove);
  }

  /* ---------- views ---------- */

  function houseFace(item) {
    return { id: 'house' + item.value, t: String(item.value), s: '\u2302', c: '#fff', bg: '#8d5a3b', colr: false, name: `House of ${item.value}` };
  }

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    const team = G.players.length === 4 ? `Team ${teamOf(G, pi) + 1} · ` : '';
    return { sub: `${team}${count} cards`, count, on: !G.over && G.turn === pi };
  }

  function renderCenter(G) {
    if (G.phase === 'bid') return `<p class="bid">${esc(G.players[0].name)} is choosing a bid</p><div class="row">${[0, 1, 2, 3].map(() => face(null, 'big')).join('')}</div>`;
    const floor = G.floor.map(item => {
      if (item.kind === 'card') return face(stdFace(item.id), 'big');
      const owner = G.players[item.owner].name;
      return `<span class="house" style="--c:${colorOf(item.owner)}"><span class="stack">${item.cards.slice(0, 4).map(id => face(stdFace(id))).join('')}</span><small>House of ${item.value}${item.fixed ? ' (fixed)' : ''} · ${esc(owner)}</small></span>`;
    }).join('');
    const scores = Array.from({ length: teamCount(G) }, (_, team) => `<span>${esc(teamName(G, team))}: ${teamScore(G, team)}</span>`).join('');
    const bid = G.plays === 0 ? `<p class="bid">Bid: ${G.bid}</p>` : '';
    return `${bid}<div class="floor">${floor || '<p class="label">The floor is empty</p>'}</div><div class="score">${scores}</div><p class="label">${G.deck.length ? `${G.deck.length} cards still to deal` : 'Last cards'}</p>`;
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && G.turn === pi && !G.players[pi].cpu;
    const view = {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: `${G.players.length === 4 ? `Team ${teamOf(G, pi) + 1} · ` : ''}${teamScore(G, teamOf(G, pi))} points` },
      turn: myTurn,
      status: G.msg,
      prompt: '',
      board: {
        kind: 'cards',
        table: [{ title: G.phase === 'bid' ? 'Floor (after the bid)' : 'Floor', cards: G.floor.map(item => (item.kind === 'card' ? stdFace(item.id) : houseFace(item))) }],
        hand: { pick: 'one', cards: G.hands[pi].map(id => ({ ...stdFace(id), name: cardName(id), moves: [] })) }
      },
      buttons: []
    };
    if (myTurn && G.phase === 'bid') {
      view.prompt = 'Bid a value you hold, 9 to 13';
      view.board.hand.pick = 'none';
      view.buttons = [...new Set(G.hands[0].map(valueOf).filter(v => v >= 9))].sort((a, b) => a - b).map(v => ({ label: `Bid ${v}`, act: { a: 'bid', value: v } }));
    } else if (myTurn) {
      view.prompt = G.plays === 0 ? `Your first move must use ${G.bid}. Tap a card` : 'Tap a card to see what it can do';
      view.board.hand.cards.forEach(card => {
        const moves = movesFor(G, pi, card.id);
        card.moves = moves.map((m, index) => ({ label: m.label, alt: m.type === 'throw', act: { a: 'move', card: card.id, index } }));
        card.off = !moves.length;
      });
    }
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'bid') placeBid(G, pi, action.value);
    if (action.a === 'move') playMove(G, pi, action.card, action.index);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
