import { REDUCED } from './util.js';

export function confetti(box, colors, count = 90) {
  if (REDUCED) return;
  const pieces = [];
  for (let n = 0; n < count; n++) {
    const left = Math.random() * 100;
    const drift = Math.round((Math.random() - 0.5) * 200);
    const spin = Math.round(Math.random() * 900);
    const duration = (1.8 + Math.random() * 1.6).toFixed(2);
    const delay = (Math.random() * 0.5).toFixed(2);
    pieces.push(`<i style="left:${left}%;background:${colors[n % colors.length]};--x:${drift}px;--r:${spin}deg;animation-duration:${duration}s;animation-delay:${delay}s"></i>`);
  }
  box.innerHTML = pieces.join('');
  setTimeout(() => { box.innerHTML = ''; }, 4200);
}
