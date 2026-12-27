import { esc, ordinal } from './util.js';

const PAPER = '#fffdf5';
const INK = '#1c1336';

/* A colour may be one of the theme's names. */
function written(colour) {
  const [, name] = /^var\((--[\w-]+)\)$/.exec(colour) || [];
  return name ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : colour;
}

function brightness(hex) {
  const [r, g, b] = [1, 3, 5].map(at => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function contrast(a, b) {
  const [light, dark] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export function textOn(colour) {
  const plain = written(colour);
  return contrast(plain, PAPER) >= contrast(plain, INK) ? PAPER : INK;
}

function rowHtml({ name, colour, note = '', place }, i) {
  const stamp = place || ordinal(i + 1);
  return `<li style="--c:${colour};--turn:${i}"><span class="place m-stamp">${stamp}</span><span class="pc"></span><span class="who"><b>${esc(name)}</b><small>${esc(note)}</small></span></li>`;
}

export function showResults(root, { title, text = '', colour = '', rows = [] }) {
  const label = root.querySelector('.s-winner');
  const podium = root.getElementById('podium');
  label.style.setProperty('--label', colour);
  label.style.setProperty('--on-label', colour && textOn(colour));
  root.getElementById('overTitle').textContent = title;
  root.getElementById('overText').textContent = text;
  root.getElementById('overText').hidden = !text;
  podium.innerHTML = rows.map(rowHtml).join('');
  podium.hidden = !rows.length;
}
