import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { SUIT_NAME, SUIT_SYMBOL, stdFace } from '../shared/deck.js';
import { colourOf } from '../shared/people.js';
import { esc, ordinal } from '../shared/util.js';
import { engine, highestOfSuit, ledSuit } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Donkey',
    min: 3,
    max: 6,
    defaultCpus: 3,
    levels: true,
    rules: `<ul>
      <li>All the cards are dealt. Whoever has the <b>Ace of spades</b> leads it to start.</li>
      <li>Everyone must play a card of the suit that was led, if they have one. Aces are high.</li>
      <li>If everyone follows suit, the cards are thrown away and the highest card leads the next round.</li>
      <li>If you can't follow suit, play any card: a <b>cut</b>. The round stops at once, and whoever played the highest card of the led suit <b>picks up every card</b> in the round, then leads next.</li>
      <li>Get rid of all your cards and you're safe. The last player left holding cards is the <b>Donkey</b>!</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'donkey-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    const safe = G.out.includes(pi);
    return { sub: safe ? `Safe (${ordinal(G.out.indexOf(pi) + 1)})` : `${count} cards`, count, on: !G.over && !G.pending && G.turn === pi, out: safe };
  }

  function renderCenter(G) {
    const cards = G.trick.length ? G.trick : [];
    const top = G.trick.length ? highestOfSuit(G) : null;
    const items = cards.map(t => `<figure class="${t.cut ? 'cut' : top && t === top ? 'top' : ''}" style="--c:${colourOf(G, t.pi)}">${cardHtml(stdFace(t.id), 'big')}<figcaption>${esc(G.players[t.pi].name)}</figcaption></figure>`).join('');
    const suit = ledSuit(G);
    const head = suit ? `<p class="suit">${SUIT_SYMBOL[suit]} ${SUIT_NAME[suit]} led</p>` : `<p class="suit">${esc(G.players[G.turn].name)} leads</p>`;
    return `${head}<div class="trick">${items || '<p class="label">Waiting for the lead</p>'}</div>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
