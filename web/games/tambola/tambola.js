import { createKit } from '../kit/kit.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { CALLS, PRIZES, engine, prizesIn } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Tambola',
    sides: true,
    min: 2,
    max: 12,
    defaultCpus: 3,
    levels: false,
    options: engine.options,
    rules: `<ul>
      <li>Everyone gets a ticket with 15 numbers in 3 rows. Numbers 1 to 90 are called one at a time.</li>
      <li>Tap a called number on your ticket to mark it.</li>
      <li>Claim a prize as soon as you have it. The small ticket on each button shows the numbers it needs, and they turn red as you mark them.</li>
      <li>Each prize goes to the first correct claim. Claim too early and you get a big <b>BOGEY!</b> in front of everyone.</li>
      <li>The game ends with the last Full House.</li>
    </ul><h3>The prizes</h3><ul>${PRIZES.map(({ label, text }) => `<li><b>${label}</b>: ${text}.</li>`).join('')}</ul>
    <p>Pick the ones you like under Game options.</p>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'tambola-v1', engine, renderCenter, seatInfo });

  let shownBall = 0;

  function seatInfo(G, pi) {
    const prizes = prizesIn(G).filter(p => G.won[p.key] === pi).map(p => p.short || p.label);
    const left = G.tickets[pi].filter(n => n && !G.marked[pi].includes(n)).length;
    const won = prizes.length > 1 ? `${prizes.length} prizes` : prizes[0];
    return { sub: won || `${left} to go`, count: 0, on: false };
  }

  function renderCenter(G) {
    const last = G.called[G.called.length - 1];
    const phrase = last ? CALLS[last] || `Number ${last}` : 'Get ready';
    const nums = Array.from({ length: 90 }, (_, k) => {
      const n = k + 1;
      const on = G.called.includes(n);
      return `<span class="${on ? 'on' : ''}${n === last ? ' last' : ''}">${n}</span>`;
    }).join('');
    const prizes = prizesIn(G).map(p => {
      const who = G.won[p.key];
      const own = kit.viewer() >= 0;
      const label = own ? p.short || p.label : p.label;
      if (who === undefined) return `<span>${label}</span>`;
      return `<span class="won" style="--c:${colourOf(G, who)}">${label}${own ? '' : `: ${esc(G.players[who].name)}`}</span>`;
    }).join('');
    const fresh = last && last !== shownBall;
    shownBall = last;
    return `<div class="callrow"><div class="ball${fresh ? ' fresh' : ''}">${last || '?'}</div><p class="phrase"><small>${G.called.length} of 90 called</small>${esc(phrase)}</p></div>
      <div class="prizes${kit.viewer() >= 0 ? ' own' : ''}">${prizes}</div><div class="nums">${nums}</div>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
