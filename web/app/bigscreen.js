import { app } from '../online/core.js';
import { bySteps } from './arrows.js';

/* TVs say what they are, whatever their size. */

const TV = /smart-?\s?tv|smarttva|web0s|webos\.tv|netcast|bravia|google\s?tv|android\s?tv|chromecast|crkey|\baft[a-z]|kepler\/|vidaa|hbbtv|roku|apple\s?tv|tvos|mitv|mibox|philipstv|viera/i;
const $ = id => document.getElementById(id);

export function isTv({ userAgent, touches }) {
  const androidBox = /android/i.test(userAgent) && touches === 0;
  return TV.test(userAgent) || androidBox;
}

const onTv = isTv({ userAgent: navigator.userAgent, touches: navigator.maxTouchPoints });
const freshStart = () => !location.hash && !location.search;

export const shouldAsk = () => onTv && window === top && freshStart();

export function askBigPicture() {
  if (!app.available || !freshStart()) return;
  $('menu').inert = true;
  $('askBig').hidden = false;
  document.addEventListener('splashgone', () => $('askYes').focus(), { once: true });
}

function close() {
  $('askBig').hidden = true;
  $('menu').inert = false;
}

function yes() {
  close();
  location.hash = 'big';
}

function no() {
  close();
  $('play').focus();
}

$('askYes').addEventListener('click', yes);
$('askNo').addEventListener('click', no);
document.addEventListener('keydown', event => {
  if ($('askBig').hidden) return;
  if (event.key === 'Escape') no();
  bySteps(event, $('askBig'));
  event.stopImmediatePropagation();
}, true);

if (onTv) {
  document.addEventListener('keydown', event => {
    if (!$('menu').hidden && $('askBig').hidden) bySteps(event, $('menu'));
  }, true);
}
