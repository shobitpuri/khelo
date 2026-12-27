import { clockText, inTurns, isAlone, isTimed, pointsNow, pointsText } from './contest.js';
import { colourOf } from './people.js';
import { esc } from './util.js';
import { youGrammar } from './wording.js';

/*
 * What the middle of the table shows in a contest: my board while I play, who is next between turns,
 * and how far everybody is on the big screen or when I am done.
 */

const TICK_MS = 250;

export function createSolo({ table, kit, drawBoard }) {
  let mode = '';
  let stage = null;

  function clockHtml(G) {
    if (!G.timer) return '';
    return `${isTimed(G) ? kit().matchHtml(G.timer) : ''}<span class="soclock"></span>`;
  }

  function tick(box) {
    const G = table.game;
    const clock = box.querySelector('.soclock');
    if (!clock || !G || !G.timer) return;
    const left = Math.max(0, G.timer.until - table.clock()) / 1000;
    clock.textContent = clockText(isTimed(G) ? Math.ceil(left) : Math.max(0, G.timer.total - left));
  }

  function rowsHtml(G) {
    const order = G.players.map((_, seat) => seat).sort((a, b) => pointsNow(G, b) - pointsNow(G, a));
    return `<ol class="sorows" style="--n:${Math.max(3, G.players.length)}">${order.map(seat => {
      const shown = G.shown[seat] || { text: 'Not yet', part: 0 };
      const done = G.gains[seat] !== null;
      const note = done ? (G.cleared[seat] ? 'Finished!' : 'Stopped') : shown.text;
      return `<li style="--c:${colourOf(G, seat)};--part:${Math.min(1, shown.part).toFixed(3)}"><b>${esc(G.players[seat].name)}</b><span class="sobar"><i></i></span><small>${esc(note)}</small><strong>${pointsNow(G, seat)}</strong></li>`;
    }).join('')}</ol>`;
  }

  function readyHtml(G) {
    const best = Math.max(...G.gains.map(gain => gain ?? -1));
    const target = best >= 0 ? `Beat ${best}` : 'You go first';
    return `<div class="soready"><p>${esc(G.players[G.turn].name)}</p><b>${target}</b></div>`;
  }

  /* With one player the big screen shows their board: there is nobody to copy it. */
  const seatShown = G => (isAlone(G) ? 0 : table.kind === 'big' ? -1 : kit().viewer());

  function modeOf(G) {
    const me = seatShown(G);
    if (me < 0) return 'rows';
    if (G.phase === 'ready') return 'ready';
    if (G.phase === 'play' && G.boards[me] && G.gains[me] === null) return `board ${G.started} ${G.round} ${me}`;
    if (isAlone(G) && G.boards[me]) return `board ${G.started} ${G.round} ${me}`;
    return 'rows';
  }

  function drawHead(box, G) {
    const me = seatShown(G);
    const shown = mode.startsWith('board') && G.shown[me];
    const head = box.querySelector('.sohead');
    const text = shown ? `<b>${pointsText(shown.points)}</b><span>${esc(shown.text)}</span>` : '';
    const key = `${G.timer ? G.timer.until : ''}|${G.phase}`;
    head.querySelector('.sotext').innerHTML = text;
    if (head.dataset.key === key) return;
    head.dataset.key = key;
    head.querySelector('.sotime').innerHTML = G.phase === 'play' ? clockHtml(G) : '';
  }

  return function drawCenter(box, G) {
    if (!G) {
      box.innerHTML = '';
      mode = '';
      return;
    }
    const next = modeOf(G);
    if (next !== mode || !stage || !stage.isConnected) {
      mode = next;
      box.innerHTML = `<div class="sohead"><div class="sotext"></div><div class="sotime"></div></div><div class="sostage ${mode.split(' ')[0]}"></div>`;
      stage = box.querySelector('.sostage');
      clearInterval(box.ticking);
      box.ticking = setInterval(() => tick(box), TICK_MS);
    }
    drawHead(box, G);
    tick(box);
    if (mode === 'rows') stage.innerHTML = youGrammar(rowsHtml(G));
    else if (mode === 'ready') stage.innerHTML = readyHtml(G);
    else drawBoard(stage, G.boards[seatShown(G)], G);
  };
}

export function contestSeat(G, seat) {
  const playing = G.phase === 'play' && G.gains[seat] === null;
  return { sub: pointsText(pointsNow(G, seat)), count: 0, on: !G.over && (inTurns(G) ? G.turn === seat : playing), tag: '' };
}

export const contestRules = (points, alone = 'There is no time limit.', together = 'until the match burns out') => `<h3>Points</h3><ul>${points.map(line => `<li>${line}</li>`).join('')}</ul>
  <h3>Alone</h3><ul><li>${alone} Khelo remembers your best result on this device.</li></ul>
  <h3>Together</h3><ul><li>On your own devices everyone plays the same challenge at the same time, ${together}.</li><li>On one screen you take turns, each with a fresh challenge.</li><li>The most points after the last round win.</li></ul>`;
