import { isMuted } from './mute.js';

/* A browser run by a test never talks out loud. */
const isTest = navigator.webdriver === true;

export function sayAloud(text) {
  if (isTest || isMuted()) return;
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.rate = 0.95;
    speechSynthesis.speak(line);
  } catch (e) {}
}
