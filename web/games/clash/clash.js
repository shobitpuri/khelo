import { cpuPace } from '../shared/pace.js';
import { createKit } from '../kit/kit.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'clash-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Colour Clash',
    min: 2,
    max: 8,
    defaultCpus: 3,
    levels: true,
    options: [{ key: 'catch', label: 'Forgot "Last card!"', sub: 'Cards to draw when caught', choices: [['Off', 0], ['2 cards', 2], ['4 cards', 4]], value: 2 }],
    rules: `<ul>
      <li>Everyone gets 7 cards. Play one card that matches the top card's <b>colour</b>, or its <b>number or symbol</b>.</li>
      <li><b>Skip Ø</b>: the next player misses a turn. <b>Reverse ⇄</b>: play changes direction (with two players it works like Skip).</li>
      <li><b>+2</b>: the next player draws two cards and misses their turn.</li>
      <li><b>Wild ★</b>: play it on anything and choose the colour. <b>Wild +4</b>: choose the colour, and the next player draws four and misses their turn.</li>
      <li>Can't or don't want to play? Draw a card. If it fits, you can play it straight away.</li>
      <li>When you're about to have one card left, tap <b>Last card!</b> (that's the famous call). Forget, and anyone who taps <b>Catch</b> before the next player moves makes you draw 2 (or 4, or nothing: it's a house rule you pick before the game).</li>
      <li>First to empty their hand wins.</li>
    </ul>`
  };
  const COLOURS = { R: '#e03a3e', Y: '#f5b800', G: '#1e9e57', B: '#2563e0', K: '#1b1b1b' };
  const COLOUR_NAMES = { R: 'Red', Y: 'Yellow', G: 'Green', B: 'Blue' };
  const SYMBOLS = { S: '\u00D8', R: '\u21C4', D: '+2', W: '\u2605', F: '+4' };
  const VALUE_NAMES = { S: 'Skip', R: 'Reverse', D: 'Draw Two', W: 'Wild', F: 'Wild +4' };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay, hideSecrets });
  const { colorOf, deckHtml, finish, game, moment, pileHtml, randomInt, render, save, say, sfx, shuffle, toast, winsText } = kit;


  /* ---------- cards ---------- */

  const colourOf = id => id[0];
  const valueOf = id => id[1];
  const isWild = id => colourOf(id) === 'K';

  function clashDeck() {
    const deck = [];
    let n = 0;
    const add = (c, v) => deck.push(c + v + '.' + (n++));
    for (const c of ['R', 'Y', 'G', 'B']) {
      add(c, '0');
      for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D']) {
        add(c, v);
        add(c, v);
      }
    }
    for (let k = 0; k < 4; k++) {
      add('K', 'W');
      add('K', 'F');
    }
    return shuffle(deck);
  }

  function clashFace(id) {
    const v = valueOf(id);
    const symbol = SYMBOLS[v] || v;
    return { id, t: symbol, s: symbol, c: '#fff', bg: COLOURS[colourOf(id)], colr: true, wild: v === 'W' || v === 'F', name: clashName(id) };
  }

  function clashName(id) {
    const v = valueOf(id);
    if (isWild(id)) return VALUE_NAMES[v];
    return `${COLOUR_NAMES[colourOf(id)]} ${VALUE_NAMES[v] || v}`;
  }

  function hideSecrets(G, pi) {
    const blank = cards => cards.map(() => '');
    return { deck: blank(G.deck), hands: G.hands.map((hand, k) => (k === pi || G.over ? hand : blank(hand))) };
  }

  function points(id) {
    const v = valueOf(id);
    if (isWild(id)) return 50;
    return /[0-9]/.test(v) ? +v : 20;
  }

  function sortHand(hand) {
    const order = 'RYGBK';
    const values = '0123456789SRDWF';
    hand.sort((a, b) => order.indexOf(colourOf(a)) - order.indexOf(colourOf(b)) || values.indexOf(valueOf(a)) - values.indexOf(valueOf(b)));
  }

  /* ---------- rules ---------- */

  function setupGame(G) {
    G.deck = clashDeck();
    G.hands = G.players.map(() => G.deck.splice(0, 7));
    G.hands.forEach(sortHand);
    let top = G.deck.findIndex(id => /[0-9]/.test(valueOf(id)));
    G.discard = G.deck.splice(top, 1);
    G.color = colourOf(G.discard[0]);
    G.dir = 1;
    G.turn = 0;
    G.drawn = null;
    G.called = {};
    G.exposed = null;
    say(`${G.players[0].name} goes first.`);
    sfx.deal();
  }

  const topCard = G => G.discard[G.discard.length - 1];

  function canPlay(G, id) {
    if (isWild(id)) return true;
    const top = topCard(G);
    return colourOf(id) === G.color || valueOf(id) === valueOf(top);
  }

  function nextSeat(G, from, steps) {
    const n = G.players.length;
    return (((from + G.dir * (steps || 1)) % n) + n) % n;
  }

  function drawCards(G, pi, count) {
    const got = [];
    for (let k = 0; k < count; k++) {
      if (!G.deck.length) {
        const top = G.discard.pop();
        G.deck = shuffle(G.discard);
        G.discard = [top];
      }
      if (!G.deck.length) break;
      got.push(G.deck.pop());
    }
    G.hands[pi].push(...got);
    sortHand(G.hands[pi]);
    if (G.hands[pi].length > 2) delete G.called[pi];
    return got;
  }

  function playCard(G, pi, id, chosen) {
    const hand = G.hands[pi];
    const at = hand.indexOf(id);
    if (at < 0 || G.turn !== pi || !canPlay(G, id)) return false;
    if (G.drawn && G.drawn !== id) return false;
    if (isWild(id) && !COLOUR_NAMES[chosen]) return false;
    hand.splice(at, 1);
    G.discard.push(id);
    if (G.exposed !== null && G.exposed !== pi) G.exposed = null;
    G.color = isWild(id) ? chosen : colourOf(id);
    G.drawn = null;
    sfx.card();
    const me = G.players[pi];
    const v = valueOf(id);
    const n = G.players.length;
    let skip = 1;
    let text = `${me.name} played ${clashName(id)}${isWild(id) ? ` and chose ${COLOUR_NAMES[chosen]}` : ''}.`;
    if (v === 'R') {
      G.dir = -G.dir;
      if (n === 2) skip = 2;
      text += ' Direction reversed!';
    }
    if (v === 'S') {
      skip = 2;
      text += ` ${G.players[nextSeat(G, pi)].name} is skipped.`;
      moment(nextSeat(G, pi), 'Skip', 'bad');
    }
    if (v === 'D' || v === 'F') {
      const victim = nextSeat(G, pi);
      const count = v === 'D' ? 2 : 4;
      drawCards(G, victim, count);
      skip = 2;
      text += ` ${G.players[victim].name} draws ${count}!`;
      online.event({ big: `+${count}!`, mood: 'bad', text: `${G.players[victim].name} draws ${count}`, color: COLOURS[G.color], ids: [G.players[victim].id] });
      moment(victim, `+${count}`);
    }
    if (!hand.length) {
      say(`${me.name} played their last card and wins!`);
      online.event({ big: 'WINNER!', text: `${me.name} wins Colour Clash`, color: colorOf(pi), ids: [me.id], win: true });
      const order = G.players.map((p, i) => i).sort((a, b) => G.hands[a].reduce((s, c) => s + points(c), 0) - G.hands[b].reduce((s, c) => s + points(c), 0));
      finish(order, winsText(me.name), i => (G.hands[i].length ? `${G.hands[i].length} cards left` : 'Out of cards'));
      return true;
    }
    if (hand.length === 1 && penalty(G)) {
      if (G.called[pi]) announceLastCard(G, pi);
      else exposeLastCard(G, pi);
    }
    G.turn = nextSeat(G, pi, skip);
    say(`${text} ${G.players[G.turn].name}'s turn.`);
    render();
    save();
    return true;
  }

  function drawTurn(G, pi) {
    if (G.turn !== pi || G.drawn) return;
    if (G.exposed !== null && G.exposed !== pi) G.exposed = null;
    const [id] = drawCards(G, pi, 1);
    sfx.card();
    if (id && canPlay(G, id)) {
      G.drawn = id;
      say(`${G.players[pi].name} drew a card that fits.`);
    } else {
      G.turn = nextSeat(G, pi);
      say(`${G.players[pi].name} drew a card. ${G.players[G.turn].name}'s turn.`);
    }
    render();
    save();
  }

  function keepDrawn(G, pi) {
    if (G.turn !== pi || !G.drawn) return;
    G.drawn = null;
    G.turn = nextSeat(G, pi);
    say(`${G.players[pi].name} kept the card. ${G.players[G.turn].name}'s turn.`);
    render();
    save();
  }

  function restoreGame(G) {
    G.called = G.called || {};
    G.exposed = G.exposed === undefined ? null : G.exposed;
  }

  /* ---------- last card call ---------- */

  let catchTimers = [];
  const CATCH_WINDOW = 3200;

  function penalty(G) {
    return G.rules && G.rules.catch !== undefined ? G.rules.catch : 2;
  }

  function cpuDelay(G) {
    const think = 900 * cpuPace();
    return G.exposed !== null ? Math.max(CATCH_WINDOW, think) : think;
  }

  function announceLastCard(G, pi) {
    const me = G.players[pi];
    online.event({ big: 'LAST CARD!', mood: 'good', text: `${me.name} called it: one card left`, color: colorOf(pi), ids: [me.id] });
    moment(pi, 'Last card!');
  }

  function callLastCard(G, pi) {
    const hand = G.hands[pi];
    const early = G.turn === pi && hand.length === 2;
    const late = G.exposed === pi && hand.length === 1;
    if (!early && !late) return;
    G.called[pi] = true;
    if (late) {
      G.exposed = null;
      catchTimers.forEach(clearTimeout);
      announceLastCard(G, pi);
    } else {
      toast(`${G.players[pi].name} is ready to call last card`);
    }
    render();
    save();
  }

  function exposeLastCard(G, pi) {
    G.exposed = pi;
    catchTimers.forEach(clearTimeout);
    catchTimers = [];
    G.players.forEach((p, k) => {
      if (!p.cpu || k === pi || randomInt(100) >= [0, 40, 65, 85][G.level]) return;
      catchTimers.push(setTimeout(() => {
        if (game() === G && G.exposed === pi) catchLastCard(G, k);
      }, 700 + randomInt(1800)));
    });
    if (G.players[pi].cpu && randomInt(100) < [0, 70, 90, 100][G.level]) {
      catchTimers.push(setTimeout(() => {
        if (game() === G && G.exposed === pi) callLastCard(G, pi);
      }, 400 + randomInt(800)));
    }
  }

  function catchLastCard(G, catcher) {
    const pi = G.exposed;
    if (pi === null || catcher === pi || G.over) return;
    G.exposed = null;
    catchTimers.forEach(clearTimeout);
    const count = penalty(G);
    drawCards(G, pi, count);
    delete G.called[pi];
    const caught = G.players[pi].name;
    online.event({ big: 'CAUGHT!', mood: 'bad', text: `${G.players[catcher].name} caught ${caught}: draw ${count}`, color: colorOf(catcher), ids: [G.players[pi].id, G.players[catcher].id] });
    say(`${G.players[catcher].name} caught ${caught} not calling last card! ${caught} draws ${count}.`);
    moment(pi, 'Caught!');
    render();
    save();
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function favouriteColour(hand) {
    const counts = { R: 0, Y: 0, G: 0, B: 0 };
    hand.forEach(id => { if (!isWild(id)) counts[colourOf(id)] += 1; });
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  }

  function cpuPlay(G, pi) {
    const hand = G.hands[pi];
    if (hand.length === 2 && !G.called[pi] && randomInt(100) < [0, 70, 90, 100][G.level]) G.called[pi] = true;
    const playable = (G.drawn ? [G.drawn] : hand).filter(id => canPlay(G, id));
    if (!playable.length) return drawTurn(G, pi);
    let choice;
    if (G.level === 1) {
      choice = playable[randomInt(playable.length)];
    } else {
      const nextCards = G.hands[nextSeat(G, pi)].length;
      const score = id => {
        const v = valueOf(id);
        let s = 0;
        if (isWild(id)) s -= G.level === 3 && hand.length > 2 ? 30 : 10;
        if ('SRDF'.includes(v)) s += nextCards <= 2 ? 40 : 5;
        if (!isWild(id) && colourOf(id) === favouriteColour(hand)) s += 8;
        return s + points(id) / 10;
      };
      choice = playable.sort((a, b) => score(b) - score(a))[0];
    }
    playCard(G, pi, choice, isWild(choice) ? favouriteColour(hand.filter(id => id !== choice)) : null);
  }

  /* ---------- views ---------- */

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    return { sub: count === 1 ? 'Last card!' : `${count} cards`, count, on: !G.over && G.turn === pi };
  }

  function renderCenter(G) {
    const turns = `<svg class="dir${G.dir === 1 ? '' : ' back'}" viewBox="0 0 40 40" role="img" aria-label="Play goes ${G.dir === 1 ? 'clockwise' : 'anticlockwise'}"><path d="M8 20a12 12 0 1 1 4 9" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M3 15l5 6 6-5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return `<div class="pile">
      <span class="deck">${deckHtml(G.deck.length, 'big')}<span class="count">${G.deck.length} left</span></span>
      <span class="top">${pileHtml(G.discard.map(clashFace), 'big')}<span class="now" style="--now:${COLOURS[G.color]};--on:${G.color === 'Y' ? '#1c1336' : '#fffdf5'}">${COLOUR_NAMES[G.color]}</span></span>
      ${turns}
    </div>`;
  }

  function phoneView(pi) {
    const G = game();
    const myTurn = !G.over && G.turn === pi && !G.players[pi].cpu;
    const hand = G.hands[pi];
    const cards = hand.map(id => {
      const ok = myTurn && canPlay(G, id) && (!G.drawn || G.drawn === id);
      const moves = !ok ? [] : isWild(id)
        ? Object.keys(COLOUR_NAMES).map(c => ({ label: `Play, choose ${COLOUR_NAMES[c]}`, short: COLOUR_NAMES[c], paint: COLOURS[c], act: { a: 'play', id, color: c } }))
        : [{ label: `Play ${clashName(id)}`, act: { a: 'play', id } }];
      return { ...clashFace(id), off: !ok, moves };
    });
    const view = {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: `${hand.length} cards` },
      turn: myTurn,
      status: G.msg,
      prompt: myTurn ? (G.drawn ? 'You drew a card that fits. Play it or keep it.' : 'Your turn: play a card or draw') : '',
      board: {
        kind: 'cards',
        table: [{ title: `Colour: ${COLOUR_NAMES[G.color]}`, glow: COLOURS[G.color], cards: [clashFace(topCard(G))] }],
        hand: { pick: 'one', quick: true, cards }
      },
      buttons: []
    };
    if (myTurn && penalty(G) && hand.length === 2 && !G.called[pi]) view.buttons.push({ label: 'Last card!', warn: true, act: { a: 'call' } });
    if (G.exposed === pi) {
      view.ask = { title: 'You have one card left!', text: 'Call it before someone catches you.', buttons: [{ label: 'Last card!', warn: true, act: { a: 'call' } }] };
    } else if (G.exposed !== null && !G.over) {
      view.ask = { title: `${G.players[G.exposed].name} didn't call last card!`, text: `Catch them and they draw ${penalty(G)}.`, buttons: [{ label: `Catch ${G.players[G.exposed].name}!`, warn: true, act: { a: 'catch' } }] };
    }
    if (myTurn && G.drawn) view.buttons.push({ label: 'Keep it', alt: true, act: { a: 'keep' } });
    if (myTurn && !G.drawn) view.buttons.push({ label: 'Draw a card', alt: true, act: { a: 'draw' } });
    return view;
  }

  function phoneAct(pi, action) {
    const G = game();
    if (!G || G.over) return;
    if (action.a === 'call') callLastCard(G, pi);
    if (action.a === 'catch') catchLastCard(G, pi);
    if (G.turn !== pi) return;
    if (action.a === 'play') playCard(G, pi, action.id, action.color);
    if (action.a === 'draw') drawTurn(G, pi);
    if (action.a === 'keep') keepDrawn(G, pi);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
