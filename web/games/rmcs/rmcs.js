import { createKit } from '../kit/kit.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { engine, pointsText, rounds, shownRole } from './engine.js';

export function mount(root, ctx) {
  const GAME = {
    title: 'Raja Mantri Chor Sipahi',
    min: 4,
    max: 4,
    defaultCpus: 3,
    levels: false,
    options: engine.options,
    rules: `<ul>
      <li>Each round the four chits are shuffled and everyone secretly gets one: <b>Raja</b> 1000, <b>Mantri</b> 800, <b>Sipahi</b> 500 and <b>Chor</b> 0.</li>
      <li>The Raja shows their chit and calls: “Mantri, find the Chor!” The Mantri shows theirs too.</li>
      <li>The Mantri picks one of the other two players. Catch the Chor and the points stay as they are.</li>
      <li>Pick the Sipahi by mistake and the Mantri and Chor swap: the Chor gets 800 and the Mantri gets nothing.</li>
      <li>Highest total after the last round wins.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'rmcs-v1', engine, renderCenter, seatInfo });

  function seatInfo(G, pi) {
    const role = shownRole(G, pi, -1);
    return { sub: pointsText(G.totals[pi]), tag: role ? role.name : '', count: 0, on: !G.over && G.phase === 'guess' && G.turn === pi };
  }

  function renderCenter(G) {
    const me = kit.viewer();
    const chits = G.players.map((p, pi) => {
      const role = shownRole(G, pi, me);
      const suspect = G.phase === 'guess' && !role && G.suspects.includes(pi);
      const picked = G.phase === 'result' && G.pick === pi ? (G.caught ? ' caught' : ' wrong') : '';
      const earned = G.phase === 'result' ? `<em>+${G.earned[pi]}</em>` : '';
      const face = role
        ? `<span class="chit up" style="--rc:${role.color}"><i>${role.icon}</i><b>${role.name}</b>${earned}</span>`
        : `<span class="chit${suspect ? ' suspect' : ''}"><i>?</i></span>`;
      return `<div class="chitseat${picked}" style="--c:${colourOf(G, pi)}">${face}<small>${esc(p.name)}</small></div>`;
    }).join('');
    return `<div class="chits" data-phase="${G.phase}">${chits}</div><p class="rmround">Round ${G.round} of ${rounds(G)}</p>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
