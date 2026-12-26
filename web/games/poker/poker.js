import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { potHtml } from '../shared/chipstack.js';
import { stdFace } from '../shared/deck.js';
import { colourOf } from '../shared/people.js';
import { chips } from '../shared/pots.js';
import { esc } from '../shared/util.js';
import { LEVEL_UP, engine, handsIn, potOf, smallBlind } from './engine.js';
import { bestFive, handName } from './rules.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Poker',
    min: 2,
    max: 6,
    defaultCpus: 3,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>This is <b>Texas Hold'em</b>, with play chips only (no real money). Everyone starts with the same chips. Set how many, and the blinds, under Game options.</li>
      <li>You get two secret cards. Five more are turned over for everyone: three (the flop), then one (the turn), then one (the river). Your hand is the best five of those seven.</li>
      <li>The two players after the dealer put in the small and big <b>blind</b>. They double every ${LEVEL_UP} hands.</li>
      <li>There is a round of betting before the flop and after each step. <b>Check</b> to stay in for nothing, <b>call</b> to match a bet, <b>raise</b> to ask for more, or <b>fold</b>.</li>
      <li>A raise must be at least as big as the last one. Out of chips? You're all in, and can win what you matched from each player.</li>
      <li>Hands, best first: straight flush, four of a kind, full house, flush, straight, three of a kind, two pairs, pair, high card. Equal hands split the pot.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'poker-v1', engine, renderCenter, seatInfo });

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
      return `<span class="slot${used ? ' used' : ''}">${id ? cardHtml(stdFace(id)) : ''}</span>`;
    }).join('');
    return `<div class="boardcards">${slots}</div>`;
  }

  function shownHtml(G) {
    const label = pi => (G.board.length >= 3 ? handName(bestFive([...G.hands[pi], ...G.board]).score) : '');
    return `<div class="shown">${G.shown.map(pi => `<figure class="${G.won && G.won[pi] ? 'won' : ''}" style="--c:${colourOf(G, pi)}"><span class="fanned">${G.hands[pi].map(id => cardHtml(stdFace(id))).join('')}</span><figcaption><b>${esc(G.players[pi].name)}</b> ${label(pi)}</figcaption></figure>`).join('')}</div>`;
  }

  function renderCenter(G) {
    const hands = handsIn(G) ? `Hand ${G.round} of ${handsIn(G)}` : `Hand ${G.round}`;
    const note = `${hands} \u00b7 blinds ${chips(smallBlind(G))} and ${chips(smallBlind(G) * 2)}`;
    if (G.shown.length) return `${boardHtml(G)}${shownHtml(G)}<p class="label">Pot ${chips(potOf(G))}</p>`;
    return `${boardHtml(G)}${potHtml(potOf(G), G.pile)}<p class="label">${note}</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
