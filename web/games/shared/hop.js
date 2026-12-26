import { REDUCED, sleep } from './util.js';

/* A token hops to the next square: it lifts, glides over, lands with a tap, and rests a moment. */

const IN_THE_AIR = 0.82;
const HIGH = '-42%';
const LIFT = 'cubic-bezier(.2,.7,.4,1)';
const DROP = 'cubic-bezier(.6,0,.8,.4)';
const CALM_MS = 60;

export async function hopTo(el, ms, { move, land }) {
  const whole = REDUCED ? CALM_MS : ms;
  const air = whole * IN_THE_AIR;
  el.style.setProperty('--glide', `${Math.round(air)}ms`);
  move();
  if (!REDUCED) el.firstChild.animate([{ translate: '0 0', easing: LIFT }, { translate: `0 ${HIGH}`, easing: DROP }, { translate: '0 0' }], air);
  await sleep(air);
  land();
  await sleep(whole - air);
}
