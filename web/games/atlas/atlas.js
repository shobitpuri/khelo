import { createKit } from '../kit/kit.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { engine, hearts, placesText } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Atlas',
    sides: true,
    min: 2,
    max: 8,
    defaultCpus: 2,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>The first player names a place starting with the letter shown. Countries, Indian states and cities, and big world cities all count.</li>
      <li>Each next place must start with the <b>last letter</b> of the place before it. Delhi is followed by an I: India, Indore, Istanbul…</li>
      <li>No place can be used twice in a game.</li>
      <li>Run out of time or give up and you lose a life. Lose them all and you are out.</li>
      <li>The last player still in wins. Each place you name scores a point for the podium.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'atlas-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    return { sub: `${hearts(G, pi)} · ${placesText(G.points[pi])}`, count: 0, on: !G.over && G.turn === pi, out: !G.lives[pi] };
  }

  function renderCenter(G) {
    const recent = G.chain.slice(-8).map((link, k, list) => {
      const last = k === list.length - 1 ? ' last' : '';
      return `<span class="atlink${last}" style="--c:${colourOf(G, link.pi)}">${esc(link.name)}</span>`;
    }).join('');
    const timer = G.over ? '' : kit.matchHtml(G.timer);
    return `<div class="atletter"><small>Next place starts with</small><b>${G.letter.toUpperCase()}</b></div>${timer}
      <div class="atchain">${recent || '<span class="atempty">No places yet</span>'}</div>
      <p class="atcount">${placesText(G.chain.length)} named</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
