import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { stdFace } from '../shared/deck.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { engine, teamCount, teamName, teamOf, teamScore } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Seep',
    min: 2,
    max: 4,
    counts: [2, 4],
    defaultCpus: 3,
    levels: true,
    rules: `<ul>
      <li>Two players, or four in two teams (partners sit opposite). Cards count A = 1, numbers as shown, J = 11, Q = 12, K = 13.</li>
      <li><b>Bid:</b> the first player looks at 4 cards and bids 9 to 13 with a card they hold. Their first move must use that value.</li>
      <li>On your turn play one card to <b>capture</b> floor cards that add up to its value (and any house of that value), to <b>build a house</b> worth 9 to 13 (you must keep a card of that value to capture it later), to <b>add to a house</b>, or just <b>throw</b> it on the floor.</li>
      <li>Two houses of the same value join into a fixed house that can't be raised any more.</li>
      <li><b>Seep!</b> Capturing everything on the floor scores 50 (not on the very last play).</li>
      <li>Points: every spade is worth its value, the other three aces 1 each, and the 10 of diamonds 6. That's 100 in all. Cards left at the end go to the last side to capture. Most points wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'seep-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    const count = G.hands[pi].length;
    const team = G.players.length === 4 ? `Team\u00a0${teamOf(G, pi) + 1} · ` : '';
    return { sub: `${team}${count}\u00a0cards`, count, on: !G.over && G.turn === pi };
  }

  function renderCenter(G) {
    if (G.phase === 'bid') return `<p class="bid">${esc(G.players[0].name)} is choosing a bid</p><div class="row">${[0, 1, 2, 3].map(() => cardHtml(null, 'big')).join('')}</div>`;
    const floor = G.floor.map(item => {
      if (item.kind === 'card') return cardHtml(stdFace(item.id), 'big');
      const owner = G.players[item.owner].name;
      return `<span class="house" style="--c:${colourOf(G, item.owner)}"><span class="stack">${item.cards.slice(0, 4).map(id => cardHtml(stdFace(id))).join('')}</span><small>House of ${item.value}${item.fixed ? ' (fixed)' : ''} · ${esc(owner)}</small></span>`;
    }).join('');
    const scores = Array.from({ length: teamCount() }, (_, team) => `<span>${esc(teamName(G, team))}: ${teamScore(G, team)}</span>`).join('');
    const bid = G.plays === 0 ? `<p class="bid">Bid: ${G.bid}</p>` : '';
    return `${bid}<div class="floor">${floor || '<p class="label">The floor is empty</p>'}</div><div class="score">${scores}</div><p class="label">${G.deck.length ? `${G.deck.length} cards still to deal` : 'Last cards'}</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
