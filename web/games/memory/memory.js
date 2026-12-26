import { labelArt } from '../../app/labels.js';
import { labelColour } from '../../app/look.js';
import { GAMES } from '../../app/registry.js';
import { createKit } from '../kit/kit.js';
import { shake } from '../shared/pieces.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { youGrammar } from '../shared/wording.js';
import { engine, pairsText, triesText } from './engine.js';

const PICTURES = Object.keys(GAMES).filter(id => !['marbles', 'mahjong', 'memory'].includes(id));

export function mount(root, ctx) {
  const GAME = {
    title: 'Memory',
    sides: true,
    min: 1,
    max: 6,
    defaultCpus: 0,
    levels: true,
    options: engine.options,
    rules: `<ul>
      <li>Every picture is on the table twice. Turn over two cards.</li>
      <li>The same picture? The pair is yours and you go again. If not, they turn back and the next player goes.</li>
      <li>The most pairs win.</li>
      <li>Alone, find every pair in as few tries as you can. Khelo remembers your best on this device.</li>
    </ul>`
  };
  let kit = null;
  let shown = '';

  function seatInfo(G, seat) {
    return { sub: G.players.length === 1 ? triesText(G.tries) : pairsText(G.scores[seat]), count: 0, on: !G.over && G.turn === seat };
  }

  function build(box, G) {
    const cards = G.faces.map((_, i) => `<button type="button" class="mem" data-i="${i}" style="--k:${i}"><span class="memin"><span class="memback"><i></i></span><span class="memface"></span></span></button>`).join('');
    box.innerHTML = `<div class="sohead"><div class="sotext"></div></div><div class="memstage"><div class="memtable n${G.faces.length}">${cards}</div></div>`;
  }

  function headHtml(G) {
    if (G.players.length > 1) return `<span>${esc(youGrammar(G.msg))}</span>`;
    return `<b>${triesText(G.tries)}</b><span>${G.scores[0]} of ${pairsText(G.faces.length / 2)}</span>`;
  }

  function tap(event) {
    const card = event.target.closest('[data-i]');
    const G = ctx.table.game;
    if (!card || !G || G.over || kit.viewer() < 0) return;
    if (G.turn !== kit.viewer() || G.phase !== 'pick') {
      shake(card);
      return;
    }
    ctx.table.act({ a: 'flip', i: Number(card.dataset.i) });
  }

  function drawCard(card, G, i) {
    const face = G.faces[i];
    const owner = G.owner[i];
    const up = face >= 0;
    const id = PICTURES[face];
    if (up && card.dataset.face !== String(face)) {
      card.querySelector('.memface').className = `memface on-${labelColour(id)}`;
      card.querySelector('.memface').innerHTML = labelArt(id);
      card.dataset.face = face;
    }
    card.classList.toggle('up', up);
    card.classList.toggle('found', owner >= 0);
    card.style.setProperty('--c', owner >= 0 ? colourOf(G, owner) : 'var(--line)');
    card.setAttribute('aria-label', up ? GAMES[id].title : `Card ${i + 1}, face down`);
  }

  function drawCenter(box, G) {
    if (!G) {
      box.innerHTML = '';
      shown = '';
      return;
    }
    const key = `${G.started} ${G.faces.length}`;
    if (key !== shown || !box.querySelector('.memtable')) {
      shown = key;
      build(box, G);
    }
    box.querySelector('.sotext').innerHTML = headHtml(G);
    box.querySelectorAll('.mem').forEach((card, i) => drawCard(card, G, i));
  }

  root.getElementById('center').addEventListener('click', tap);
  kit = createKit(root, ctx, { GAME, STORE_KEY: 'memory-v1', engine, drawCenter, seatInfo });
  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
