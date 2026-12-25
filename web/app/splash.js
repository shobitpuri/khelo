const MIN_SHOWN = 700;
const FADE = 450;
const LONG_NAME = 16;

const splash = document.getElementById('splash');
const label = splash.querySelector('b');
const title = label.textContent;
let shownAt = 0;
let showTimer = 0;
let hideTimer = 0;
let waiting = document.documentElement.classList.contains('booting') ? 1 : 0;

function reveal(text) {
  clearTimeout(hideTimer);
  label.textContent = text || title;
  label.classList.toggle('long', label.textContent.length > LONG_NAME);
  if (!splash.hidden && !splash.classList.contains('done')) return;
  splash.hidden = false;
  splash.classList.remove('done');
  shownAt = performance.now();
}

export function showLoading(text, delay = 0) {
  waiting += 1;
  clearTimeout(showTimer);
  if (delay) showTimer = setTimeout(() => reveal(text), delay);
  else reveal(text);
}

function fadeOut() {
  document.documentElement.classList.remove('booting');
  splash.classList.add('done');
  document.dispatchEvent(new Event('splashgone'));
  hideTimer = setTimeout(() => { splash.hidden = true; }, FADE);
}

export function hideLoading() {
  waiting = Math.max(0, waiting - 1);
  if (waiting) return;
  clearTimeout(showTimer);
  if (splash.hidden || splash.classList.contains('done')) return;
  const left = MIN_SHOWN - (performance.now() - shownAt);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(fadeOut, Math.max(0, left));
}
