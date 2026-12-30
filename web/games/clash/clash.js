import { deckHtml, pileHtml } from '../shared/cards.js';
import { createKit } from '../kit/kit.js';
import { isDone, placeOf } from '../shared/playon.js';
import { COLOURS, COLOUR_NAMES, clashFace, engine } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Colour Clash',
    min: 2,
    max: 8,
    defaultCpus: 3,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>Everyone gets 7 cards. Play one card that matches the top card's <b>colour</b>, or its <b>number or symbol</b>.</li>
      <li><b>Skip Ø</b>: the next player misses a turn. <b>Reverse ⇄</b>: play changes direction (with two players it works like Skip).</li>
      <li><b>+2</b>: the next player draws two cards and misses their turn.</li>
      <li><b>Wild ★</b>: play it on anything and choose the colour. <b>Wild +4</b>: choose the colour, and the next player draws four and misses their turn.</li>
      <li>Can't or don't want to play? Draw a card. If it fits, you can play it straight away.</li>
      <li>When you're about to have one card left, tap <b>Last card!</b> (that's the famous call). Forget, and anyone who taps <b>Catch</b> before the next player moves makes you draw 2 (or 4, or nothing: it's a house rule you pick before the game).</li>
      <li>First to empty their hand wins. The others play on for 2nd and 3rd place, unless you switch that off.</li>
    </ul>`
  };
  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    return { sub: placeOf(G, pi) || (count === 1 ? 'Last card!' : `${count} cards`), count, on: !G.over && G.turn === pi, out: isDone(G, pi) };
  }

  function renderCenter(G) {
    const turns = `<svg class="dir${G.dir === 1 ? '' : ' back'}" viewBox="0 0 40 40" role="img" aria-label="Play goes ${G.dir === 1 ? 'clockwise' : 'anticlockwise'}"><path d="M8 20a12 12 0 1 1 4 9" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M3 15l5 6 6-5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return `<div class="pile">
      <span class="deck">${deckHtml(G.deck.length, 'big')}<span class="count">${G.deck.length} left</span></span>
      <span class="top">${pileHtml(G.discard.map(clashFace), 'big')}<span class="now" style="--now:${COLOURS[G.color]};--on:${G.color === 'Y' ? 'var(--piece-ink)' : 'var(--piece-paper)'}">${COLOUR_NAMES[G.color]}</span></span>
      ${turns}
    </div>`;
  }

  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'clash-v1', engine, renderCenter, seatInfo });

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
