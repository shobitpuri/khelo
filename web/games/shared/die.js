import { FACE, PIPS } from './dice.js';
import { REDUCED, sleep } from './util.js';

const ROLL_MS = REDUCED ? 150 : 780;
const LEAST_LANDING_MS = REDUCED ? 50 : 320;

function faceHtml(value) {
  const pips = PIPS[value].map(n => `<i style="grid-area:${Math.ceil(n / 3)}/${(n - 1) % 3 + 1}"></i>`).join('');
  return `<span class="face f${value}">${pips}</span>`;
}

export function createDie(onTap) {
  const el = document.createElement('button');
  let x = 0;
  let y = 0;
  let startedAt = 0;
  let tumble = 0;
  el.type = 'button';
  el.id = 'die';
  el.className = 'die';
  el.innerHTML = `<span class="cube">${[1, 2, 3, 4, 5, 6].map(faceHtml).join('')}</span>`;
  el.addEventListener('click', onTap);

  function turnTo(nextX, nextY) {
    x = nextX;
    y = nextY;
    el.firstChild.style.transform = `rotateX(${x}deg) rotateY(${y}deg)`;
  }

  function show(value) {
    const [faceX, faceY] = FACE[value];
    turnTo(faceX, faceY);
  }

  function hop() {
    if (!REDUCED) el.animate({ transform: ['translateY(0)', 'translateY(-16px)', 'translateY(0)'] }, { duration: 650, easing: 'ease-out' });
  }

  function spin(value) {
    const [faceX, faceY] = FACE[value];
    turnTo(Math.ceil(x / 360) * 360 + 720 + faceX, Math.ceil(y / 360) * 360 + 360 + faceY);
  }

  const rolling = () => startedAt > 0;

  /* Rolls before the number is known, and keeps rolling until it is. */
  function start() {
    startedAt = startedAt || performance.now();
    spin(1 + Math.floor(Math.random() * 6));
    hop();
    tumble = setTimeout(start, ROLL_MS * 0.8);
  }

  async function roll(value) {
    const spent = rolling() ? performance.now() - startedAt : 0;
    clearTimeout(tumble);
    startedAt = 0;
    if (!spent) {
      spin(value);
      hop();
      await sleep(ROLL_MS);
      return;
    }
    const [faceX, faceY] = FACE[value];
    turnTo(Math.round((x - faceX) / 360) * 360 + faceX, Math.round((y - faceY) / 360) * 360 + faceY);
    await sleep(Math.max(LEAST_LANDING_MS, ROLL_MS - spent));
  }

  function stop() {
    clearTimeout(tumble);
    startedAt = 0;
  }

  function setReady(ready) {
    el.disabled = !ready;
    el.classList.toggle('ready', ready);
    el.setAttribute('aria-label', ready ? 'Roll the dice' : 'Dice');
  }

  return { el, show, roll, start, stop, rolling, setReady };
}
