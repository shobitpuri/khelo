import { addPaceField } from '../games/shared/pace.js';
import { ABOUT } from './about.js';
import { labelArt } from './labels.js';
import { COLOURS, labelColour } from './look.js';
import { GAMES } from './registry.js';

const SHOWS_BOARD = new Set(['chess', 'partychess', 'connect4']);
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

const setupFrame = id => `
  <div class="s-tray">
    <header class="s-head">
      <button class="s-back" type="button" data-home aria-label="All games">${BACK}</button>
      <h2>${GAMES[id].title}</h2>
    </header>
    <div class="s-body"></div>
  </div>
  <div class="s-sleeve">
    <div class="s-art">${labelArt(id)}</div>
    <div class="s-go">
      <button class="ghost" type="button" id="cancelSetup" hidden>Back to the game</button>
      <button class="primary" type="submit" id="startBtn">Start game</button>
    </div>
  </div>`;

const resultsHtml = id => `
  <div class="overlay" id="over" hidden>
    <div class="card s-over" role="dialog" aria-modal="true" aria-labelledby="overTitle">
      <div class="m-label s-winner">
        <h2 id="overTitle"></h2>
        <p id="overText"></p>
      </div>
      <ol class="podium" id="podium"></ol>
      <div class="s-foot">
        <button class="primary" type="button" id="rematch">Rematch</button>
        ${SHOWS_BOARD.has(id) ? '<button class="ghost" type="button" id="seeBoard">See the board</button>' : ''}
        <button class="ghost" type="button" id="changePlayers">Change players</button>
        <button class="ghost" type="button" data-home>All games</button>
      </div>
    </div>
  </div>`;

function dressSetup(root, id) {
  const form = root.getElementById('setupForm');
  const fields = [...form.children];
  form.insertAdjacentHTML('beforeend', setupFrame(id));
  form.querySelector('.s-body').append(...fields);
  addPaceField(form);
  hideEmptyOptions(form);
}

function hideEmptyOptions(form) {
  const options = form.querySelector('#options');
  const groups = [...options.children].filter(group => !group.matches('summary'));
  const update = () => {
    options.hidden = groups.every(group => group.hidden || !group.querySelector('button, input'));
  };
  const observer = new MutationObserver(update);
  groups.forEach(group => observer.observe(group, { childList: true, attributes: true, attributeFilter: ['hidden'] }));
  options.addEventListener('toggle', () => options.scrollIntoView({ block: 'nearest' }));
  update();
}

function dressRules(root, id) {
  const card = root.querySelector('#rules .card');
  const title = card.querySelector('h2');
  const close = card.querySelector('#closeRules');
  const body = document.createElement('div');
  const about = document.createElement('p');
  title.textContent = GAMES[id].title;
  about.className = 'about';
  about.textContent = ABOUT[id];
  body.className = 's-body';
  body.append(about, ...[...card.children].filter(child => child !== title && child !== close));
  title.after(body);
}

function wearColour(root, id) {
  root.querySelectorAll('.gamebody, .overlay').forEach(el => {
    el.classList.remove(...COLOURS.map(colour => `on-${colour}`));
    el.classList.add(`on-${labelColour(id)}`);
  });
}

export function dressSheets(root, id) {
  dressSetup(root, id);
  dressRules(root, id);
  root.getElementById('setup').insertAdjacentHTML('afterend', resultsHtml(id));
  wearColour(root, id);
  document.addEventListener('lookchanged', () => wearColour(root, id));
}
