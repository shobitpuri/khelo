import { SPEEDS, hasCpus, isSpeed, nextSpeed } from '../../engine/speeds.js';

/* CPU speed on this device: chosen in the setup, or with the arrows at the top of a game. */

const KEY = 'khelo-cpu-speed';

export function cpuSpeed() {
  try {
    const speed = localStorage.getItem(KEY);
    return isSpeed(speed) ? speed : 'slow';
  } catch (e) {
    return 'slow';
  }
}

export function setCpuSpeed(speed) {
  try {
    localStorage.setItem(KEY, speed);
  } catch (e) {}
}

export const cpuPace = () => SPEEDS[cpuSpeed()].pace;
export const cpuHurry = () => SPEEDS[cpuSpeed()].hurry;

/* ---------- in the setup ---------- */

function fieldHtml() {
  const buttons = Object.entries(SPEEDS).map(([speed, { label }]) => `<button type="button" data-pace="${speed}" aria-pressed="${speed === cpuSpeed()}">${label}</button>`).join('');
  return `<legend>CPU speed</legend><div class="seg" style="grid-template-columns:repeat(3,1fr)">${buttons}</div>`;
}

function showChosen(field) {
  field.querySelectorAll('[data-pace]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pace === cpuSpeed())));
}

/* The speed may have changed during a game, so it is read again when the setup opens. */
function showWhenCpuPlays(field, form) {
  const update = () => {
    field.hidden = !form.querySelector('[data-kind="cpu"][aria-pressed="true"]');
    showChosen(field);
  };
  const observer = new MutationObserver(() => {
    update();
    observer.takeRecords();
  });
  observer.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'] });
  observer.observe(form.parentElement, { attributes: true, attributeFilter: ['hidden'] });
  update();
}

export function addPaceField(form) {
  const field = document.createElement('fieldset');
  field.className = 'field';
  field.id = 'paceField';
  field.innerHTML = fieldHtml();
  const above = form.querySelector('#levelField') || form.querySelector('#options summary');
  above.after(field);
  field.addEventListener('click', event => {
    const button = event.target.closest('[data-pace]');
    if (!button) return;
    setCpuSpeed(button.dataset.pace);
    showChosen(field);
  });
  showWhenCpuPlays(field, form);
}

/* ---------- during a game ---------- */

const ARROW = 'M0 0l6 6-6 6';

function arrowsSvg(speed) {
  const lit = Object.keys(SPEEDS).indexOf(speed);
  const arrows = [3, 9, 15].map((x, k) => `<path d="${ARROW}" transform="translate(${x} 6)"${k > lit ? ' opacity=".35"' : ''}/>`).join('');
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${arrows}</svg>`;
}

/* A button beside the sound switch. It is only there while a CPU player is in the game. */
export function addSpeedButton(root, ctx) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'speedBtn';
  button.className = 'btn';
  button.hidden = true;
  root.getElementById('soundBtn').before(button);
  const speedNow = () => (ctx.speed ? ctx.speed.now() : cpuSpeed());
  const show = () => {
    const speed = speedNow();
    if (button.dataset.speed === speed) return;
    button.dataset.speed = speed;
    button.innerHTML = arrowsSvg(speed);
    button.title = `CPU speed: ${SPEEDS[speed].label}`;
    button.setAttribute('aria-label', button.title);
  };
  button.addEventListener('click', () => {
    const speed = nextSpeed(speedNow());
    if (ctx.speed) ctx.speed.change(speed);
    else {
      setCpuSpeed(speed);
      ctx.table.resume();
    }
    ctx.announce({ toast: `CPU speed: ${SPEEDS[speed].label}` });
    show();
  });
  ctx.follow = G => {
    button.hidden = !hasCpus(G);
    show();
  };
}
