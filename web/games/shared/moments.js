import { confetti } from './confetti.js';
import { REDUCED } from './util.js';

const ARRIVE = 'cubic-bezier(.23,1,.32,1)';
const BOUNCE = 'cubic-bezier(.3,1.6,.5,1)';
const PAUSE = 320;

export function createMoments({ play: playSound = () => {}, silent = false, confettiBox }) {
  const running = new Set();

  async function play(moment, el, frames, duration, easing) {
    if (REDUCED || moment.rushed) return;
    moment.animation = el.animate(frames, { duration, easing });
    await moment.animation.finished.catch(() => {});
  }

  function buzz(pattern) {
    if (!silent) return;
    const allowed = navigator.userActivation && navigator.userActivation.hasBeenActive;
    if (navigator.vibrate && allowed) navigator.vibrate(pattern);
  }

  function feel(soundName, pattern) {
    if (!silent) playSound(soundName);
    buzz(pattern);
  }

  async function run(steps) {
    const moment = { rushed: false, animation: null };
    running.add(moment);
    try {
      await steps(moment);
    } finally {
      running.delete(moment);
    }
  }

  function small(el, { sound = 'small' } = {}) {
    return run(async moment => {
      feel(sound, 12);
      await play(moment, el, { transform: ['scale(1)', 'scale(1.06)', 'scale(1)'] }, 180, ARRIVE);
    });
  }

  function big(el, { sound = 'big', impact = () => {} } = {}) {
    return run(async moment => {
      await play(moment, el, { transform: ['scale(1)', 'scale(.92)'] }, PAUSE, ARRIVE);
      feel(sound, [30, 40, 60]);
      impact();
      await play(moment, el, { transform: ['scale(1.35) rotate(-4deg)', 'scale(1)'] }, 420, BOUNCE);
    });
  }

  function win(el, { colour }) {
    return run(async moment => {
      feel('win', [40, 60, 40, 60, 120]);
      confetti(confettiBox, [colour, 'var(--gold)', 'var(--paper)']);
      await play(moment, el, { transform: ['scale(.8) rotate(-6deg)', 'scale(1.18) rotate(3deg)', 'scale(1)'] }, 900, BOUNCE);
    });
  }

  function finish() {
    for (const moment of running) {
      moment.rushed = true;
      if (moment.animation) moment.animation.finish();
    }
  }

  return { small, big, win, finish };
}
