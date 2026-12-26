import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { potHtml } from '../shared/chipstack.js';
import { stdFace } from '../shared/deck.js';
import { colourOf } from '../shared/people.js';
import { chips } from '../shared/pots.js';
import { esc } from '../shared/util.js';
import { engine, handsIn, potOf } from './engine.js';
import { handName, scoreHand } from './rules.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Teen Patti',
    min: 2,
    max: 6,
    defaultCpus: 3,
    levels: true,
    options: engine.options,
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
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'teenpatti-v1', engine, renderCenter, seatInfo });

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
    return `<div class="shown">${G.shown.map(pi => `<figure class="${G.won[pi] ? 'won' : ''}" style="--c:${colourOf(G, pi)}"><span class="fanned">${G.hands[pi].map(id => cardHtml(stdFace(id))).join('')}</span><figcaption><b>${esc(G.players[pi].name)}</b> ${handName(scoreHand(G.hands[pi]))}</figcaption></figure>`).join('')}</div>`;
  }

  function renderCenter(G) {
    const hands = handsIn(G) ? `Hand ${G.round} of ${handsIn(G)}` : `Hand ${G.round}`;
    const pot = potHtml(potOf(G), G.pile);
    if (G.phase === 'reveal' && G.shown.length) return `${shownHtml(G)}<p class="label">Pot ${chips(potOf(G))} \u00b7 ${hands}</p>`;
    return `${pot}<p class="stakes"><span>Blind <b>${chips(G.stake)}</b></span><span>Seen <b>${chips(G.stake * 2)}</b></span></p><p class="label">${hands}</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
