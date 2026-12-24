import { cpuPace } from '../shared/pace.js';
import { FACE, PIPS } from '../shared/dice.js';
import { REDUCED, asCpu, esc, ordinal, sleep } from '../shared/util.js';
import { createSound } from '../shared/sound.js';
import { confetti as launchConfetti } from '../shared/confetti.js';
import { createToast } from '../shared/toast.js';
import { createOverlays } from '../shared/overlays.js';
import { CLUB_FEE, COLORS, DECKS, FINE, GROUPS, JAIL, META, MULT, SALARY, SQUARES, START_CASH, fmt, gridPos, iconFor, sideOf } from './board.js';
export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'business-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const SPOTS = [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]];
  const SPREAD = { 1: [0], 2: [-0.2, 0.2], 3: [-0.27, 0, 0.27], 4: [-0.3, -0.1, 0.1, 0.3] };
  const EDGE = { bottom: [0, 0.3], top: [0, -0.3], left: [-0.3, 0], right: [0.3, 0] };
  const STEP_MS = REDUCED ? 50 : 115;

  const $ = id => root.getElementById(id);
  function defaultState() {
    return {
      setup: { count: 4, players: COLORS.map(color => ({ name: '', color })) },
      rules: { auctions: true, passStart: false, restSkips: true },
      sound: true,
      game: null
    };
  }

  let S = defaultState();
  let busy = false;
  let cubes = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const tokenEls = {};
  const lastCash = {};
  const flashes = {};

  /* ---------- sound ---------- */

  const sound = createSound(() => S.sound);
  const wakeAudio = sound.wakeAudio;

  const tone = sound.tone;

  const sfx = {
    roll() { for (let i = 0; i < 8; i++) tone(180 + Math.random() * 260, 0.05, 'square', 0.025, i * 0.07); },
    step() { tone(620, 0.05, 'triangle', 0.045); },
    coin() { tone(988, 0.08, 'square', 0.04); tone(1319, 0.22, 'square', 0.04, 0.07); },
    pay() { tone(330, 0.12, 'triangle', 0.06); tone(247, 0.2, 'triangle', 0.06, 0.1); },
    card() { tone(523, 0.1, 'sine', 0.06); tone(784, 0.16, 'sine', 0.06, 0.08); },
    jail() { [660, 520, 660, 520].forEach((f, i) => tone(f, 0.16, 'sawtooth', 0.035, i * 0.17)); },
    build() { [392, 523, 659].forEach((f, i) => tone(f, 0.1, 'triangle', 0.06, i * 0.06)); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.12)); },
    nope() { tone(160, 0.15, 'sine', 0.06); }
  };

  /* ---------- board ---------- */

  function buildBoard() {
    const cells = SQUARES.map((sq, i) => {
      const [r, c] = gridPos(i);
      const side = sideOf(i);
      const group = sq.g ? GROUPS[sq.g].c : 'transparent';
      const band = sq.t === 'city' ? '<span class="band"></span>' : '';
      const price = sq.price ? `<span class="pr">${fmt(sq.price)}</span>` : sq.amount ? `<span class="pr">${fmt(sq.amount)}</span>` : '';
      return `<button type="button" class="sq ${side} ${sq.t}" id="sq${i}" data-i="${i}" style="grid-area:${r}/${c};--g:${group}" aria-label="${esc(sq.name)}">${band}${iconFor(i)}<span class="nm">${esc(sq.name)}</span>${price}<span class="flag"></span></button>`;
    }).join('');
    const faces = [1, 2, 3, 4, 5, 6].map(v => {
      const pips = PIPS[v].map(n => `<i style="grid-area:${Math.ceil(n / 3)}/${(n - 1) % 3 + 1}"></i>`).join('');
      return `<span class="face f${v}">${pips}</span>`;
    }).join('');
    const center = `<div class="center" id="center">
      <div class="turnrow" id="turnrow"></div>
      <div class="dice"><span class="cubewrap"><span class="cube" id="cube0">${faces}</span></span><span class="cubewrap"><span class="cube" id="cube1">${faces}</span></span></div>
      <p class="msg" id="msg" aria-live="polite"></p>
      <div id="detail"></div>
      <div class="acts" id="acts"></div>
    </div>`;
    $('bboard').innerHTML = cells + center + '<div id="tokens"></div>';
  }

  function showDice(values, spin) {
    values.forEach((value, k) => {
      const [fx, fy] = FACE[value];
      const cube = cubes[k];
      if (spin) {
        cube.x = Math.ceil(cube.x / 360) * 360 + 720 + (k ? 360 : 0) + fx;
        cube.y = Math.ceil(cube.y / 360) * 360 + 360 + fy;
      } else {
        cube.x = fx;
        cube.y = fy;
      }
      $('cube' + k).style.transform = `rotateX(${cube.x}deg) rotateY(${cube.y}deg)`;
    });
  }

  /* ---------- game helpers ---------- */

  const game = () => S.game;
  const me = () => S.game.players[S.game.turn];
  const alive = () => S.game.players.filter(p => !p.out);
  const others = () => S.game.players.filter((p, i) => !p.out && i !== S.game.turn);
  const buyable = i => ['city', 'transport', 'utility'].includes(SQUARES[i].t);
  const groupOf = g => SQUARES.map((sq, i) => i).filter(i => SQUARES[i].g === g);
  const ownedBy = pi => SQUARES.map((sq, i) => i).filter(i => S.game.owner[i] === pi);
  const houseCost = i => GROUPS[SQUARES[i].g].house;

  function ownsGroup(pi, g) {
    return groupOf(g).every(i => S.game.owner[i] === pi);
  }

  function countOwned(pi, type) {
    return ownedBy(pi).filter(i => SQUARES[i].t === type).length;
  }

  function rentFor(i, diceTotal) {
    const sq = SQUARES[i];
    const owner = S.game.owner[i];
    if (S.game.mort[i]) return 0;
    if (sq.t === 'city') {
      const base = sq.price / 10;
      const houses = S.game.houses[i];
      if (houses > 0) return base * MULT[houses];
      return ownsGroup(owner, sq.g) ? base * 2 : base;
    }
    if (sq.t === 'transport') return [0, 250, 500][countOwned(owner, 'transport')];
    if (sq.t === 'utility') return diceTotal * [0, 40, 100][countOwned(owner, 'utility')];
    return 0;
  }

  function netWorth(pi) {
    const p = S.game.players[pi];
    if (p.out) return 0;
    return ownedBy(pi).reduce((sum, i) => sum + (S.game.mort[i] ? SQUARES[i].price / 2 : SQUARES[i].price) + (S.game.houses[i] || 0) * (SQUARES[i].g ? houseCost(i) : 0), p.cash);
  }

  function say(text) {
    S.game.msg = text;
  }

  function log(text) {
    S.game.log.unshift(text);
    S.game.log.length = Math.min(S.game.log.length, 30);
  }

  function shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(randomUnit() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function randomUnit() {
    try {
      return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    } catch (e) {
      return Math.random();
    }
  }

  const rollDie = () => 1 + Math.floor(randomUnit() * 6);

  /* ---------- turn flow ---------- */

  function startGame(players) {
    const range = [...Array(12).keys()];
    S.game = {
      players: players.map(p => ({ id: p.id, name: p.name, color: p.color, cpu: !!p.cpu, cash: START_CASH, pos: 0, jail: 0, rest: false, free: [], out: false, passed: false })),
      owner: Array(36).fill(-1),
      houses: Array(36).fill(0),
      mort: Array(36).fill(false),
      auction: null,
      turn: 0,
      phase: 'roll',
      dice: [3, 4],
      doubles: 0,
      again: false,
      pendingMove: 0,
      debt: null,
      card: null,
      msg: '',
      log: [],
      outOrder: [],
      over: false,
      decks: { chance: shuffle(range), treasure: shuffle(range) }
    };
    say(`${players[0].name} goes first. Roll the dice.`);
    log('New game. Everyone starts with ₹15,000.');
    busy = false;
    for (const key in lastCash) delete lastCash[key];
    buildTokens();
    closeAll();
    render();
    save();
  }

  function nextTurn() {
    const G = game();
    G.turns = (G.turns || 0) + 1;
    G.doubles = 0;
    G.again = false;
    G.card = null;
    G.debt = null;
    G.pendingMove = 0;
    do {
      G.turn = (G.turn + 1) % G.players.length;
    } while (G.players[G.turn].out);
    const p = me();
    if (p.rest) {
      p.rest = false;
      G.phase = 'end';
      say(`${p.name}: relaxing at the Rest house, no move this turn.`);
      return;
    }
    if (p.jail) {
      G.phase = 'jail';
      say(`${p.name}'s turn. You're in jail: pay ${fmt(FINE)}, use a card, or try for a double.`);
      return;
    }
    G.phase = 'roll';
    say(`${p.name}'s turn. Roll the dice.`);
  }

  function endOfAction() {
    const G = game();
    if (G.over || G.phase === 'buy' || G.phase === 'debt') return;
    G.phase = 'end';
  }

  async function spinDice() {
    const G = game();
    const values = [rollDie(), rollDie()];
    G.dice = values;
    G.rolled = G.rolled || {};
    G.rolled[me().color] = (G.rolled[me().color] || 0) + 1;
    sfx.roll();
    showDice(values, true);
    render();
    await sleep(REDUCED ? 150 : 850);
    return values;
  }

  async function walk(p, steps, backwards) {
    for (let s = 0; s < steps; s++) {
      p.pos = (p.pos + (backwards ? 35 : 1)) % 36;
      if (!backwards && p.pos === 0) {
        p.cash += SALARY;
        p.passed = true;
        log(`${p.name} passed Start and collected ${fmt(SALARY)}.`);
        toast(`${p.name} collected ${fmt(SALARY)} at Start`);
        sfx.coin();
      } else {
        sfx.step();
      }
      render();
      hop(tokenEls[p.color]);
      await sleep(STEP_MS);
    }
  }

  function hop(el) {
    if (REDUCED || !el) return;
    el.firstChild.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-35%)' }, { transform: 'translateY(0)' }], { duration: STEP_MS, easing: 'ease-out' });
  }

  async function sendToJail(p, reason) {
    const G = game();
    const el = tokenEls[p.color];
    el.classList.add('jump');
    p.pos = JAIL;
    p.jail = 1;
    G.again = false;
    G.doubles = 0;
    G.phase = 'end';
    sfx.jail();
    say(`${reason} ${p.name} goes to jail.`);
    online.event({ big: 'JAIL!', text: `${p.name} goes to jail`, color: '#2b1d12', ids: [p.id] });
    log(`${p.name} went to jail.`);
    render();
    await sleep(REDUCED ? 50 : 650);
    el.classList.remove('jump');
  }

  function charge(amount, to, per) {
    const G = game();
    if (amount <= 0) return;
    G.debt = { amount, to, per: per || 0 };
    if (me().cash >= amount) {
      settle();
    } else {
      G.phase = 'debt';
      say(`${G.msg} You need ${fmt(amount)} but have ${fmt(me().cash)}. Sell houses or cities to raise the money, or give up.`);
    }
  }

  function settle() {
    const G = game();
    const p = me();
    const { amount, to, per } = G.debt;
    p.cash -= amount;
    if (to === 'each') {
      others().forEach(o => { o.cash += per; });
    } else if (to >= 0) {
      G.players[to].cash += amount;
    }
    G.debt = null;
    sfx.pay();
  }

  async function rollTurn() {
    const G = game();
    const canRoll = G.phase === 'roll' || (G.phase === 'end' && G.again);
    if (busy || !G || G.over || !canRoll) return;
    busy = true;
    wakeAudio();
    const p = me();
    G.card = null;
    G.phase = 'moving';
    const [a, b] = await spinDice();
    const isDouble = a === b;
    if (isDouble) {
      G.doubles += 1;
      if (G.doubles >= 3) {
        await sendToJail(p, 'Three doubles in a row!');
        finishStep();
        return;
      }
    }
    G.again = isDouble;
    say(`${p.name} rolled ${a} and ${b}.`);
    await walk(p, a + b);
    await land(a + b);
    endOfAction();
    finishStep();
  }

  async function land(diceTotal) {
    const G = game();
    const p = me();
    const i = p.pos;
    const sq = SQUARES[i];

    if (buyable(i)) {
      const owner = G.owner[i];
      if (owner < 0) {
        if (S.rules.passStart && !p.passed) {
          say(`${sq.name} is for sale, but you must pass Start before you can buy.`);
          return;
        }
        G.phase = 'buy';
        say(`${sq.name} is for sale for ${fmt(sq.price)}.`);
        return;
      }
      if (owner === G.turn) {
        say(`${p.name} landed on their own ${sq.name}.`);
        return;
      }
      if (G.mort[i]) {
        say(`${sq.name} belongs to ${G.players[owner].name} but is mortgaged, so no rent is due.`);
        return;
      }
      const rent = rentFor(i, diceTotal);
      const landlord = G.players[owner];
      say(`${sq.name} belongs to ${landlord.name}. Rent is ${fmt(rent)}.`);
      log(`${p.name} owes ${landlord.name} ${fmt(rent)} rent for ${sq.name}.`);
      charge(rent, owner);
      return;
    }

    if (sq.t === 'tax') {
      say(`${sq.name}. Pay ${fmt(sq.amount)} to the bank.`);
      log(`${p.name} paid ${sq.name.toLowerCase()} of ${fmt(sq.amount)}.`);
      charge(sq.amount, -1);
      return;
    }
    if (sq.t === 'club') {
      const n = others().length;
      say(`Club night! ${p.name} pays ${fmt(CLUB_FEE)} to each player.`);
      log(`${p.name} paid ${fmt(CLUB_FEE * n)} at the Club.`);
      charge(CLUB_FEE * n, 'each', CLUB_FEE);
      return;
    }
    if (sq.t === 'rest') {
      if (S.rules.restSkips) {
        p.rest = true;
        G.again = false;
        say(`${p.name} checks into the Rest house and will miss the next turn.`);
      } else {
        say(`${p.name} takes a breather at the Rest house.`);
      }
      return;
    }
    if (sq.t === 'chance' || sq.t === 'treasure') {
      await drawCard(sq.t, diceTotal);
      return;
    }
    if (sq.t === 'jail') {
      say(`${p.name} is just visiting the jail.`);
      return;
    }
    say(`${p.name} landed on Start.`);
  }

  async function drawCard(deck, diceTotal) {
    const G = game();
    const p = me();
    const index = G.decks[deck].shift();
    const card = DECKS[deck][index];
    if (card.free) {
      p.free.push(deck + ':' + index);
    } else {
      G.decks[deck].push(index);
    }
    G.card = { deck, text: card.text };
    sfx.card();
    say(`${p.name} drew a ${deck === 'chance' ? 'Chance' : 'Treasure'} card.`);
    log(`${p.name}: ${card.text}`);
    render();
    await sleep(REDUCED ? 300 : 1300);

    if (card.move !== undefined) {
      const steps = (card.move - p.pos + 36) % 36;
      await walk(p, steps);
      await land(diceTotal);
    } else if (card.back) {
      await walk(p, card.back, true);
      await land(diceTotal);
    } else if (card.jail) {
      await sendToJail(p, 'Bad luck.');
    } else if (card.pay) {
      charge(card.pay, -1);
    } else if (card.get) {
      p.cash += card.get;
      sfx.coin();
    } else if (card.repairs) {
      const [perHouse, perHotel] = card.repairs;
      const total = ownedBy(G.turn).reduce((sum, i) => {
        const h = G.houses[i];
        return sum + (h === 5 ? perHotel : h * perHouse);
      }, 0);
      if (total > 0) charge(total, -1);
    } else if (card.payEach) {
      const n = others().length;
      charge(card.payEach * n, 'each', card.payEach);
    } else if (card.getEach) {
      others().forEach(o => {
        const amount = Math.min(o.cash, card.getEach);
        o.cash -= amount;
        p.cash += amount;
      });
      sfx.coin();
    }
  }

  function buy() {
    const G = game();
    if (busy || G.phase !== 'buy') return;
    const p = me();
    const sq = SQUARES[p.pos];
    if (p.cash < sq.price) return;
    p.cash -= sq.price;
    G.owner[p.pos] = G.turn;
    sfx.coin();
    say(`${p.name} bought ${sq.name} for ${fmt(sq.price)}.`);
    log(`${p.name} bought ${sq.name} for ${fmt(sq.price)}.`);
    if (sq.g && ownsGroup(G.turn, sq.g)) toast(`${p.name} owns the whole ${GROUPS[sq.g].label} set. Rent doubles!`);
    G.phase = 'idle';
    endOfAction();
    finishStep();
  }

  function skipBuy() {
    const G = game();
    if (busy || G.phase !== 'buy') return;
    const i = me().pos;
    if (S.rules.auctions && alive().length > 1) {
      startAuction(i);
      finishStep();
      return;
    }
    say(`${me().name} didn't buy ${SQUARES[i].name}. It stays unsold.`);
    G.phase = 'idle';
    endOfAction();
    finishStep();
  }

  /* ---------- auctions ---------- */

  const BIDS = [100, 500, 1000];

  function startAuction(i) {
    const G = game();
    const order = [];
    for (let k = 1; k <= G.players.length; k++) {
      const pi = (G.turn + k) % G.players.length;
      if (!G.players[pi].out) order.push(pi);
    }
    G.auction = { sq: i, bid: 0, leader: -1, order, passed: [], at: 0 };
    G.phase = 'auction';
    sfx.card();
    say(`${me().name} passed on ${SQUARES[i].name}, so it goes to auction. ${G.players[order[0]].name} bids first.`);
    log(`${SQUARES[i].name} went to auction.`);
  }

  function bidder() {
    const A = game().auction;
    return A.order[A.at];
  }

  function auctionBid(step) {
    const G = game();
    if (busy || G.phase !== 'auction') return;
    const A = G.auction;
    const pi = bidder();
    const amount = A.bid + step;
    if (G.players[pi].cash < amount) return;
    A.bid = amount;
    A.leader = pi;
    sfx.coin();
    advanceAuction();
  }

  function auctionPass() {
    const G = game();
    if (busy || G.phase !== 'auction') return;
    G.auction.passed.push(bidder());
    advanceAuction();
  }

  function advanceAuction() {
    const G = game();
    const A = G.auction;
    const waiting = A.order.filter(pi => pi !== A.leader && !A.passed.includes(pi));
    if (!waiting.length) {
      closeAuction();
      return;
    }
    do {
      A.at = (A.at + 1) % A.order.length;
    } while (!waiting.includes(A.order[A.at]));
    const lead = A.leader >= 0 ? `${G.players[A.leader].name} leads with ${fmt(A.bid)}.` : 'No bids yet.';
    say(`${lead} ${G.players[bidder()].name}, raise the bid or pass.`);
    finishStep();
  }

  function closeAuction() {
    const G = game();
    const A = G.auction;
    const sq = SQUARES[A.sq];
    if (A.leader >= 0) {
      const winner = G.players[A.leader];
      winner.cash -= A.bid;
      G.owner[A.sq] = A.leader;
      say(`${winner.name} won ${sq.name} at auction for ${fmt(A.bid)}.`);
      log(`${winner.name} won ${sq.name} at auction for ${fmt(A.bid)}.`);
      toast(`${winner.name} won ${sq.name} for ${fmt(A.bid)}`);
      online.event({ big: 'SOLD!', text: `${sq.name} to ${winner.name} for ${fmt(A.bid)}`, color: META[winner.color].c, ids: [winner.id] });
    } else {
      say(`Nobody bid on ${sq.name}. It stays unsold.`);
      log(`Nobody bid on ${sq.name}.`);
    }
    G.auction = null;
    G.phase = 'idle';
    endOfAction();
    finishStep();
  }

  /* ---------- trading ---------- */

  let draft = null;

  function tradeable(i) {
    const sq = SQUARES[i];
    return !sq.g || groupOf(sq.g).every(j => !S.game.houses[j]);
  }

  function openTrade() {
    const G = game();
    if (!canManage(G.turn)) return;
    const partners = G.players.map((p, pi) => pi).filter(pi => pi !== G.turn && !G.players[pi].out);
    if (!partners.length) return;
    draft = { with: partners[0], give: [], get: [], giveCash: 0, getCash: 0, step: 'edit', error: '' };
    renderTrade();
    openOverlay('trade');
  }

  function tradeChips(pi, chosen, side) {
    const G = game();
    const list = ownedBy(pi);
    if (!list.length) return '<p class="empty">No properties.</p>';
    return '<div class="chips">' + list.map(i => {
      const sq = SQUARES[i];
      const ok = tradeable(i);
      const color = sq.g ? GROUPS[sq.g].c : '#2b1d12';
      const note = !ok ? ' (has buildings)' : G.mort[i] ? ' (mortgaged)' : '';
      return `<button type="button" class="tchip" data-side="${side}" data-i="${i}" aria-pressed="${chosen.includes(i)}" ${ok ? '' : 'disabled'} style="--g:${color}">${esc(sq.name)}${note}</button>`;
    }).join('') + '</div>';
  }

  function listOf(props, cash) {
    const items = props.map(i => SQUARES[i].name + (S.game.mort[i] ? ' (mortgaged)' : ''));
    if (cash > 0) items.push(fmt(cash));
    return items.length ? items.join(', ') : 'Nothing';
  }

  const inSentence = text => (text === 'Nothing' ? 'nothing' : text);

  function renderTrade() {
    const G = game();
    const mine = G.players[G.turn];
    const them = G.players[draft.with];
    if (draft.step === 'confirm') {
      $('tradeCard').innerHTML = `<h2 id="tradeTitle">Over to ${esc(them.name)}</h2>
        <p class="lead">${esc(mine.name)} is offering a trade. ${esc(them.name)}, check it and decide.</p>
        <div class="tsum"><div><b>${esc(mine.name)} gives</b>${esc(listOf(draft.give, draft.giveCash))}</div><div><b>${esc(them.name)} gives</b>${esc(listOf(draft.get, draft.getCash))}</div></div>
        <div class="btnrow"><button class="ghost" type="button" data-t="decline">Decline</button><button class="primary" type="button" data-t="accept">Accept trade</button></div>`;
      return;
    }
    const partners = G.players.map((p, pi) => pi).filter(pi => pi !== G.turn && !G.players[pi].out);
    $('tradeCard').innerHTML = `<h2 id="tradeTitle">Trade</h2>
      <p class="lead">Choose who to trade with and what each side gives. Then hand them the screen to accept or decline.</p>
      <fieldset class="field"><legend>Trade with</legend><div class="seg partners">${partners.map(pi => `<button type="button" data-partner="${pi}" aria-pressed="${pi === draft.with}">${esc(G.players[pi].name)}</button>`).join('')}</div></fieldset>
      <h3>${esc(mine.name)} gives</h3>${tradeChips(G.turn, draft.give, 'give')}
      <label class="cashin">Cash <input type="number" id="giveCash" min="0" max="${mine.cash}" step="100" inputmode="numeric" value="${draft.giveCash}"><small>of ${fmt(mine.cash)}</small></label>
      <h3>${esc(them.name)} gives</h3>${tradeChips(draft.with, draft.get, 'get')}
      <label class="cashin">Cash <input type="number" id="getCash" min="0" max="${them.cash}" step="100" inputmode="numeric" value="${draft.getCash}"><small>of ${fmt(them.cash)}</small></label>
      <p class="terr" role="alert">${esc(draft.error)}</p>
      <div class="btnrow"><button class="ghost" type="button" data-t="cancel">Cancel</button><button class="primary" type="button" data-t="propose">Propose trade</button></div>`;
  }

  function tradeProblem() {
    const G = game();
    const mine = G.players[G.turn];
    const them = G.players[draft.with];
    const cashOk = n => Number.isInteger(n) && n >= 0;
    if (!cashOk(draft.giveCash) || !cashOk(draft.getCash)) return 'Cash amounts must be whole rupees, zero or more.';
    if (draft.giveCash > mine.cash) return `${mine.name} only has ${fmt(mine.cash)}.`;
    if (draft.getCash > them.cash) return `${them.name} only has ${fmt(them.cash)}.`;
    if (!draft.give.length && !draft.get.length && !draft.giveCash && !draft.getCash) return 'Pick something for at least one side to give.';
    if (draft.give.some(i => G.owner[i] !== G.turn) || draft.get.some(i => G.owner[i] !== draft.with)) return 'One of those properties has changed hands. Start the trade again.';
    if ([...draft.give, ...draft.get].some(i => !tradeable(i))) return 'Sell the buildings in a set before trading its cities.';
    return '';
  }

  function tradeAction(kind) {
    const G = game();
    if (kind === 'cancel') {
      draft = null;
      closeAll();
      return;
    }
    if (kind === 'propose') {
      draft.error = tradeProblem();
      if (!draft.error && G.players[draft.with].cpu) {
        const partner = G.players[draft.with].name;
        if (cpuAcceptsTrade()) {
          tradeAction('accept');
        } else {
          toast(`${asCpu(partner)} turned the offer down`);
          tradeAction('decline');
        }
        return;
      }
      if (!draft.error) draft.step = 'confirm';
      renderTrade();
      $('tradeCard').querySelector('.primary').focus();
      return;
    }
    const mine = G.players[G.turn];
    const them = G.players[draft.with];
    if (kind === 'decline') {
      say(`${them.name} turned down ${mine.name}'s trade.`);
      log(`${them.name} declined a trade with ${mine.name}.`);
    }
    if (kind === 'accept') {
      const problem = tradeProblem();
      if (problem) {
        draft.error = problem;
        draft.step = 'edit';
        renderTrade();
        return;
      }
      draft.give.forEach(i => { G.owner[i] = draft.with; });
      draft.get.forEach(i => { G.owner[i] = G.turn; });
      mine.cash += draft.getCash - draft.giveCash;
      them.cash += draft.giveCash - draft.getCash;
      sfx.build();
      const summary = `${mine.name} gave ${listOf(draft.give, draft.giveCash)} for ${them.name}'s ${listOf(draft.get, draft.getCash)}.`;
      say(`Deal done. ${summary}`);
      log(`Trade: ${summary}`);
      toast(`${mine.name} and ${them.name} made a deal`);
      online.event({ big: 'DEAL!', text: `${mine.name} and ${them.name} made a trade`, color: META[mine.color].c, ids: [mine.id, them.id] });
    }
    draft = null;
    closeAll();
    render();
    save();
  }

  async function payDebt() {
    const G = game();
    if (busy || G.phase !== 'debt' || !G.debt || me().cash < G.debt.amount) return;
    busy = true;
    settle();
    say(`${me().name} paid up.`);
    G.phase = 'idle';
    if (G.pendingMove) {
      await continueMove();
    }
    endOfAction();
    finishStep();
  }

  async function continueMove() {
    const G = game();
    const steps = G.pendingMove;
    G.pendingMove = 0;
    await walk(me(), steps);
    await land(steps);
  }

  async function jailRoll() {
    const G = game();
    if (busy || G.phase !== 'jail') return;
    busy = true;
    wakeAudio();
    const p = me();
    G.phase = 'moving';
    const [a, b] = await spinDice();
    if (a === b) {
      p.jail = 0;
      say(`A double! ${p.name} walks out of jail.`);
      log(`${p.name} rolled a double and left jail.`);
      await walk(p, a + b);
      await land(a + b);
    } else if (p.jail >= 3) {
      p.jail = 0;
      G.pendingMove = a + b;
      say(`No double on the third try. ${p.name} pays the ${fmt(FINE)} fine and moves.`);
      log(`${p.name} paid the ${fmt(FINE)} jail fine.`);
      charge(FINE, -1);
      if (G.phase !== 'debt') await continueMove();
    } else {
      p.jail += 1;
      say(`No double. ${p.name} stays in jail.`);
    }
    endOfAction();
    finishStep();
  }

  function payFine() {
    const G = game();
    const p = me();
    if (busy || G.phase !== 'jail' || p.cash < FINE) return;
    p.cash -= FINE;
    p.jail = 0;
    G.phase = 'roll';
    sfx.pay();
    say(`${p.name} paid ${fmt(FINE)} and is free. Roll the dice.`);
    log(`${p.name} paid ${fmt(FINE)} to leave jail.`);
    finishStep();
  }

  function useCard() {
    const G = game();
    const p = me();
    if (busy || G.phase !== 'jail' || !p.free.length) return;
    const [deck, index] = p.free.pop().split(':');
    G.decks[deck].push(+index);
    p.jail = 0;
    G.phase = 'roll';
    sfx.card();
    say(`${p.name} used a get-out-of-jail card. Roll the dice.`);
    log(`${p.name} used a get-out-of-jail card.`);
    finishStep();
  }

  function endTurn() {
    const G = game();
    if (busy || G.phase !== 'end' || G.again) return;
    nextTurn();
    finishStep();
  }

  function giveUp() {
    const G = game();
    if (busy || G.phase !== 'debt') return;
    const pi = G.turn;
    const p = me();
    const to = G.debt ? G.debt.to : -1;
    for (const i of ownedBy(pi)) {
      if (G.houses[i]) p.cash += G.houses[i] * houseCost(i) / 2;
      G.houses[i] = 0;
    }
    const cash = Math.max(p.cash, 0);
    if (typeof to === 'number' && to >= 0) {
      G.players[to].cash += cash;
      ownedBy(pi).forEach(i => { G.owner[i] = to; });
      log(`${p.name} went bankrupt. ${G.players[to].name} takes their cash and cities.`);
    } else {
      if (to === 'each') {
        const rest = others();
        rest.forEach(o => { o.cash += Math.floor(cash / rest.length); });
      }
      ownedBy(pi).forEach(i => {
        G.owner[i] = -1;
        G.mort[i] = false;
      });
      log(`${p.name} went bankrupt. Their cities return to the bank.`);
    }
    p.free.forEach(code => {
      const [deck, index] = code.split(':');
      G.decks[deck].push(+index);
    });
    p.free = [];
    p.cash = 0;
    p.out = true;
    p.jail = 0;
    p.rest = false;
    G.outOrder.push(pi);
    G.debt = null;
    G.pendingMove = 0;
    sfx.nope();
    toast(`${p.name} is bankrupt and out of the game`);
    online.event({ big: 'BANKRUPT!', text: `${p.name} is out of the game`, color: '#e03a3e', ids: [p.id] });
    if (alive().length === 1) {
      finishGame();
      return;
    }
    nextTurn();
    finishStep();
  }

  function finishGame() {
    const G = game();
    G.over = true;
    G.phase = 'over';
    const standing = alive().map(p => G.players.indexOf(p)).sort((a, b) => netWorth(b) - netWorth(a));
    G.ranking = [...standing, ...[...G.outOrder].reverse()];
    say(`${G.players[G.ranking[0]].name} wins!`);
    online.event({ big: 'WINNER!', text: `${G.players[G.ranking[0]].name} wins Business`, color: META[G.players[G.ranking[0]].color].c, ids: [G.players[G.ranking[0]].id], win: true });
    log(`${G.players[G.ranking[0]].name} won the game.`);
    finishStep();
    showOver();
  }

  function finishStep() {
    busy = false;
    render();
    save();
  }

  /* ---------- building and selling ---------- */

  function canManage(pi) {
    const G = game();
    return !busy && !G.over && pi === G.turn && ['roll', 'buy', 'end', 'jail', 'debt'].includes(G.phase);
  }

  function canBuild(i) {
    const G = game();
    const sq = SQUARES[i];
    if (sq.t !== 'city' || G.phase === 'debt') return false;
    const pi = G.owner[i];
    if (!ownsGroup(pi, sq.g) || G.houses[i] >= 5) return false;
    if (groupOf(sq.g).some(j => G.mort[j])) return false;
    const least = Math.min(...groupOf(sq.g).map(j => G.houses[j]));
    return G.houses[i] === least && G.players[pi].cash >= houseCost(i);
  }

  function canSellHouse(i) {
    const G = game();
    const sq = SQUARES[i];
    if (sq.t !== 'city' || !G.houses[i]) return false;
    const most = Math.max(...groupOf(sq.g).map(j => G.houses[j]));
    return G.houses[i] === most;
  }

  const unmortgageCost = i => Math.round(SQUARES[i].price * 0.55 / 10) * 10;

  function canMortgage(i) {
    return !S.game.mort[i] && tradeable(i);
  }

  function canUnmortgage(i) {
    const G = game();
    return G.mort[i] && G.phase !== 'debt' && G.players[G.owner[i]].cash >= unmortgageCost(i);
  }

  function manage(action, i, byCpu) {
    const G = game();
    const pi = G.owner[i];
    if (!canManage(pi) || (G.players[pi].cpu && !byCpu)) return;
    const p = G.players[pi];
    const sq = SQUARES[i];
    if (action === 'build' && canBuild(i)) {
      p.cash -= houseCost(i);
      G.houses[i] += 1;
      sfx.build();
      log(`${p.name} built ${G.houses[i] === 5 ? 'a hotel' : 'a house'} in ${sq.name}.`);
      if (G.houses[i] === 5) online.event({ big: 'HOTEL!', text: `${p.name} built a hotel in ${sq.name}`, color: META[p.color].c, ids: [p.id] });
    } else if (action === 'sellHouse' && canSellHouse(i)) {
      p.cash += houseCost(i) / 2;
      G.houses[i] -= 1;
      sfx.coin();
      log(`${p.name} sold a building in ${sq.name} for ${fmt(houseCost(i) / 2)}.`);
    } else if (action === 'mortgage' && canMortgage(i)) {
      p.cash += sq.price / 2;
      G.mort[i] = true;
      sfx.coin();
      log(`${p.name} mortgaged ${sq.name} for ${fmt(sq.price / 2)}.`);
    } else if (action === 'unmortgage' && canUnmortgage(i)) {
      p.cash -= unmortgageCost(i);
      G.mort[i] = false;
      sfx.build();
      log(`${p.name} paid off the mortgage on ${sq.name}.`);
    }
    render();
    renderPortfolio(pi);
    save();
  }

  /* ---------- computer players ---------- */

  let cpuTimer = 0;
  const CPU_RESERVE = 2500;

  function actor() {
    const G = game();
    return G.phase === 'auction' && G.auction ? bidder() : G.turn;
  }

  function scheduleCpu() {
    clearTimeout(cpuTimer);
    if (!ctx.active()) return;
    const G = game();
    if (!G || G.over || busy || anyOpen() || G.phase === 'moving' || !G.players[actor()].cpu) return;
    cpuTimer = setTimeout(cpuAct, 900 * cpuPace());
  }

  async function cpuAct() {
    const G = game();
    if (!G || G.over || busy || anyOpen()) return;
    const pi = actor();
    const p = G.players[pi];
    if (!p.cpu) return;
    if (G.phase === 'auction') return cpuBid(pi);
    if (G.phase === 'buy') return cpuWantsToBuy(pi) ? buy() : skipBuy();
    if (G.phase === 'debt') return cpuPayDebt(pi);
    cpuManage(pi);
    if (G.phase === 'jail') {
      if (p.free.length) return useCard();
      if (p.cash >= FINE + 5000) return payFine();
      return jailRoll();
    }
    if (G.phase === 'roll' && cpuTryTrade(pi)) return;
    if (G.phase === 'roll' || (G.phase === 'end' && G.again)) return rollTurn();
    if (G.phase === 'end') return endTurn();
  }

  function cpuValue(i, pi) {
    const G = game();
    const sq = SQUARES[i];
    const mates = SQUARES.map((s, j) => j).filter(j => j !== i && (sq.g ? SQUARES[j].g === sq.g : SQUARES[j].t === sq.t));
    let value = sq.price;
    const mine = mates.filter(j => G.owner[j] === pi).length;
    if (mates.length && mine === mates.length) value *= 2;
    else if (mine > 0) value *= 1.4;
    const owners = new Set(mates.map(j => G.owner[j]));
    if (mates.length && owners.size === 1 && !owners.has(-1) && !owners.has(pi)) value *= 1.5;
    return value;
  }

  function cpuWantsToBuy(pi) {
    const p = game().players[pi];
    const price = SQUARES[p.pos].price;
    if (p.cash < price) return false;
    const keen = cpuValue(p.pos, pi) > price * 1.3;
    return p.cash - price >= (keen ? 300 : 2000);
  }

  function cpuBid(pi) {
    const G = game();
    const A = G.auction;
    A.limits = A.limits || {};
    if (A.limits[pi] === undefined) {
      A.limits[pi] = Math.round(cpuValue(A.sq, pi) * (0.75 + randomUnit() * 0.35) / 100) * 100;
    }
    const limit = Math.min(A.limits[pi], G.players[pi].cash - 800);
    if (A.bid + 100 > limit) return auctionPass();
    const step = limit - A.bid >= 2000 && A.bid + 500 <= limit ? 500 : 100;
    return auctionBid(step);
  }

  function cpuManage(pi) {
    const G = game();
    const p = G.players[pi];
    ownedBy(pi).filter(i => G.mort[i]).forEach(i => {
      if (canUnmortgage(i) && p.cash - unmortgageCost(i) >= 7000) manage('unmortgage', i, true);
    });
    for (let guard = 0; guard < 30; guard++) {
      const options = ownedBy(pi).filter(i => canBuild(i) && p.cash - houseCost(i) >= CPU_RESERVE);
      if (!options.length) break;
      options.sort((a, b) => G.houses[a] - G.houses[b] || SQUARES[b].price - SQUARES[a].price);
      manage('build', options[0], true);
    }
  }

  async function cpuPayDebt(pi) {
    const G = game();
    const p = G.players[pi];
    const owed = () => (G.debt ? G.debt.amount : 0);
    const inFullSet = i => !!SQUARES[i].g && ownsGroup(pi, SQUARES[i].g);
    const cheapest = (a, b) => SQUARES[a].price - SQUARES[b].price;
    for (let guard = 0; guard < 80 && p.cash < owed(); guard++) {
      const loose = ownedBy(pi).filter(i => canMortgage(i) && !inFullSet(i)).sort(cheapest);
      if (loose.length) {
        manage('mortgage', loose[0], true);
        continue;
      }
      const buildings = ownedBy(pi).filter(canSellHouse).sort((a, b) => houseCost(a) - houseCost(b));
      if (buildings.length) {
        manage('sellHouse', buildings[0], true);
        continue;
      }
      const rest = ownedBy(pi).filter(canMortgage).sort(cheapest);
      if (!rest.length) break;
      manage('mortgage', rest[0], true);
    }
    if (p.cash >= owed()) await payDebt();
    else giveUp();
  }

  function tradeIsFair(receiver, other, gainProps, gainCash, lossProps, lossCash) {
    const G = game();
    const gain = gainProps.reduce((sum, i) => sum + cpuValue(i, receiver) * (G.mort[i] ? 0.5 : 1), gainCash);
    const loss = lossProps.reduce((sum, i) => {
      const sq = SQUARES[i];
      let value = sq.price * (G.mort[i] ? 0.5 : 1);
      if (sq.g && ownsGroup(receiver, sq.g)) value *= 2.5;
      if (cpuValue(i, other) >= sq.price * 2) value *= 2;
      return sum + value;
    }, lossCash);
    return G.players[receiver].cash - lossCash >= 500 && gain >= loss * 1.15 + 100;
  }

  function cpuAcceptsTrade() {
    return tradeIsFair(draft.with, game().turn, draft.give, draft.giveCash, draft.get, draft.getCash);
  }

  function cpuTradeTarget(pi) {
    const G = game();
    G.offers = G.offers || {};
    for (const g of Object.keys(GROUPS)) {
      const missing = groupOf(g).filter(i => G.owner[i] !== pi);
      if (missing.length !== 1) continue;
      const i = missing[0];
      const owner = G.owner[i];
      if (owner < 0 || G.players[owner].out || !tradeable(i)) continue;
      const key = pi + ':' + i;
      if (G.offers[key] !== undefined && (G.turns || 0) - G.offers[key] < 12) continue;
      const offer = Math.round(SQUARES[i].price * 2.4 / 100) * 100;
      if (G.players[pi].cash - offer < 1500) continue;
      return { i, owner, offer, key };
    }
    return null;
  }

  function cpuTryTrade(pi) {
    const G = game();
    const target = cpuTradeTarget(pi);
    if (!target) return false;
    G.offers[target.key] = G.turns || 0;
    draft = { with: target.owner, give: [], get: [target.i], giveCash: target.offer, getCash: 0, step: 'confirm', error: '' };
    if (G.players[target.owner].cpu) {
      if (tradeIsFair(target.owner, pi, [], target.offer, [target.i], 0)) tradeAction('accept');
      draft = null;
      return false;
    }
    renderTrade();
    openOverlay('trade');
    return true;
  }

  /* ---------- rendering ---------- */

  function buildTokens() {
    const box = $('tokens');
    for (const key in tokenEls) delete tokenEls[key];
    box.innerHTML = '';
    if (!S.game) return;
    for (const p of S.game.players) {
      const m = META[p.color];
      const el = document.createElement('div');
      el.className = 'tok';
      el.style.setProperty('--c', m.c);
      el.style.setProperty('--d', m.d);
      el.innerHTML = '<span class="pawn"></span>';
      box.appendChild(el);
      tokenEls[p.color] = el;
    }
  }

  function renderTokens() {
    const G = game();
    const bySquare = {};
    G.players.forEach((p, pi) => {
      if (p.out) return;
      (bySquare[p.pos] = bySquare[p.pos] || []).push(pi);
    });
    G.players.forEach((p, pi) => {
      const el = tokenEls[p.color];
      el.hidden = p.out;
      if (p.out) return;
      const [r, c] = gridPos(p.pos);
      const group = bySquare[p.pos];
      const [dx, dy] = tokenSpot(p.pos, group.indexOf(pi), group.length);
      el.style.left = (c - 0.5 + dx) * 10 + '%';
      el.style.top = (r - 0.5 + dy) * 10 + '%';
      el.classList.toggle('on', pi === G.turn && !G.over);
    });
  }

  function tokenSpot(square, k, n) {
    const side = sideOf(square);
    if (side === 'corner') return n > 1 ? SPOTS[k % 4] : [0, 0.12];
    const along = SPREAD[Math.min(n, 4)][k % 4];
    const [ex, ey] = EDGE[side];
    return side === 'bottom' || side === 'top' ? [along, ey] : [ex, along];
  }

  function renderSquares() {
    const G = game();
    SQUARES.forEach((sq, i) => {
      const el = $('sq' + i);
      const owner = G ? G.owner[i] : -1;
      el.classList.toggle('owned', owner >= 0);
      if (owner >= 0) el.style.setProperty('--o', META[G.players[owner].color].c);
      if (sq.t === 'city') {
        const h = G ? G.houses[i] : 0;
        el.querySelector('.band').innerHTML = h === 5 ? '<b>Hotel</b>' : '<i></i>'.repeat(h);
      }
      const mortgaged = !!(G && G.mort[i]);
      el.classList.toggle('mort', mortgaged);
      const ownerText = owner >= 0 ? `, owned by ${G.players[owner].name}${mortgaged ? ', mortgaged' : ''}` : '';
      el.setAttribute('aria-label', sq.name + ownerText);
    });
  }

  function deedHtml(i, note) {
    const sq = SQUARES[i];
    const rentLine = sq.t === 'city'
      ? `Rent ${fmt(sq.price / 10)}, or ${fmt(sq.price / 5)} with the full ${GROUPS[sq.g].label.toLowerCase()} set.`
      : sq.t === 'transport' ? 'Rent ₹250, or ₹500 if you own both.' : 'Rent is 40 times the dice, or 100 times with both.';
    const head = sq.g ? `<div class="hd" style="--g:${GROUPS[sq.g].c}">${esc(sq.name)}</div>` : `<div class="hd plain">${esc(sq.name)}</div>`;
    return `<div class="deed">${head}<p>${note} ${rentLine}</p></div>`;
  }

  function detailHtml() {
    const G = game();
    const p = me();
    if (G.phase === 'auction' && G.auction) {
      const A = G.auction;
      const lead = A.leader >= 0 ? `Highest bid <b>${fmt(A.bid)}</b> by ${esc(G.players[A.leader].name)}.` : `Listed at ${fmt(SQUARES[A.sq].price)}. No bids yet.`;
      return deedHtml(A.sq, lead);
    }
    if (G.phase === 'buy') {
      const i = p.pos;
      const sq = SQUARES[i];
      const rentLine = sq.t === 'city'
        ? `Rent ${fmt(sq.price / 10)}, or ${fmt(sq.price / 5)} with the full ${GROUPS[sq.g].label.toLowerCase()} set.`
        : sq.t === 'transport' ? 'Rent ₹250, or ₹500 if you own both.' : 'Rent is 40 times the dice, or 100 times with both.';
      const head = sq.g ? `<div class="hd" style="--g:${GROUPS[sq.g].c}">${esc(sq.name)}</div>` : `<div class="hd plain">${esc(sq.name)}</div>`;
      return `<div class="deed">${head}<p><b>${fmt(sq.price)}</b>. ${rentLine}</p></div>`;
    }
    if (G.card) {
      return `<div class="cardbox ${G.card.deck}"><div class="hd">${G.card.deck === 'chance' ? 'Chance' : 'Treasure'}</div><p>${esc(G.card.text)}</p></div>`;
    }
    return '';
  }

  function actionsHtml() {
    const G = game();
    if (G.over) return '<button class="act" data-act="results">See results</button>';
    if (busy || G.phase === 'moving') return '';
    const acting = G.players[actor()];
    if (acting.cpu) return `<span class="cpunote">${esc(asCpu(acting.name))} is playing</span>`;
    const p = me();
    if (G.phase === 'auction' && G.auction) {
      const A = G.auction;
      const cash = G.players[bidder()].cash;
      return BIDS.map((step, k) => `<button class="act${k ? ' alt' : ''}" data-act="bid${step}" ${cash < A.bid + step ? 'disabled' : ''}>Bid ${fmt(A.bid + step)}</button>`).join('')
        + '<button class="act alt" data-act="auctionPass">Pass</button>';
    }
    const tradeBtn = alive().length > 1 ? '<button class="act alt" data-act="trade">Trade</button>' : '';
    const mine = '<button class="act alt" data-act="mine">My cities</button>' + tradeBtn;
    if (G.phase === 'roll') return `<button class="act" data-act="roll">Roll dice</button>${mine}`;
    if (G.phase === 'jail') {
      return `<button class="act" data-act="jailRoll">Try for a double</button>
        <button class="act alt" data-act="fine" ${p.cash < FINE ? 'disabled' : ''}>Pay ${fmt(FINE)}</button>
        ${p.free.length ? '<button class="act alt" data-act="card">Use jail card</button>' : ''}${mine}`;
    }
    if (G.phase === 'buy') {
      const price = SQUARES[p.pos].price;
      const short = p.cash < price;
      return `<button class="act" data-act="buy" ${short ? 'disabled' : ''}>${short ? 'Not enough cash' : `Buy for ${fmt(price)}`}</button><button class="act alt" data-act="skip">Don't buy</button>`;
    }
    if (G.phase === 'debt') {
      const owe = G.debt ? G.debt.amount : 0;
      return `<button class="act" data-act="pay" ${p.cash < owe ? 'disabled' : ''}>Pay ${fmt(owe)}</button>${mine}<button class="act warn" data-act="giveUp">Give up</button>`;
    }
    if (G.phase === 'end') {
      return G.again
        ? `<button class="act" data-act="roll">Doubles! Roll again</button>${mine}`
        : `<button class="act" data-act="end">End turn</button>${mine}`;
    }
    return '';
  }

  function renderPlayers() {
    const G = game();
    $('players').innerHTML = G.players.map((p, pi) => {
      const m = META[p.color];
      const count = ownedBy(pi).length;
      let sub = `${count} ${count === 1 ? 'property' : 'properties'}`;
      if (p.out) sub = 'Bankrupt';
      else if (p.jail) sub += ', in jail';
      else if (p.rest) sub += ', resting';
      if (p.free.length && !p.out) sub += ', jail card';
      if (lastCash[pi] !== undefined && lastCash[pi] !== p.cash) {
        flashes[pi] = { dir: lastCash[pi] < p.cash ? ' up' : ' down', until: Date.now() + 900 };
      }
      const flash = flashes[pi] && flashes[pi].until > Date.now() ? flashes[pi].dir : '';
      return `<button type="button" class="pl${pi === G.turn && !G.over ? ' on' : ''}${p.out ? ' out' : ''}" data-pi="${pi}" style="--c:${m.c};--d:${m.d};--on:${m.on}" aria-label="${esc(p.name)}, ${fmt(p.cash)}, ${sub}. Show cities">
        <span class="chip"></span><span class="txt"><b>${esc(p.name)}${p.cpu && !/cpu/i.test(p.name) ? '<span class="badge">CPU</span>' : ''}</b><span class="cash${flash}">${fmt(p.cash)}</span><span class="sub">${sub}</span></span></button>`;
    }).join('');
    G.players.forEach((p, pi) => { lastCash[pi] = p.cash; });
  }

  function render() {
    const G = game();
    renderSquares();
    if (!G) {
      $('turnrow').innerHTML = '';
      $('msg').textContent = 'Set up a game to begin.';
      $('acts').innerHTML = '';
      $('players').innerHTML = '';
      $('log').innerHTML = '';
      return;
    }
    const p = G.phase === 'auction' && G.auction ? G.players[bidder()] : me();
    const m = META[p.color];
    $('turnrow').innerHTML = G.over ? '<span>Game over</span>' : `<span class="chip" style="--c:${m.c}"></span><span>${esc(p.name)}${p.cpu && !/cpu/i.test(p.name) ? ' (CPU)' : ''}</span><small>${fmt(p.cash)}</small>`;
    $('msg').textContent = G.msg;
    $('center').classList.toggle('auction', G.phase === 'auction');
    $('detail').innerHTML = detailHtml();
    $('acts').innerHTML = actionsHtml();
    renderPlayers();
    $('log').innerHTML = G.log.slice(0, 8).map(line => `<li>${esc(line)}</li>`).join('');
    renderTokens();
    scheduleCpu();
    online.changed();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'confirm', 'over', 'port', 'info', 'trade'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = overlays.open;
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    scheduleCpu();
  }


  function openSetup() {
    renderSetup();
    $('cancelSetup').hidden = !(S.game && !S.game.over);
    openOverlay('setup');
  }

  function renderSetup() {
    const st = S.setup;
    $('countSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === st.count)));
    const active = st.players.slice(0, st.count);
    $('rows').innerHTML = active.map((p, i) => {
      const m = META[p.color];
      const swatches = COLORS.map(color => {
        const owner = active.findIndex(q => q.color === color);
        const taken = owner >= 0 && owner !== i;
        const title = taken ? `Swap colours with Player ${owner + 1}` : META[color].label;
        return `<button type="button" class="swatch${taken ? ' taken' : ''}" data-i="${i}" data-c="${color}" aria-pressed="${p.color === color}" aria-label="${title}" title="${title}" style="--c:${META[color].c};--d:${META[color].d};--on:${META[color].on}"><span>${taken ? owner + 1 : ''}</span></button>`;
      }).join('');
      return `<div class="prow" style="--c:${m.c};--d:${m.d};--on:${m.on}">
        <span class="pchip" aria-hidden="true">${i + 1}</span>
        <label class="sr" for="pname${i}">Player ${i + 1} name</label>
        <input id="pname${i}" data-i="${i}" maxlength="16" placeholder="${p.cpu ? `CPU ${i + 1}` : `Player ${i + 1}`}" value="${esc(p.name)}">
        <div class="sw" role="group" aria-label="Player ${i + 1} colour">${swatches}</div>
        <div class="kind" role="group" aria-label="Player ${i + 1} is played by"><button type="button" data-kind="human" data-i="${i}" aria-pressed="${!p.cpu}">Person</button><button type="button" data-kind="cpu" data-i="${i}" aria-pressed="${!!p.cpu}">CPU</button></div>
      </div>`;
    }).join('');
    $('rAuction').checked = S.rules.auctions;
    $('rPass').checked = S.rules.passStart;
    $('rRest').checked = S.rules.restSkips;
  }

  function chooseColor(i, color) {
    const players = S.setup.players;
    const j = players.findIndex(p => p.color === color);
    players[j].color = players[i].color;
    players[i].color = color;
    renderSetup();
    const again = $('rows').querySelector(`.swatch[data-i="${i}"][data-c="${color}"]`);
    if (again) again.focus();
    save();
  }

  function openPortfolio(pi) {
    renderPortfolio(pi);
    openOverlay('port');
  }

  function renderPortfolio(pi) {
    const G = game();
    const p = G.players[pi];
    const editable = canManage(pi) && !G.players[pi].cpu;
    $('portTitle').textContent = `${p.name}'s cities`;
    let lead = `Cash ${fmt(p.cash)}. Worth ${fmt(netWorth(pi))} in total.`;
    if (p.free.length) lead += ` Holds ${p.free.length} get-out-of-jail ${p.free.length === 1 ? 'card' : 'cards'}.`;
    if (G.phase === 'debt' && pi === G.turn && G.debt) lead += ` Needs ${fmt(G.debt.amount)} to pay a debt.`;
    else if (editable) lead += ' Build on full sets, sell buildings for half their cost, or mortgage cities for half their price.';
    $('portLead').textContent = lead;
    const owned = ownedBy(pi);
    if (!owned.length) {
      $('portList').innerHTML = '<p class="empty">No properties yet. Land on an unsold city to buy it.</p>';
      return;
    }
    const sets = {};
    owned.forEach(i => {
      const key = SQUARES[i].g || SQUARES[i].t;
      (sets[key] = sets[key] || []).push(i);
    });
    $('portList').innerHTML = Object.keys(sets).map(key => {
      const group = GROUPS[key];
      const label = group ? `${group.label} set` : key === 'transport' ? 'Travel' : 'Utilities';
      const total = group ? groupOf(key).length : 2;
      const color = group ? group.c : '#2b1d12';
      const rows = sets[key].map(i => {
        const sq = SQUARES[i];
        const h = G.houses[i];
        const built = (G.mort[i] ? 'Mortgaged. ' : '') + (sq.t !== 'city' ? '' : h === 5 ? 'Hotel. ' : h ? `${h} ${h === 1 ? 'house' : 'houses'}. ` : '');
        const rentNow = sq.t === 'utility' ? `${countOwned(pi, 'utility') === 2 ? 100 : 40} times the dice` : fmt(rentFor(i, 7));
        const buttons = !editable ? '' : `
          ${sq.t === 'city' ? `<button class="mini" data-m="build" data-i="${i}" ${canBuild(i) ? '' : 'disabled'}>${h === 4 ? 'Hotel' : 'House'} ${fmt(houseCost(i))}</button>
          <button class="mini alt" data-m="sellHouse" data-i="${i}" ${canSellHouse(i) ? '' : 'disabled'}>Sell building +${fmt(houseCost(i) / 2)}</button>` : ''}
          ${G.mort[i]
            ? `<button class="mini" data-m="unmortgage" data-i="${i}" ${canUnmortgage(i) ? '' : 'disabled'}>Unmortgage ${fmt(unmortgageCost(i))}</button>`
            : `<button class="mini alt" data-m="mortgage" data-i="${i}" ${canMortgage(i) ? '' : 'disabled'}>Mortgage +${fmt(sq.price / 2)}</button>`}`;
        return `<div class="prop"><span class="pn"><b>${esc(sq.name)}</b><small>${built}Rent ${rentNow}</small></span>${buttons}</div>`;
      }).join('');
      return `<div class="pgroup" style="--g:${color}"><div class="gh"><span>${label}</span><span>${sets[key].length} of ${total}</span></div>${rows}</div>`;
    }).join('');
  }

  function openInfo(i) {
    const G = game();
    const sq = SQUARES[i];
    const owner = G ? G.owner[i] : -1;
    const ownerLine = buyable(i) ? `<p>${owner >= 0 ? `Owned by <b>${esc(G.players[owner].name)}</b>${G.mort[i] ? ', mortgaged, so it earns no rent' : ''}.` : 'Not owned yet.'} Mortgage value ${fmt(sq.price / 2)}.</p>` : '';
    let body = '';
    if (sq.t === 'city') {
      const base = sq.price / 10;
      const rows = [['Rent', base], ['With the full set', base * 2], ['1 house', base * MULT[1]], ['2 houses', base * MULT[2]], ['3 houses', base * MULT[3]], ['4 houses', base * MULT[4]], ['Hotel', base * MULT[5]]];
      body = `<p>Price <b>${fmt(sq.price)}</b>. Houses cost ${fmt(houseCost(i))} each, and a hotel costs the same as one more house.</p>
        <table class="rent">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${fmt(v)}</td></tr>`).join('')}</table>`;
    } else if (sq.t === 'transport') {
      body = `<p>Price <b>${fmt(sq.price)}</b>. Rent is ₹250, or ₹500 if the owner has both the Railway and the Airport.</p>`;
    } else if (sq.t === 'utility') {
      body = `<p>Price <b>${fmt(sq.price)}</b>. Rent is 40 times the dice, or 100 times if the owner has both Power and Water.</p>`;
    } else {
      const text = {
        start: `Collect ${fmt(SALARY)} every time you pass or land here.`,
        jail: `Landing here by roll is just a visit. Prisoners pay ${fmt(FINE)}, use a card or roll a double to get out.`,
        rest: 'Landing here means you miss your next turn.',
        club: `Pay every other player ${fmt(CLUB_FEE)}.`,
        chance: 'Draw a Chance card and do what it says.',
        treasure: 'Draw a Treasure card and do what it says.',
        tax: `Pay ${fmt(sq.amount || 0)} to the bank.`
      }[sq.t];
      body = `<p>${text}</p>`;
    }
    const head = sq.g ? `<div class="hd" style="--g:${GROUPS[sq.g].c}">${esc(sq.name)}</div>` : `<div class="hd plain">${esc(sq.name)}</div>`;
    $('infoBody').innerHTML = `<div class="deed">${head}${body}${ownerLine}</div>`;
    openOverlay('info');
  }

  function showOver() {
    const G = game();
    const ranking = G.ranking || [];
    $('overTitle').textContent = `${G.players[ranking[0]].name} wins!`;
    $('podium').innerHTML = ranking.map((pi, place) => {
      const p = G.players[pi];
      const m = META[p.color];
      const worth = p.out ? 'bankrupt' : fmt(netWorth(pi));
      return `<li style="--c:${m.c};--on:${m.on}"><span class="place">${ordinal(place + 1)}</span><span class="pc"></span><b>${esc(p.name)}</b><small>${worth}</small></li>`;
    }).join('');
    openOverlay('over');
    confetti();
    sfx.win();
  }

  const toast = createToast($('toast'));
  function confetti() {
    launchConfetti($('confetti'), COLORS.map(c => META[c].c));
  }

  function renderSound() {
    $('soundBtn').setAttribute('aria-pressed', String(S.sound));
    $('soundLbl').textContent = S.sound ? 'Sound on' : 'Sound off';
    $('waves').toggleAttribute('hidden', !S.sound);
    $('mute').toggleAttribute('hidden', S.sound);
  }

  /* ---------- saving ---------- */

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(S));
    } catch (e) {}
  }

  function isValid(data) {
    return data && data.setup && Array.isArray(data.setup.players) && data.rules;
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  const ACTIONS = {
    roll: rollTurn,
    jailRoll,
    fine: payFine,
    card: useCard,
    buy,
    skip: skipBuy,
    pay: payDebt,
    giveUp,
    end: endTurn,
    mine: () => openPortfolio(S.game.turn),
    trade: openTrade,
    bid100: () => auctionBid(100),
    bid500: () => auctionBid(500),
    bid1000: () => auctionBid(1000),
    auctionPass,
    results: showOver
  };

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    $('acts').addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      if (S.game && !S.game.over && S.game.players[actor()].cpu) return;
      wakeAudio();
      ACTIONS[b.dataset.act]();
    });
    $('bboard').addEventListener('click', e => {
      const sq = e.target.closest('.sq');
      if (sq) openInfo(+sq.dataset.i);
    });
    $('players').addEventListener('click', e => {
      const b = e.target.closest('[data-pi]');
      if (b) openPortfolio(+b.dataset.pi);
    });
    $('portList').addEventListener('click', e => {
      const b = e.target.closest('[data-m]');
      if (b && !b.disabled) manage(b.dataset.m, +b.dataset.i);
    });
    $('closePort').addEventListener('click', closeAll);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('tradeCard').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || !draft) return;
      if (b.dataset.partner !== undefined) {
        draft = { ...draft, with: +b.dataset.partner, get: [], getCash: 0, error: '' };
        renderTrade();
      } else if (b.dataset.side) {
        const list = draft[b.dataset.side];
        const i = +b.dataset.i;
        draft[b.dataset.side] = list.includes(i) ? list.filter(x => x !== i) : [...list, i];
        b.setAttribute('aria-pressed', String(draft[b.dataset.side].includes(i)));
      } else if (b.dataset.t) {
        tradeAction(b.dataset.t);
      }
    });
    $('tradeCard').addEventListener('input', e => {
      if (!draft) return;
      const value = Number(e.target.value || 0);
      if (e.target.id === 'giveCash') draft.giveCash = value;
      if (e.target.id === 'getCash') draft.getCash = value;
    });
    $('closeInfo').addEventListener('click', closeAll);
    $('rulesBtn').addEventListener('click', () => openOverlay('rules'));
    $('closeRules').addEventListener('click', () => {
      if (S.game) closeAll(); else openSetup();
    });
    $('soundBtn').addEventListener('click', () => {
      S.sound = !S.sound;
      renderSound();
      wakeAudio();
      save();
    });
    $('newBtn').addEventListener('click', () => {
      if (S.game && !S.game.over) openOverlay('confirm'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('countUp').addEventListener('click', () => {
      if (busy) return;
      finishGame();
    });
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(S.game.players.map(p => ({ name: p.name, color: p.color, cpu: p.cpu }))));

    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    $('rows').addEventListener('click', e => {
      const b = e.target.closest('.swatch');
      if (b) chooseColor(+b.dataset.i, b.dataset.c);
      const kind = e.target.closest('[data-kind]');
      if (kind) {
        S.setup.players[+kind.dataset.i].cpu = kind.dataset.kind === 'cpu';
        renderSetup();
        $('rows').querySelector(`[data-kind="${kind.dataset.kind}"][data-i="${kind.dataset.i}"]`).focus();
        save();
      }
    });
    $('rows').addEventListener('input', e => {
      const i = e.target.dataset.i;
      if (i === undefined) return;
      S.setup.players[+i].name = e.target.value;
      save();
    });
    const ruleInputs = { rAuction: 'auctions', rPass: 'passStart', rRest: 'restSkips' };
    for (const id in ruleInputs) {
      $(id).addEventListener('change', e => {
        S.rules[ruleInputs[id]] = e.target.checked;
        save();
      });
    }
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      wakeAudio();
      const players = S.setup.players.slice(0, S.setup.count).map((p, i) => ({
        name: p.name.trim() || (p.cpu ? `CPU ${i + 1}` : `Player ${i + 1}`),
        color: p.color,
        cpu: !!p.cpu
      }));
      startGame(players);
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('confirm').hidden || !$('port').hidden || !$('info').hidden || !$('trade').hidden) {
          draft = null;
          closeAll();
        }
        return;
      }
      if (anyOpen() || !S.game) return;
      if (e.composedPath()[0].matches('input, textarea, select, button')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        const main = $('acts').querySelector('.act:not(.alt):not(.warn):not(:disabled)');
        if (main) {
          e.preventDefault();
          main.click();
        }
      }
    });
  }

  /* ---------- online ---------- */

  const ONLINE_COLORS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: COLORS };
  const notes = {};

  function noteFor(pi, text) {
    notes[pi] = { n: Date.now(), text };
  }

  function squareColor(i) {
    return SQUARES[i].g ? GROUPS[SQUARES[i].g].c : '#6b5a48';
  }

  const ROLL_ACTS = ['roll', 'jailRoll'];

  function phoneBoard(pi, buttons) {
    const G = game();
    const p = G.players[pi];
    const wallet = { kind: 'wallet', key: 'business-' + p.color, color: META[p.color].c, title: 'Your cash', cash: Math.round(p.cash), prefix: '₹' };
    const rollButton = buttons.find(b => ROLL_ACTS.includes(b.act.a));
    const rolling = G.turn === pi && G.phase === 'moving';
    if (!rollButton && !rolling) return { kind: 'stack', parts: [wallet] };
    const label = rollButton && rollButton.act.a === 'jailRoll' ? 'Tap to try for a double!' : rollButton && G.again ? 'Doubles! Tap to roll again!' : 'Tap to roll!';
    const dice = { kind: 'dice', key: 'business-' + p.color, roll: (G.rolled || {})[p.color] || 0, values: G.dice || [3, 4], live: !!rollButton, act: rollButton ? rollButton.act : { a: 'roll' }, label };
    return { kind: 'stack', parts: [wallet, dice] };
  }

  function onlineButtons(pi) {
    const G = game();
    if (G.over || busy || G.phase === 'moving' || anyOpen() || actor() !== pi || G.players[pi].cpu) return [];
    const p = G.players[pi];
    if (G.phase === 'auction' && G.auction) {
      const A = G.auction;
      return BIDS.map(step => ({ label: `Bid ${fmt(A.bid + step)}`, off: p.cash < A.bid + step, act: { a: 'bid' + step } }))
        .concat({ label: 'Pass', alt: true, act: { a: 'auctionPass' } });
    }
    if (G.phase === 'roll') return [{ label: 'Roll the dice', act: { a: 'roll' } }];
    if (G.phase === 'jail') {
      const list = [{ label: 'Try for a double', act: { a: 'jailRoll' } }, { label: `Pay ${fmt(FINE)}`, alt: true, off: p.cash < FINE, act: { a: 'fine' } }];
      if (p.free.length) list.push({ label: 'Use jail card', alt: true, act: { a: 'card' } });
      return list;
    }
    if (G.phase === 'buy') {
      const price = SQUARES[p.pos].price;
      return [
        { label: p.cash < price ? 'Not enough cash' : `Buy ${SQUARES[p.pos].name} for ${fmt(price)}`, off: p.cash < price, act: { a: 'buy' } },
        { label: 'Don\u2019t buy (auction it)', alt: true, act: { a: 'skip' } }
      ];
    }
    if (G.phase === 'debt') {
      const owe = G.debt ? G.debt.amount : 0;
      return [
        { label: `Pay ${fmt(owe)}`, off: p.cash < owe, act: { a: 'pay' } },
        { label: 'Give up', warn: true, confirm: 'Give up? You go bankrupt and leave the game.', act: { a: 'giveUp' } }
      ];
    }
    if (G.phase === 'end') return [G.again ? { label: 'Doubles! Roll again', act: { a: 'roll' } } : { label: 'End turn', act: { a: 'end' } }];
    return [];
  }

  function onlineCities(pi) {
    const G = game();
    const manageable = canManage(pi) && !anyOpen();
    return ownedBy(pi).map(i => {
      const houses = G.houses[i];
      const extra = G.mort[i] ? 'Mortgaged' : houses === 5 ? 'Hotel' : houses ? `${houses} ${houses === 1 ? 'house' : 'houses'}` : SQUARES[i].g ? `Rent ${fmt(rentFor(i, 7))}` : '';
      const buttons = [];
      if (manageable && canBuild(i)) buttons.push({ label: `Build ${fmt(houseCost(i))}`, act: { a: 'manage', action: 'build', i } });
      if (manageable && canSellHouse(i)) buttons.push({ label: `Sell building +${fmt(houseCost(i) / 2)}`, alt: true, act: { a: 'manage', action: 'sellHouse', i } });
      if (manageable && canMortgage(i)) buttons.push({ label: `Mortgage +${fmt(SQUARES[i].price / 2)}`, alt: true, act: { a: 'manage', action: 'mortgage', i } });
      if (manageable && canUnmortgage(i)) buttons.push({ label: `Pay off ${fmt(unmortgageCost(i))}`, alt: true, act: { a: 'manage', action: 'unmortgage', i } });
      return { label: SQUARES[i].name, sub: extra, color: squareColor(i), buttons };
    });
  }

  function onlineTrade(pi) {
    const G = game();
    if (!canManage(pi) || anyOpen() || alive().length < 2) return null;
    const card = (p, index) => ({
      pi: index,
      name: p.name,
      color: META[p.color].c,
      cash: p.cash,
      props: ownedBy(index).filter(tradeable).map(i => ({ i, name: SQUARES[i].name + (G.mort[i] ? ' (mortgaged)' : ''), color: squareColor(i) }))
    });
    return {
      me: card(G.players[pi], pi),
      others: G.players.map((p, index) => (index === pi || p.out ? null : card(p, index))).filter(Boolean)
    };
  }

  function onlineTradeOffer(pi) {
    const G = game();
    if (!draft || draft.step !== 'confirm' || draft.with !== pi || G.players[pi].cpu) return null;
    const from = G.players[G.turn];
    return {
      title: `${from.name} offers a trade`,
      text: `You get ${inSentence(listOf(draft.give, draft.giveCash))}. You give ${inSentence(listOf(draft.get, draft.getCash))}.`,
      buttons: [{ label: 'Accept deal', act: { a: 'tradeAnswer', yes: true } }, { label: 'Turn it down', alt: true, act: { a: 'tradeAnswer', yes: false } }]
    };
  }

  online.adapter = {
    start(seats, options) {
      const colors = ONLINE_COLORS[seats.length];
      S.rules = { ...S.rules, ...(options.rules || {}) };
      draft = null;
      startGame(seats.map((seat, i) => ({ id: seat.id, name: seat.name, cpu: seat.cpu, color: colors[i] })));
    },
    setCpu(id, cpu) {
      const G = game();
      const pi = G ? G.players.findIndex(p => p.id === id) : -1;
      if (pi < 0) return;
      G.players[pi].cpu = cpu;
      if (cpu && draft && draft.step === 'confirm' && (draft.with === pi || G.turn === pi)) tradeAction('decline');
      render();
      save();
    },
    view(id) {
      const G = game();
      if (!G) return null;
      const view = { status: G.msg, buttons: [] };
      const pi = G.players.findIndex(p => p.id === id);
      if (pi < 0) return view;
      const p = G.players[pi];
      view.me = { name: p.name, color: META[p.color].c, sub: p.out ? 'Bankrupt' : `On ${SQUARES[p.pos].name}` };
      view.buttons = onlineButtons(pi);
      view.turn = view.buttons.length > 0;
      view.board = phoneBoard(pi, view.buttons);
      view.buttons = view.buttons.filter(b => !ROLL_ACTS.includes(b.act.a));
      view.ask = onlineTradeOffer(pi);
      if (draft && draft.step === 'confirm' && G.turn === pi && !view.ask) {
        view.prompt = `Waiting for ${G.players[draft.with].name} to answer your trade`;
        view.buttons = [{ label: 'Cancel the offer', alt: true, act: { a: 'tradeCancel' } }];
      }
      view.trade = onlineTrade(pi);
      const cities = onlineCities(pi);
      if (cities.length) view.list = { title: `Your cities (${cities.length})`, fold: 'business-cities', items: cities };
      if (notes[pi]) view.note = notes[pi];
      return view;
    },
    act(id, action) {
      const G = game();
      if (!G || G.over) return;
      const pi = G.players.findIndex(p => p.id === id);
      if (pi < 0 || G.players[pi].cpu) return;
      const offered = onlineButtons(pi).some(b => !b.off && b.act.a === action.a);
      if (offered && ACTIONS[action.a]) ACTIONS[action.a]();
      if (action.a === 'manage' && Number.isInteger(action.i) && G.owner[action.i] === pi && !anyOpen()) {
        manage(action.action, action.i, false);
      }
      if (action.a === 'trade' && onlineTrade(pi)) {
        const ids = list => (Array.isArray(list) ? [...new Set(list)].filter(Number.isInteger) : []);
        const partner = G.players[action.with];
        if (!partner || partner.out || action.with === pi) return;
        draft = { with: action.with, give: ids(action.give), get: ids(action.get), giveCash: Number(action.giveCash) || 0, getCash: Number(action.getCash) || 0, step: 'edit', error: '' };
        openOverlay('trade');
        tradeAction('propose');
        if (draft && draft.error) {
          noteFor(pi, draft.error);
          tradeAction('cancel');
        } else if (!draft) {
          noteFor(pi, G.msg);
        }
        render();
      }
      if (action.a === 'tradeAnswer' && draft && draft.step === 'confirm' && draft.with === pi) {
        tradeAction(action.yes ? 'accept' : 'decline');
      }
      if (action.a === 'tradeCancel' && draft && G.turn === pi) {
        tradeAction('cancel');
        render();
      }
    }
  };

  online.adapter.options = [
    { key: 'auctions', label: 'Auctions', sub: 'Unbought cities go to auction', value: defaultState().rules.auctions },
    { key: 'passStart', label: 'Pass Start before buying', sub: '', value: defaultState().rules.passStart },
    { key: 'restSkips', label: 'Rest house skips a turn', sub: '', value: defaultState().rules.restSkips }
  ];
  online.adapter.snapshot = () => S;
  online.adapter.tableOnly = true;
  online.adapter.apply = state => {
    const before = S.game;
    S = { ...state, sound: false };
    if (S.game && (!before || JSON.stringify(before.players.map(p => p.color)) !== JSON.stringify(S.game.players.map(p => p.color)))) buildTokens();
    closeAll();
    render();
  };

  /* ---------- boot ---------- */

  function start(data) {
    let loaded = isValid(data) ? data : null;
    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (e) {}
    }
    if (isValid(loaded)) S = { ...defaultState(), ...loaded, rules: { ...defaultState().rules, ...loaded.rules } };

    buildBoard();
    bindEvents();
    renderSound();

    if (S.game) {
      try {
        const G = S.game;
        G.mort = G.mort || Array(36).fill(false);
        if (G.phase === 'auction' && !G.auction) G.phase = 'end';
        if (G.phase === 'moving') {
          G.phase = 'end';
          G.again = false;
        }
        showDice(G.dice || [3, 4], false);
        buildTokens();
        render();
        if (G.over) showOver();
      } catch (e) {
        S.game = null;
      }
    }
    if (!S.game) {
      showDice([3, 4], false);
      render();
      openSetup();
    }
  }

  ctx.boot = () => start({});
  ctx.resume = () => render();
}
