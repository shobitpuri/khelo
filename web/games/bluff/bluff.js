import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { stdFace } from '../shared/deck.js';
import { isDone, placeOf } from '../shared/playon.js';
import { esc } from '../shared/util.js';
import { claimText, engine, rankWord } from './engine.js';

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

export function mount(root, ctx) {
  const GAME = {
    title: 'Bluff',
    min: 2,
    max: 6,
    defaultCpus: 3,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>All the cards are dealt out. The first player puts 1 to 4 cards face down and says what rank they are, for example "three Kings".</li>
      <li>Going round, each player either adds 1 to 4 cards that they <b>say</b> are the same rank, or passes. They can lie.</li>
      <li>After every play there are a few seconds (8 unless you change it) when <b>anyone</b> can call <b>Bluff!</b> The cards are turned over. If any of them isn't the rank that was said, the liar picks up the whole pile. If they were honest, the caller picks it up.</li>
      <li>Whoever wins a bluff call starts a new pile with any rank. If everyone else passes, the pile is cleared away and the last player to play starts again.</li>
      <li>First to get rid of all their cards, without being caught on their last play, wins. The others play on for 2nd and 3rd place, unless you switch that off.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'bluff-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    return { sub: placeOf(G, pi) || (count ? `${count} cards` : 'Out of cards'), count, on: !G.over && G.turn === pi && !G.timer, out: isDone(G, pi) };
  }

  let revealed = '';

  function renderCenter(G) {
    const parts = [];
    if (G.reveal) {
      parts.push(`<p class="label">Turned over: ${G.reveal.liar ? 'a bluff!' : 'all true'}</p><div class="reveal${revealed === G.reveal.ids.join() ? '' : ' new'}">${G.reveal.ids.map(id => cardHtml(stdFace(id))).join('')}</div>`);
    }
    revealed = G.reveal ? G.reveal.ids.join() : '';
    const heap = Array.from({ length: Math.min(G.pile.length, 6) }, (_, k) => `<span style="--turn:${(k * 37) % 30 - 15}deg">${cardHtml(null)}</span>`).join('');
    parts.push(`<div class="pilebox"><div class="heap">${heap}</div><p class="label">${G.pile.length} cards in the pile</p></div>`);
    if (G.claim && G.last) {
      parts.push(`<p class="claim"><small>${esc(G.players[G.last.pi].name)} says</small>${capital(claimText(G.last.n, G.claim))}</p>`);
    } else if (G.claim) {
      parts.push(`<p class="claim"><small>Pile of</small>${rankWord(G.claim, 2)}</p>`);
    } else {
      parts.push(`<p class="claim"><small>New pile</small>${esc(G.players[G.turn].name)} picks the rank</p>`);
    }
    if (G.timer) parts.push(kit.matchHtml(G.timer));
    return parts.join('');
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
