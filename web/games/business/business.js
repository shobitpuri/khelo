import { createDie } from '../shared/die.js';
import { REDUCED, asCpu, esc, sleep } from '../shared/util.js';
import { createMoments } from '../shared/moments.js';
import { badgeFor, pawnHtml, stampOn } from '../shared/players.js';
import { createSounds } from '../shared/sounds.js';
import { createOverlays } from '../shared/overlays.js';
import { showResults } from '../shared/results.js';
import { bindSeats, colourRowsHtml, seatedPlayers } from '../shared/seats.js';
import { COLORS, FINE, GROUPS, JAIL, META, SQUARES, fmt, gridPos, sideOf } from './board.js';
import { buildings, deedHtml } from './deed.js';
import { FRESH_RULES, HOP_MS, JAIL_MS, finishGame } from './engine.js';
import { alive, canBuild, canManage, canMortgage, canSellHouse, canUnmortgage, countOwned, deedOf, groupOf, houseCost, listOf, netWorth, ownedBy, rentFor, tradeProblem, tradeable, unmortgageCost } from './estate.js';
import { placeArt } from './places.js';
import { STEPS, actorOf, offerFor } from './remote.js';

export function mount(root, ctx) {
  const { table } = ctx;
  const STORE_KEY = 'business-v1';
  const SPOTS = [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]];
  const SPREAD = { 1: [0], 2: [-0.2, 0.2], 3: [-0.27, 0, 0.27], 4: [-0.3, -0.1, 0.1, 0.3] };
  const EDGE = { bottom: [0, 0.3], top: [0, -0.3], left: [-0.3, 0], right: [0.3, 0] };
  const STEP_MS = REDUCED ? 50 : HOP_MS;
  const MIDDLE = { style: { left: '50%', top: '50%' } };
  const ROLLS = ['roll', 'jailRoll'];

  const $ = id => root.getElementById(id);
  function defaultState() {
    return {
      setup: { count: 4, players: COLORS.map((color, i) => ({ name: '', color, cpu: i > 0 })) },
      rules: { ...FRESH_RULES },
      game: null
    };
  }

  let S = defaultState();
  const tokenEls = {};
  const lastCash = {};
  const flashes = {};

  /* ---------- sound ---------- */

  const sounds = createSounds();
  const moments = createMoments({ play: sounds.play, confettiBox: $('confetti') });
  const dice = [createDie(tapDice), createDie(tapDice)];

  /* ---------- board ---------- */

  let walking = false;
  let stop = 0;
  let shownDetail = '';

  function buildBoard() {
    const cells = SQUARES.map((sq, i) => {
      const [r, c] = gridPos(i);
      const side = sideOf(i);
      const group = sq.g ? GROUPS[sq.g].c : 'transparent';
      const band = sq.t === 'city' ? '<span class="band"></span>' : '';
      const price = sq.price ? `<span class="pr">${fmt(sq.price)}</span>` : sq.amount ? `<span class="pr">${fmt(sq.amount)}</span>` : '';
      return `<button type="button" class="sq ${side} ${sq.t}" id="sq${i}" data-i="${i}" style="grid-area:${r}/${c};--g:${group}" aria-label="${esc(sq.name)}">${band}${placeArt(sq.name)}<span class="nm">${esc(sq.name)}</span>${price}<span class="flag"></span></button>`;
    }).join('');
    const center = '<div class="center" id="center"><div class="dice" id="dice"></div><div id="detail"></div></div>';
    $('bboard').innerHTML = cells + center + '<div id="tokens"></div>';
    dice.forEach((die, k) => { die.el.id = `die${k}`; });
    $('dice').append(...dice.map(die => die.el));
  }

  function showDice(values) {
    values.forEach((value, k) => dice[k].show(value));
  }

  /* ---------- play ---------- */

  const game = () => table.game;
  const me = () => game().players[game().turn];
  const actor = () => actorOf(game());
  const mayAct = () => !table.busy() && !game().over && table.seat() === actor() && !game().players[actor()].cpu;

  function startGame(players) {
    closeAll();
    table.start({ players, rules: S.rules });
  }

  /* The tap is heard at once; the numbers come from the table. */
  function expect({ a }) {
    if (!ROLLS.includes(a)) return;
    sounds.play('dice');
    dice.forEach(die => die.start());
  }

  async function showRoll({ values }) {
    if (!dice[0].rolling()) sounds.play('dice');
    await Promise.all(values.map((value, k) => dice[k].roll(value)));
  }

  async function showWalk({ color, steps, backwards }) {
    const player = game().players.find(({ color: own }) => own === color);
    walking = true;
    for (let k = 0; k < steps; k++) {
      player.pos = (player.pos + (backwards ? SQUARES.length - 1 : 1)) % SQUARES.length;
      sounds.play('piece', 0.6);
      render();
      hop(tokenEls[color]);
      await sleep(STEP_MS);
    }
    walking = false;
  }

  function hop(el) {
    if (REDUCED || !el) return;
    el.firstChild.animate({ translate: ['0 0', '0 -35%', '0 0'] }, { duration: STEP_MS, easing: 'ease-out' });
  }

  async function showJail({ color }) {
    const el = tokenEls[color];
    el.classList.add('jump');
    game().players.find(q => q.color === color).pos = JAIL;
    renderTokens();
    stampOn($('bboard'), MIDDLE, 'Jail!');
    await sleep(REDUCED ? 50 : JAIL_MS);
    el.classList.remove('jump');
  }

  async function play(step) {
    if (step.t === 'roll') await showRoll(step);
    if (step.t === 'walk') await showWalk(step);
    if (step.t === 'jail') await showJail(step);
    if (step.t === 'sold') stampOn($('bboard'), MIDDLE, 'Sold!');
  }

  function show(G, before) {
    const colours = state => state.players.map(({ color }) => color).join();
    const fresh = !before || before.started !== G.started;
    if (fresh || colours(before) !== colours(G)) buildTokens();
    if (fresh) {
      for (const key in lastCash) delete lastCash[key];
      showDice(G.dice);
    }
    if (dice[0].rolling() && !table.busy()) {
      dice.forEach(die => die.stop());
      showDice(G.dice);
    }
    if (!G.over && !$('over').hidden) overlays.hideAll();
    render();
    if (!$('port').hidden && openCities >= 0) renderPortfolio(openCities);
    showOffer();
    if (G.over && (fresh || !before.over)) showOver();
  }

  /* ---------- trading ---------- */

  let draft = null;
  let offered = '';

  function openTrade() {
    const G = game();
    if (!canManage(G, G.turn)) return;
    const partners = G.players.map((p, pi) => pi).filter(pi => pi !== G.turn && !G.players[pi].out);
    if (!partners.length) return;
    draft = { from: G.turn, with: partners[0], give: [], get: [], giveCash: 0, getCash: 0, error: '' };
    renderTrade();
    openOverlay('trade');
  }

  function tradeChips(pi, chosen, side) {
    const G = game();
    const list = ownedBy(G, pi);
    if (!list.length) return '<p class="empty">No properties.</p>';
    return '<div class="chips">' + list.map(i => {
      const sq = SQUARES[i];
      const ok = tradeable(G, i);
      const color = sq.g ? GROUPS[sq.g].c : '#2b1d12';
      const note = !ok ? ' (has buildings)' : G.mort[i] ? ' (mortgaged)' : '';
      return `<button type="button" class="tchip" data-side="${side}" data-i="${i}" aria-pressed="${chosen.includes(i)}" ${ok ? '' : 'disabled'} style="--g:${color}">${esc(sq.name)}${note}</button>`;
    }).join('') + '</div>';
  }

  function renderTrade() {
    const G = game();
    const mine = G.players[G.turn];
    const them = G.players[draft.with];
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

  function proposeTrade() {
    draft.error = tradeProblem(game(), draft);
    if (draft.error) {
      renderTrade();
      return;
    }
    const { with: partner, give, get, giveCash, getCash } = draft;
    draft = null;
    closeAll();
    table.act({ a: 'trade', with: partner, give, get, giveCash, getCash });
  }

  /* Whoever is asked for a trade decides on this screen, or on their own device. */
  function showOffer() {
    const G = game();
    const offer = offerFor(G, table.seat());
    const now = offer ? offer.text : '';
    if (now === offered) return;
    offered = now;
    if (!offer) {
      if (!$('trade').hidden) closeAll();
      return;
    }
    const { from, with: partner, give, get, giveCash, getCash } = G.trade;
    const [mine, them] = [G.players[from], G.players[partner]];
    const gives = (player, squares, cash) => `<div><b>${esc(player.name)} gives</b>${esc(listOf(G, squares, cash))}</div>`;
    draft = null;
    $('tradeCard').innerHTML = `<h2 id="tradeTitle">${table.device ? esc(offer.title) : `Over to ${esc(them.name)}`}</h2>
      <p class="lead">${esc(mine.name)} is offering a trade. ${esc(them.name)}, check it and decide.</p>
      <div class="tsum">${gives(mine, give, giveCash)}${gives(them, get, getCash)}</div>
      <div class="btnrow"><button class="ghost" type="button" data-t="decline">Decline</button><button class="primary" type="button" data-t="accept">Accept trade</button></div>`;
    openOverlay('trade');
  }

  const TRADE_BUTTONS = {
    propose: proposeTrade,
    accept: () => answerTrade(true),
    decline: () => answerTrade(false),
    cancel() {
      draft = null;
      closeAll();
    }
  };

  function answerTrade(yes) {
    offered = '';
    closeAll();
    table.act({ a: 'tradeAnswer', yes });
  }

  /* ---------- rendering ---------- */

  function buildTokens() {
    const box = $('tokens');
    for (const key in tokenEls) delete tokenEls[key];
    box.innerHTML = '';
    for (const p of game().players) {
      const m = META[p.color];
      const el = document.createElement('div');
      el.className = 'tok';
      el.style.setProperty('--c', m.c);
      el.innerHTML = pawnHtml;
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
      el.classList.toggle('mine', pi === G.turn && !G.over);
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
        el.querySelector('.band').innerHTML = buildings(h);
      }
      const mortgaged = !!(G && G.mort[i]);
      el.classList.toggle('mort', mortgaged);
      const ownerText = owner >= 0 ? `, owned by ${G.players[owner].name}${mortgaged ? ', mortgaged' : ''}` : '';
      el.setAttribute('aria-label', sq.name + ownerText);
    });
  }

  function bidNote() {
    const A = game().auction;
    return A.leader >= 0 ? `<p>Highest bid <b>${fmt(A.bid)}</b> by ${esc(game().players[A.leader].name)}</p>` : '<p>No bids yet</p>';
  }

  function detailHtml() {
    const G = game();
    if (G.phase === 'auction' && G.auction) return deedHtml(deedOf(G, G.auction.sq), { short: true, note: bidNote() });
    if (G.card) return `<div class="cardbox ${G.card.deck}"><div class="hd">${G.card.deck === 'chance' ? 'Chance' : 'Treasure'}</div><p>${esc(G.card.text)}</p></div>`;
    if (!walking) stop = me().pos;
    return deedHtml(deedOf(G, stop), { short: true });
  }

  function renderDetail() {
    const html = detailHtml();
    if (html === shownDetail) return;
    shownDetail = html;
    $('detail').innerHTML = html;
  }

  function actionsHtml() {
    const G = game();
    if (G.over) return '<button class="act" data-act="results">See results</button>';
    if (table.busy() || G.phase === 'moving') return '';
    const acting = G.players[actor()];
    if (G.trade && table.device && G.trade.from === table.seat()) return '<span class="cpunote">Waiting for an answer</span><button class="act alt" data-act="tradeCancel">Cancel the offer</button>';
    if (acting.cpu) return `<span class="cpunote">${esc(asCpu(acting.name))} is playing</span>`;
    if (table.device && actor() !== table.seat()) return `<span class="cpunote">${esc(acting.name)} is playing</span>`;
    const p = me();
    if (G.phase === 'auction' && G.auction) {
      const A = G.auction;
      const { cash } = acting;
      return STEPS.map((step, k) => `<button class="act${k ? ' alt' : ''}" data-act="bid${step}" ${cash < A.bid + step ? 'disabled' : ''}>Bid ${fmt(A.bid + step)}</button>`).join('')
        + '<button class="act alt" data-act="auctionPass">Pass</button>';
    }
    const tradeBtn = alive(G).length > 1 ? '<button class="act alt" data-act="trade">Trade</button>' : '';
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
      const count = ownedBy(G, pi).length;
      let sub = `${count} ${count === 1 ? 'property' : 'properties'}`;
      if (p.out) sub = 'Bankrupt';
      else if (p.jail) sub += ', in jail';
      else if (p.rest) sub += ', resting';
      if (p.free.length && !p.out) sub += ', jail card';
      if (lastCash[pi] !== undefined && lastCash[pi] !== p.cash) {
        flashes[pi] = { dir: lastCash[pi] < p.cash ? ' up' : ' down', until: Date.now() + 900 };
      }
      const flash = flashes[pi] && flashes[pi].until > Date.now() ? flashes[pi].dir : '';
      const badge = badgeFor(p, table);
      const classes = ['player', pi === G.turn && !G.over ? 'on' : '', p.out ? 'gone' : ''].join(' ');
      return `<button type="button" class="${classes}" data-pi="${pi}" style="--c:${m.c}" aria-label="${esc(p.name)}, ${fmt(p.cash)}, ${sub}. Show cities">
        <span class="chip"></span><b class="pname">${esc(p.name)}</b>${badge ? `<span class="badge">${badge}</span>` : ''}<span class="info"><span class="cash${flash}">${fmt(p.cash)}</span><span class="sub">${sub}</span></span></button>`;
    }).join('');
    G.players.forEach((p, pi) => { lastCash[pi] = p.cash; });
  }

  function render() {
    const G = game();
    renderSquares();
    if (!G) {
      $('msg').textContent = 'Set up a game to begin.';
      $('acts').innerHTML = '';
      $('players').innerHTML = '';
      $('log').innerHTML = '';
      return;
    }
    $('msg').textContent = G.msg;
    $('center').classList.toggle('auction', G.phase === 'auction');
    renderDetail();
    $('acts').innerHTML = actionsHtml();
    const canRoll = !!$('acts').querySelector('[data-act=roll], [data-act=jailRoll]');
    dice.forEach(die => die.setReady(canRoll));
    renderPlayers();
    $('log').innerHTML = G.log.slice(0, 8).map(line => `<li>${esc(line)}</li>`).join('');
    renderTokens();
  }

  function tapDice() {
    const button = $('acts').querySelector('[data-act=roll], [data-act=jailRoll]');
    if (button) button.click();
  }

  /* ---------- overlays ---------- */

  const OVERLAYS = ['setup', 'rules', 'confirm', 'over', 'port', 'info', 'trade'];
  const overlays = createOverlays($, OVERLAYS);
  const openOverlay = id => {
    table.pause();
    overlays.open(id);
  };
  const anyOpen = overlays.anyOpen;

  function closeAll() {
    overlays.hideAll();
    table.resume();
  }

  function openSetup() {
    renderSetup();
    $('cancelSetup').hidden = !(game() && !game().over);
    openOverlay('setup');
  }

  function renderSetup() {
    const st = S.setup;
    $('countSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === st.count)));
    const active = st.players.slice(0, st.count);
    $('rows').innerHTML = colourRowsHtml(active, COLORS, META);
    $('rAuction').checked = S.rules.auctions;
    $('rPass').checked = S.rules.passStart;
    $('rRest').checked = S.rules.restSkips;
  }

  function openPortfolio(pi) {
    renderPortfolio(pi);
    openOverlay('port');
  }

  let openCities = -1;

  function renderPortfolio(pi) {
    const G = game();
    const p = G.players[pi];
    openCities = pi;
    const editable = canManage(G, pi) && mayAct();
    $('portTitle').textContent = `${p.name}'s cities`;
    let lead = `Cash ${fmt(p.cash)}. Worth ${fmt(netWorth(G, pi))} in total.`;
    if (p.free.length) lead += ` Holds ${p.free.length} get-out-of-jail ${p.free.length === 1 ? 'card' : 'cards'}.`;
    if (G.phase === 'debt' && pi === G.turn && G.debt) lead += ` Needs ${fmt(G.debt.amount)} to pay a debt.`;
    else if (editable) lead += ' Build on full sets, sell buildings for half their cost, or mortgage cities for half their price.';
    $('portLead').textContent = lead;
    const owned = ownedBy(G, pi);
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
        const rentNow = sq.t === 'utility' ? `${countOwned(G, pi, 'utility') === 2 ? 100 : 40} times the dice` : fmt(rentFor(G, i, 7));
        const buttons = !editable ? '' : `
          ${sq.t === 'city' ? `<button class="mini" data-m="build" data-i="${i}" ${canBuild(G, i) ? '' : 'disabled'}>${h === 4 ? 'Hotel' : 'House'} ${fmt(houseCost(i))}</button>
          <button class="mini alt" data-m="sellHouse" data-i="${i}" ${canSellHouse(G, i) ? '' : 'disabled'}>Sell building +${fmt(houseCost(i) / 2)}</button>` : ''}
          ${G.mort[i]
            ? `<button class="mini" data-m="unmortgage" data-i="${i}" ${canUnmortgage(G, i) ? '' : 'disabled'}>Unmortgage ${fmt(unmortgageCost(i))}</button>`
            : `<button class="mini alt" data-m="mortgage" data-i="${i}" ${canMortgage(G, i) ? '' : 'disabled'}>Mortgage +${fmt(sq.price / 2)}</button>`}`;
        return `<div class="prop"><span class="pn"><b>${esc(sq.name)}</b><small>${built}Rent ${rentNow}</small></span>${buttons}</div>`;
      }).join('');
      return `<div class="pgroup" style="--g:${color}"><div class="gh"><span>${label}</span><span>${sets[key].length} of ${total}</span></div>${rows}</div>`;
    }).join('');
  }

  function openInfo(i) {
    $('infoBody').innerHTML = deedHtml(deedOf(game(), i));
    openOverlay('info');
  }

  function showOver() {
    const G = game();
    const rows = (G.ranking || []).map(pi => {
      const p = G.players[pi];
      return { name: p.name, colour: META[p.color].c, note: p.out ? 'bankrupt' : fmt(netWorth(G, pi)) };
    });
    showResults(root, { title: `${rows[0].name} wins!`, colour: rows[0].colour, rows });
    openOverlay('over');
    moments.win(root.querySelector('.s-winner'), { colour: rows[0].colour });
  }

  /* ---------- saving ---------- */

  function save() {
    try {
      if (table.kind === 'here') localStorage.setItem(STORE_KEY, JSON.stringify({ ...S, game: table.whole }));
    } catch (e) {}
  }

  function isValid(data) {
    return data && data.setup && Array.isArray(data.setup.players) && data.rules;
  }

  /* ---------- events ---------- */

  function goHome() {
    ctx.home();
  }

  const LOCAL_ACTS = { mine: () => openPortfolio(game().turn), trade: openTrade, results: showOver };

  function runAction(a) {
    if (LOCAL_ACTS[a]) LOCAL_ACTS[a]();
    else table.act({ a });
  }

  function bindEvents() {
    $('homeBtn').addEventListener('click', goHome);
    $('acts').addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      sounds.wake();
      runAction(b.dataset.act);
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
      if (!b || b.disabled) return;
      table.act({ a: 'manage', action: b.dataset.m, i: +b.dataset.i });
    });
    $('closePort').addEventListener('click', closeAll);
    root.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', goHome));
    $('tradeCard').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.t) {
        TRADE_BUTTONS[b.dataset.t]();
        return;
      }
      if (!draft) return;
      if (b.dataset.partner !== undefined) {
        draft = { ...draft, with: +b.dataset.partner, get: [], getCash: 0, error: '' };
        renderTrade();
      } else if (b.dataset.side) {
        const list = draft[b.dataset.side];
        const i = +b.dataset.i;
        draft[b.dataset.side] = list.includes(i) ? list.filter(x => x !== i) : [...list, i];
        b.setAttribute('aria-pressed', String(draft[b.dataset.side].includes(i)));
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
      if (game()) closeAll(); else openSetup();
    });
    $('newBtn').addEventListener('click', () => {
      if (game() && !game().over) openOverlay('confirm'); else openSetup();
    });
    $('keepPlaying').addEventListener('click', closeAll);
    $('confirmNew').addEventListener('click', openSetup);
    $('countUp').addEventListener('click', () => {
      closeAll();
      table.edit(finishGame);
    });
    $('cancelSetup').addEventListener('click', closeAll);
    $('changePlayers').addEventListener('click', openSetup);
    $('rematch').addEventListener('click', () => startGame(game().players.map(p => ({ name: p.name, color: p.color, cpu: p.cpu }))));

    $('countSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      S.setup.count = +b.dataset.n;
      renderSetup();
      save();
    });
    bindSeats($('rows'), { players: () => S.setup.players, render: renderSetup, save });
    const ruleInputs = { rAuction: 'auctions', rPass: 'passStart', rRest: 'restSkips' };
    for (const id in ruleInputs) {
      $(id).addEventListener('change', e => {
        S.rules[ruleInputs[id]] = e.target.checked;
        save();
      });
    }
    $('setupForm').addEventListener('submit', e => {
      e.preventDefault();
      sounds.wake();
      startGame(seatedPlayers(S.setup));
    });

    document.addEventListener('keydown', e => {
      if (!ctx.active()) return;
      if (e.key === 'Escape') {
        if (!$('rules').hidden) $('closeRules').click();
        else if (!$('confirm').hidden || !$('port').hidden || !$('info').hidden || draft) TRADE_BUTTONS.cancel();
        return;
      }
      if (anyOpen() || !game()) return;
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
    table.attach({ play, show, expect, save });
    showDice([3, 4]);
    render();
    if (table.kind !== 'here') return;
    if (!goOn()) openSetup();
  }

  /* A saved game goes on, unless an older version saved it. */
  function goOn() {
    if (!S.game || !S.game.at) return false;
    table.restore(S.game);
    if (!S.game.over) table.resume();
    return true;
  }

  ctx.inspect = () => ({ S: { get game() { return game(); } }, render });
  ctx.boot = () => start({});
  ctx.resume = () => {
    render();
    if (game() && !anyOpen()) table.resume();
  };
}
