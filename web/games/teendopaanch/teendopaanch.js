import { createKit } from '../kit/kit.js';
import { cardHtml } from '../shared/cards.js';
import { SUIT_SYMBOL, stdFace } from '../shared/deck.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { dealsIn, engine, quota, suitName } from './engine.js';
import { trickWinner } from './rules.js';

const nameOf = (G, pi) => G.players[pi].name;
const cards = count => `${count} ${count === 1 ? 'card' : 'cards'}`;

export function mount(root, ctx) {
  const GAME = {
    title: 'Teen Do Paanch',
    min: 3,
    max: 3,
    defaultCpus: 2,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>Three players and 30 cards: 8 to Ace in every suit, plus the 7 of hearts and the 7 of spades. Aces are high.</li>
      <li>The dealer needs <b>2</b> tricks, the player who goes first needs <b>5</b>, and the other needs <b>3</b>. The deal moves on each time.</li>
      <li>Whoever needs 5 picks the <b>trump</b> suit after seeing only five cards, and leads.</li>
      <li>Follow the suit that was led if you can. If you can't, play anything. The highest trump wins the trick, or else the highest card of the suit led.</li>
      <li><b>Debts:</b> win more than you needed and, in the next deal, you take that many cards unseen from whoever fell short. For each one, give back a card of your choice. Keep at least two cards of that suit, and never return the card you just took.</li>
      <li>Every trick is worth a point. Most points after the last deal wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'teendopaanch-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    return { sub: `${G.won[pi]} of ${quota(G, pi)} tricks`, count: G.hands[pi].length, on: !G.over && !G.pending && G.phase !== 'tally' && G.turn === pi };
  }

  function trickHtml(G) {
    const best = G.trick.length ? trickWinner(G.trick, G.trump) : null;
    return G.trick.map(card => `<figure class="${card === best ? 'top' : ''}" style="--c:${colourOf(G, card.pi)}">${cardHtml(stdFace(card.id), 'big')}<figcaption>${esc(nameOf(G, card.pi))}</figcaption></figure>`).join('');
  }

  function debtText(extra) {
    if (extra > 0) return `Takes ${cards(extra)}`;
    return extra < 0 ? `Owes ${cards(-extra)}` : 'Made it';
  }

  function tallyHtml(G) {
    const rows = G.players.map((player, pi) => `<tr style="--c:${colourOf(G, pi)}"><th scope="row">${esc(player.name)}</th><td>${G.won[pi]} of ${quota(G, pi)}</td><td>${debtText(G.extra[pi])}</td><td>${G.points[pi]}</td></tr>`).join('');
    return `<table class="tally"><thead><tr><th scope="col">Player</th><th scope="col">Tricks</th><th scope="col">Next deal</th><th scope="col">Points</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function middleHtml(G) {
    if (G.phase === 'tally') return tallyHtml(G);
    if (G.phase === 'trump') return `<p class="suit">${esc(nameOf(G, G.turn))} picks trump</p>`;
    if (G.phase !== 'play') {
      const { from, to } = G.debts[0];
      return `<p class="suit">${esc(nameOf(G, to))} ${G.phase === 'take' ? 'takes a card from' : 'gives a card to'} ${esc(nameOf(G, from))}</p>`;
    }
    return `<div class="trick">${trickHtml(G)}</div>`;
  }

  function renderCenter(G) {
    const trump = G.trump ? `<p class="trump"><i class="${G.trump}">${SUIT_SYMBOL[G.trump]}</i> ${suitName(G.trump)} are trump</p>` : '';
    return `${trump}${middleHtml(G)}<p class="label">Deal ${G.deal} of ${dealsIn(G)}</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
