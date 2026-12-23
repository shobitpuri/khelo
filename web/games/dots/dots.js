import { createKit } from '../kit/kit.js';
import { dotsSvg } from '../shared/widgets.js';
import { chooseLine, drawLine, isFinished, isOpen, newBoard } from './rules.js';

export function mount(root, ctx) {
  const online = ctx.online || { active: false, changed() {}, event() {} };
  const STORE_KEY = 'dots-v1' + (online.mirror ? '-mirror' : online.active ? '-online' : '');
  const GAME = {
    title: 'Dots and Boxes',
    logo: '<svg viewBox="0 0 40 40" width="38" height="38"><rect x="2" y="2" width="36" height="36" rx="8" fill="#fffaf0"/><rect x="9" y="9" width="11" height="11" rx="2" fill="#e03a3e"/><path d="M8 8h12v12M20 8h12M8 20v12h12M32 8v12" stroke="#2b1d12" stroke-width="2.4" stroke-linecap="round" fill="none"/><g fill="#2b1d12"><circle cx="8" cy="8" r="2.4"/><circle cx="20" cy="8" r="2.4"/><circle cx="32" cy="8" r="2.4"/><circle cx="8" cy="20" r="2.4"/><circle cx="20" cy="20" r="2.4"/><circle cx="32" cy="20" r="2.4"/><circle cx="8" cy="32" r="2.4"/><circle cx="20" cy="32" r="2.4"/><circle cx="32" cy="32" r="2.4"/></g></svg>',
    lead: 'Take turns joining two dots. Close a box to claim it and go again.',
    min: 2,
    max: 4,
    defaultCpus: 1,
    levels: true,
    hotseat: true,
    cpuLabel: 'Computer players',
    note: 'Share this screen with family, play the computer, or both. In big picture mode everyone draws lines on their phone.',
    startLabel: 'Start',
    options: [{ key: 'size', label: 'Board size', sub: 'Boxes across', choices: [['3 × 3', 3], ['4 × 4', 4], ['5 × 5', 5]], value: 4 }],
    rules: `<ul>
      <li>Take turns drawing one line between two dots that sit next to each other.</li>
      <li>Draw the fourth side of a box and it is yours: it fills with your colour and you take another turn.</li>
      <li>Careful with the third side of a box: the next player can close it.</li>
      <li>When every box is taken, the player with the most boxes wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, cpuDelay });
  const { colorOf, esc, finish, game, randomInt, render, save, say, sfx, winsText } = kit;

  const pick = list => list[randomInt(list.length)];
  const boxesText = n => (n === 1 ? '1 box' : `${n} boxes`);

  /* ---------- rules ---------- */

  function setupGame(G) {
    const size = (G.rules && G.rules.size) || 4;
    G.board = newBoard(size, size);
    G.scores = G.players.map(() => 0);
    G.turn = 0;
    G.last = null;
    G.chain = 0;
    say(`${G.players[0].name} draws first.`);
    sfx.deal();
  }

  function line(G, pi, d, i) {
    if (G.over || pi !== G.turn || !isOpen(G.board, d, i)) return;
    const player = G.players[pi];
    const taken = drawLine(G.board, d, i, pi).length;
    G.last = { d, i };
    if (!taken) {
      G.chain = 0;
      G.turn = (pi + 1) % G.players.length;
      say(`${G.players[G.turn].name}'s turn.`);
      sfx.card();
      render();
      save();
      return;
    }
    G.scores[pi] += taken;
    G.chain += taken;
    sfx.good();
    if (G.chain >= 3) online.event({ big: `${G.chain} BOXES`, text: `${player.name} is on a run`, color: colorOf(pi), ids: [player.id] });
    if (isFinished(G.board)) {
      endGame(G);
      return;
    }
    say(`${player.name} takes ${boxesText(taken)}. Another line!`);
    render();
    save();
  }

  function endGame(G) {
    const order = G.players.map((p, pi) => pi).sort((a, b) => G.scores[b] - G.scores[a]);
    const top = G.scores[order[0]];
    const tied = order.filter(pi => G.scores[pi] === top);
    if (tied.length > 1) say(`It's a tie at ${boxesText(top)}!`);
    else say(`${G.players[order[0]].name} wins with ${boxesText(top)}.`);
    const title = tied.length > 1 ? 'A tie!' : winsText(G.players[order[0]].name);
    finish(order, title, pi => boxesText(G.scores[pi]));
  }

  /* ---------- computer players ---------- */

  function cpuTurn(G) {
    if (G.over) return -1;
    return G.players[G.turn].cpu ? G.turn : -1;
  }

  function cpuDelay(G) {
    return G.chain ? 420 : 650 + randomInt(450);
  }

  function cpuPlay(G, pi) {
    const choice = chooseLine(G.board, G.level, pick);
    line(G, pi, choice.d, choice.i);
  }

  /* ---------- views ---------- */

  function boardFor(G) {
    return {
      ...G.board,
      colors: G.players.map((p, pi) => colorOf(pi)),
      initials: G.players.map(p => p.name.trim().charAt(0).toUpperCase()),
      last: G.last
    };
  }

  function seatInfo(G, pi) {
    return { sub: boxesText(G.scores[pi]), count: 0, on: !G.over && G.turn === pi };
  }

  function renderCenter(G) {
    const canTap = !online.active && !G.over && !G.players[G.turn].cpu;
    const tap = canTap ? act => `data-act="${esc(JSON.stringify(act))}"` : null;
    const left = G.board.boxes.filter(owner => owner < 0).length;
    return `<div class="dotsboard">${dotsSvg(boardFor(G), tap)}</div><p class="dotsnote">${boxesText(left)} left</p>`;
  }

  function phoneView(pi) {
    const G = game();
    const live = !G.over && G.turn === pi;
    return {
      me: { name: G.players[pi].name, color: colorOf(pi), sub: boxesText(G.scores[pi]) },
      turn: live,
      status: G.msg,
      prompt: live ? (G.chain ? 'You closed a box. Draw again!' : 'Tap between two dots') : '',
      board: { kind: 'dots', ...boardFor(G), live, onTable: true, public: true },
      buttons: []
    };
  }

  function phoneAct(pi, action) {
    const G = game();
    if (G && action.a === 'line') line(G, pi, action.d, action.i);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.render();
}
