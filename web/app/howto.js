import { matchBars } from '../games/shared/bars.js';
import { ABOUT } from './about.js';
import { LABELS } from './labels.js';
import { GAMES } from './registry.js';

const CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const FRAME = `
  <header class="r-head"><h2></h2></header>
  <div class="seg r-tabs" role="group" aria-label="How to play">
    <button type="button" data-tab="show" aria-pressed="true">Show me</button>
    <button type="button" data-tab="read" aria-pressed="false">All rules</button>
  </div>
  <div class="r-show"></div>
  <div class="s-body" tabindex="-1" hidden></div>`;

/* The window behind the ?: a lesson to play through, and all the rules. */
export function dressRules(root, id, createLesson) {
  const rules = root.getElementById('rules');
  const card = rules.querySelector('.card');
  const close = card.querySelector('#closeRules');
  const text = [...card.children].filter(child => child !== close && !child.matches('h2'));
  const find = selector => card.querySelector(selector);
  let lesson = null;

  card.innerHTML = FRAME;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', `How to play ${GAMES[id].title}`);
  find('h2').textContent = GAMES[id].title;
  close.className = 'r-close';
  close.innerHTML = CLOSE;
  close.setAttribute('aria-label', 'Close');
  find('.r-head').append(close);
  find('.s-body').innerHTML = '<p class="about"></p>';
  find('.about').textContent = ABOUT[id];
  find('.s-body').append(...text);

  function openTab(tab) {
    card.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
    find('.r-show').hidden = tab !== 'show';
    find('.s-body').hidden = tab !== 'read';
    if (tab === 'show') lesson.start();
    else lesson.stop();
  }

  function opened() {
    if (!lesson) {
      lesson = createLesson({ colour: LABELS[id].colour, onDone: () => close.click() });
      find('.r-show').append(lesson.el);
    }
    openTab('show');
  }

  new MutationObserver(() => {
    if (!rules.hidden) opened();
    else if (lesson) lesson.stop();
  }).observe(rules, { attributes: true, attributeFilter: ['hidden'] });

  card.addEventListener('click', event => {
    const tab = event.target.closest('[data-tab]');
    if (tab) openTab(tab.dataset.tab);
  });
  rules.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close.click();
  });
  bindSetup(root, rules);
}

/* From the setup, the rules lie on top of it and come off again. */
function bindSetup(root, rules) {
  const setup = root.getElementById('setup');
  setup.querySelector('.s-how').addEventListener('click', () => {
    rules.hidden = false;
    rules.classList.add('alone');
    matchBars();
  });
  rules.addEventListener('click', event => {
    if (setup.hidden || !event.target.closest('#closeRules')) return;
    event.stopPropagation();
    rules.hidden = true;
    rules.classList.remove('alone');
    matchBars();
    setup.querySelector('.s-how').focus();
  }, true);
}
