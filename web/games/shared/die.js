import { FACE, PIPS } from './dice.js';
import { REDUCED, sleep } from './util.js';

const ROLL_MS = REDUCED ? 150 : 780;

function faceHtml(value) {
  const pips = PIPS[value].map(n => `<i style="grid-area:${Math.ceil(n / 3)}/${(n - 1) % 3 + 1}"></i>`).join('');
  return `<span class="face f${value}">${pips}</span>`;
}

export function createDie(onTap) {
  const el = document.createElement('button');
  let x = 0;
  let y = 0;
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

  async function roll(value) {
    const [faceX, faceY] = FACE[value];
    turnTo(Math.ceil(x / 360) * 360 + 720 + faceX, Math.ceil(y / 360) * 360 + 360 + faceY);
    if (!REDUCED) el.animate({ transform: ['translateY(0)', 'translateY(-16px)', 'translateY(0)'] }, { duration: 650, easing: 'ease-out' });
    await sleep(ROLL_MS);
  }

  function setReady(ready) {
    el.disabled = !ready;
    el.classList.toggle('ready', ready);
    el.setAttribute('aria-label', ready ? 'Roll the dice' : 'Dice');
  }

  return { el, show, roll, setReady };
}
