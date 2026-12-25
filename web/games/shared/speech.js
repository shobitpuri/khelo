import { isMuted } from './mute.js';

export function sayAloud(text) {
  if (isMuted()) return;
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.rate = 0.95;
    speechSynthesis.speak(line);
  } catch (e) {}
}
