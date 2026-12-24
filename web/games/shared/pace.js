const KEY = 'khelo-cpu-speed';
const SLOW = 2.2;

export function cpuSpeed() {
  try {
    return localStorage.getItem(KEY) === 'fast' ? 'fast' : 'slow';
  } catch (e) {
    return 'slow';
  }
}

export function setCpuSpeed(speed) {
  try {
    localStorage.setItem(KEY, speed === 'fast' ? 'fast' : 'slow');
  } catch (e) {
    return;
  }
}

export function cpuPace() {
  return cpuSpeed() === 'fast' ? 1 : SLOW;
}

function fieldHtml() {
  const speed = cpuSpeed();
  return `<legend>CPU speed</legend>
    <div class="seg" style="grid-template-columns:repeat(2,1fr)">
      <button type="button" data-pace="slow" aria-pressed="${speed === 'slow'}">Relaxed</button>
      <button type="button" data-pace="fast" aria-pressed="${speed === 'fast'}">Quick</button>
    </div>`;
}

function showWhenCpuPlays(field, form) {
  const update = () => {
    field.hidden = !form.querySelector('[data-kind="cpu"][aria-pressed="true"]');
  };
  new MutationObserver(update).observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'] });
  update();
}

export function addPaceField(root) {
  const start = root.querySelector('form button.primary[type="submit"]');
  if (!start) return;
  const form = start.closest('form');
  const field = document.createElement('fieldset');
  field.className = 'field';
  field.id = 'paceField';
  field.innerHTML = fieldHtml();
  const level = form.querySelector('#levelField');
  if (level) level.after(field);
  else start.before(field);
  field.addEventListener('click', event => {
    const button = event.target.closest('[data-pace]');
    if (!button) return;
    setCpuSpeed(button.dataset.pace);
    field.querySelectorAll('[data-pace]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  });
  showWhenCpuPlays(field, form);
}
