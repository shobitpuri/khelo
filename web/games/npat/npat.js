import { createKit } from '../kit/kit.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { isKnown } from './answers.js';
import { categoriesOf, engine, filledCount, isStruck, pointsText, roundTotal, rounds, votesFor } from './engine.js';
import { fits } from './rules.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Name Place Animal Thing',
    sides: true,
    min: 2,
    max: 8,
    defaultCpus: 2,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>Each round a letter is drawn. Write a <b>Name</b>, a <b>Place</b>, an <b>Animal</b> and a <b>Thing</b> starting with it.</li>
      <li>Filled every box? Press <b>Stop!</b> Everyone else gets five more seconds, then pens down.</li>
      <li>An answer nobody else wrote scores 10. An answer someone else also wrote scores 5. Blank or wrong letter scores 0.</li>
      <li>After each round, players can challenge an answer they think is made up. If most of the other players agree, it scores 0. On one screen against the computer, your answers are taken on trust.</li>
      <li>Most points after the last letter wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'npat-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    if (G.phase === 'review') return { sub: `${pointsText(G.totals[pi] + roundTotal(G, pi))} (+${roundTotal(G, pi)})`, count: 0, on: false, tag: G.ready[pi] && !G.players[pi].cpu ? 'Ready' : '' };
    const filled = G.players[pi].cpu ? 0 : filledCount(G, pi);
    const progress = G.players[pi].cpu ? 'writing…' : `${filled} of ${categoriesOf(G).length}`;
    return { sub: G.round > 1 ? `${progress} · ${G.totals[pi]}` : progress, count: 0, on: G.stopper === pi };
  }

  function writeCenter(G) {
    const chips = categoriesOf(G).map(c => `<span>${c.label}</span>`).join('');
    const stopped = G.phase === 'stopping' ? `<p class="npstop">STOP! called by ${esc(G.players[G.stopper].name)}</p>` : '';
    return `<div class="npletter"><b>${G.letter}</b></div>
      ${kit.matchHtml(G.timer)}
      ${stopped}<div class="npcats">${chips}</div><p class="npround">Round ${G.round} of ${rounds(G)}</p>`;
  }

  function reviewCenter(G) {
    const cats = categoriesOf(G);
    const head = `<tr><th></th>${cats.map(c => `<th>${c.label}</th>`).join('')}<th>Round</th></tr>`;
    const rows = G.players.map((p, pi) => {
      const cells = cats.map(c => {
        const text = G.answers[pi][c.key] || '';
        const points = G.scores[pi][c.key];
        const struck = isStruck(G, pi, c.key);
        const unknown = fits(text, G.letter) && !isKnown(c.key, G.letter, text);
        const classes = [struck ? 'struck' : '', points === 10 ? 'ten' : points === 5 ? 'five' : 'zero'].join(' ');
        const votes = votesFor(G, pi, c.key).length;
        return `<td class="${classes}"><span>${esc(text) || '—'}${unknown ? '<sup title="Not in our word list">?</sup>' : ''}</span><em>${points}${votes ? ` · ✋${votes}` : ''}</em></td>`;
      }).join('');
      return `<tr><th style="--c:${colourOf(G, pi)}">${esc(p.name)}</th>${cells}<td class="sum">+${roundTotal(G, pi)}</td></tr>`;
    }).join('');
    return `<div class="npreview"><p class="nphead">Letter <b>${G.letter}</b> · round ${G.round} of ${rounds(G)}</p><div class="npscroll"><table>${head}${rows}</table></div></div>`;
  }

  function renderCenter(G) {
    return G.phase === 'review' ? reviewCenter(G) : writeCenter(G);
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
