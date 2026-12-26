import { createKit } from '../kit/kit.js';
import { esc } from '../shared/util.js';
import { dotsSvg } from '../shared/widgets.js';
import { boardFor, boxesText, engine } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Dots and Boxes',
    sides: true,
    min: 2,
    max: 4,
    defaultCpus: 1,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>Take turns drawing one line between two dots that sit next to each other.</li>
      <li>Draw the fourth side of a box and it is yours: it fills with your colour and you take another turn.</li>
      <li>Careful with the third side of a box: the next player can close it.</li>
      <li>When every box is taken, the player with the most boxes wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'dots-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    return { sub: boxesText(G.scores[pi]), count: 0, on: !G.over && G.turn === pi };
  }

  function renderCenter(G) {
    const tap = kit.canTap(G) ? act => `data-act="${esc(JSON.stringify(act))}"` : null;
    const left = G.board.boxes.filter(owner => owner < 0).length;
    return `<div class="dotsboard">${dotsSvg(boardFor(G), tap)}</div><p class="dotsnote">${boxesText(left)} left</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
