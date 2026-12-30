import { createKit } from '../kit/kit.js';
import { colourOf } from '../shared/people.js';
import { esc } from '../shared/util.js';
import { pawnArt } from './art.js';
import { engine, isTyped, pointsText, readyCount, readyNeeded, rounds, votesFor } from './engine.js';

export function mount(root, ctx) {
  const { table } = ctx;
  const GAME = {
    title: 'Imposter',
    people: true,
    sides: true,
    steady: true,
    min: 3,
    max: 12,
    defaultCpus: 3,
    options: engine.options,
    rules: `<ul>
      <li>Everybody gets the same secret word, except one. The <b>imposter</b> only knows that they are the imposter.</li>
      <li>One after the other, say one word that has to do with the secret word. Not too clear, or the imposter finds out. Not too vague, or people think it\u2019s you.</li>
      <li>The imposter listens, makes something up and tries to blend in.</li>
      <li>Go round again if you like, and talk about who sounded odd. Then vote.</li>
      <li>Don\u2019t say the secret word itself.</li>
    </ul>
    <h3>The vote</h3><ul>
      <li>On one screen: count to three, everyone points, and you tap who got the most fingers.</li>
      <li>On own devices: everyone votes in secret. With a tie nobody is picked, and the imposter gets away.</li>
      <li>A caught imposter has one last chance: find the word among eight.</li>
    </ul>
    <h3>Points</h3><ul>
      <li>Caught: 1 point for everybody else.</li>
      <li>Got away: 2 points for the imposter.</li>
      <li>Caught, but found the word: 1 point for the imposter.</li>
    </ul>
    <h3>To make it different</h3><ul>
      <li>Play with 2 or 3 imposters. They don\u2019t know each other, and catching one is enough.</li>
      <li>With children, let the imposter see what the word is about.</li>
      <li>With surprises on, now and then there is no word, and everybody is the imposter.</li>
      <li>Friends far away can write their clues: two rounds, then the vote.</li>
    </ul>`
  };
  const kit = createKit(root, ctx, { GAME, STORE_KEY: 'imposter-v1', engine, renderCenter, seatInfo });

  const colour = (G, seat) => colourOf(G, seat);
  const nameHtml = (G, seat) => esc(G.players[seat].name);

  function seatInfo(G, seat) {
    const turns = ['talk', 'suspense', 'guess', ...(G.online ? [] : ['look'])];
    const now = G.phase === 'suspense' ? G.accused : G.turn;
    return { sub: pointsText(G.totals[seat]), tag: '', count: 0, on: turns.includes(G.phase) && now === seat };
  }

  /* ---------- the middle of the table ---------- */

  const figure = (G, seat, masked, cls = '') => `<div class="imbig ${cls}">${pawnArt(colour(G, seat), masked)}</div>`;
  const words = (title, sub = '') => `<p class="imsay"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</p>`;

  /* A small pawn for everybody, ticked off when done. */
  function crowd(G, done) {
    return `<div class="imcrowd" style="--n:${G.players.length}">${G.players.map((_, seat) => `<span class="${done[seat] ? 'done' : ''}">${pawnArt(colour(G, seat))}</span>`).join('')}</div>`;
  }

  function lookHtml(G) {
    if (!G.online) return figure(G, G.turn, false) + words(`Pass it to ${nameHtml(G, G.turn)}`, `${G.turn + 1} of ${G.players.length}. Nobody else looks!`);
    return crowd(G, G.seen) + words('Look at your card', 'Everybody has the same word, except the imposter.');
  }

  const clueHtml = (G, { seat, text }) => `<li style="--c:${colour(G, seat)}"><small>${nameHtml(G, seat)}</small><b>${esc(text)}</b></li>`;

  function talkHtml(G) {
    const timer = G.timer ? kit.matchHtml(G.timer) : '';
    if (isTyped(G)) {
      const list = G.clues.length ? `<ul class="imclues${G.clues.length > 8 ? ' many' : ''}">${G.clues.map(clue => clueHtml(G, clue)).join('')}</ul>` : figure(G, G.turn, false, 'speaks');
      return timer + list + words(`${nameHtml(G, G.turn)} is writing`);
    }
    const ready = G.online ? `${readyCount(G)} ready to vote. It takes ${readyNeeded(G)}.` : 'One word each, then talk about it.';
    return timer + figure(G, G.starter, false, 'speaks') + words(`${nameHtml(G, G.starter)} starts`, ready);
  }

  function voteHtml(G) {
    if (!G.online) return '<div class="imcount"><b>3</b><b>2</b><b>1</b></div>' + words('Point!', 'Everybody at the same time.');
    return crowd(G, G.votes.map(vote => vote !== -1)) + words('Who is it?', 'Everyone votes in secret.');
  }

  function guessHtml(G) {
    const guessing = table.kind !== 'big' && kit.viewer() === G.accused;
    const list = guessing ? '' : `<ul class="imwords">${G.words.map(word => `<li>${esc(word)}</li>`).join('')}</ul>`;
    return figure(G, G.accused, true) + words('Caught!', guessing ? 'Find the word and get a point after all.' : `${nameHtml(G, G.accused)} may guess once.`) + list;
  }

  function votesHtml(G) {
    if (!G.online || G.accused < 0) return '';
    const targets = G.players.map((_, seat) => seat).filter(seat => votesFor(G, seat)).sort((a, b) => votesFor(G, b) - votesFor(G, a)).slice(0, 4);
    return `<ul class="imvotes">${targets.map(seat => `<li style="--c:${colour(G, seat)}">${nameHtml(G, seat)} <b>${votesFor(G, seat)}</b></li>`).join('')}</ul>`;
  }

  function resultHtml(G) {
    if (G.everybody) return `<div class="imcrowd all" style="--n:${G.players.length}">${G.players.map((_, seat) => `<span>${pawnArt(colour(G, seat), true)}</span>`).join('')}</div>${words('Everybody!', 'There was no word at all.')}`;
    const figures = `<div class="imfound" style="--n:${Math.max(3, G.imposters.length)}">${G.imposters.map(seat => `<span>${pawnArt(colour(G, seat), true)}<small>${nameHtml(G, seat)}</small></span>`).join('')}</div>`;
    const word = `<p class="imword"><small>The word was</small><b>${esc(G.word)}</b></p>`;
    return figures + word + votesHtml(G);
  }

  const PHASES = {
    look: lookHtml,
    talk: talkHtml,
    vote: voteHtml,
    suspense: G => figure(G, G.accused, false, 'shakes') + words(`${nameHtml(G, G.accused)} is\u2026`),
    guess: guessHtml,
    result: resultHtml,
    over: resultHtml
  };

  function renderCenter(G) {
    return `<div class="im" data-phase="${G.phase}">${PHASES[G.phase](G)}<p class="imround">Round ${G.round} of ${rounds(G)}</p></div>`;
  }

  ctx.boot = () => kit.start({});
  ctx.resume = () => kit.wake();
}
