import { labelArt } from './labels.js';
import { createSounds } from '../games/shared/sounds.js';
import { createToast } from '../games/shared/toast.js';
import { youGrammar } from '../games/shared/wording.js';

/* ---------- big moments, the same in every mode ---------- */

const STAYS = 1400;
const LEAVES = 200;
const LONG = 11;

const LAST_SECONDS = 5;
const TICK_GAP = 600;

export function createAnnouncer(root, id, isShown) {
  const soundOn = () => isShown() && root.getElementById('soundBtn').getAttribute('aria-pressed') !== 'false';
  const sounds = createSounds(soundOn);
  const band = document.createElement('div');
  band.className = 'bigmoment';
  band.hidden = true;
  band.setAttribute('aria-live', 'polite');
  band.innerHTML = `${labelArt(id)}<p><b></b><span></span></p>`;
  root.querySelector('.gamebody').appendChild(band);
  const toast = createToast(root.getElementById('toast'), youGrammar);
  let lastTick = 0;
  root.addEventListener('tick', event => {
    if (event.timeStamp - lastTick < TICK_GAP) return;
    lastTick = event.timeStamp;
    sounds.play('tick', event.detail <= LAST_SECONDS ? 1 : 0.4);
  });

  let next = null;
  let showing = false;

  function show(event) {
    showing = true;
    band.querySelector('b').textContent = event.big;
    band.querySelector('span').textContent = youGrammar(event.text || '');
    band.classList.toggle('long', event.big.length > LONG);
    band.classList.remove('leaving');
    band.hidden = false;
    if (!event.quiet) sounds.play(event.mood || 'big');
    setTimeout(leave, STAYS);
  }

  function leave() {
    band.classList.add('leaving');
    setTimeout(() => {
      band.hidden = true;
      showing = false;
      const waiting = next;
      next = null;
      if (waiting) show(waiting);
    }, LEAVES);
  }

  return function announce(event) {
    if (event.sound) sounds.play(event.sound);
    if (event.toast) toast(event.toast);
    if (event.win || !event.big) return;
    if (showing) next = event;
    else show(event);
  };
}
