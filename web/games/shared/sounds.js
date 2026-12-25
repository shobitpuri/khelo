import { isMuted } from './mute.js';

const TAKES = { dice: 1, piece: 1, capture: 1, card: 1, stamp: 3, open: 1, tick: 2, small: 1, big: 1, win: 1, good: 1, pencil: 3 };
const VARIED = new Set(['piece', 'card']);
const STAND_INS = { bad: 'big', chip: 'piece' };
const MOMENTS = new Set(['good', 'bad', 'big', 'win']);
const ECHO_MS = 600;

const takesOf = name => Array.from({ length: TAKES[name] || 0 }, (_, i) => new URL(`../../sounds/${name}-${i + 1}.mp3`, import.meta.url).href);

export const SOUND_URLS = Object.keys(TAKES).flatMap(takesOf);

/* One player for the whole page, so no game starts silent. */

const recordings = {};
const lastTake = {};
let lastMoment = -ECHO_MS;
let audio = null;

async function load(name) {
  const files = await Promise.all(takesOf(name).map(url => fetch(url).then(response => response.arrayBuffer())));
  recordings[name] = await Promise.all(files.map(file => audio.decodeAudioData(file)));
}

export function wakeAudio() {
  try {
    if (!audio) {
      audio = new AudioContext();
      for (const name in TAKES) load(name).catch(() => {});
    }
    if (audio.state === 'suspended') audio.resume();
  } catch (e) {
    audio = null;
  }
}

export const soundBlocked = () => !!audio && audio.state === 'suspended';

if (typeof document !== 'undefined') {
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, wakeAudio, true);
}

function nextTake(name) {
  const count = recordings[name].length;
  const step = count > 1 ? 1 + Math.floor(Math.random() * (count - 1)) : 0;
  lastTake[name] = ((lastTake[name] || 0) + step) % count;
  return recordings[name][lastTake[name]];
}

function isEcho(name) {
  if (!MOMENTS.has(name)) return false;
  const now = performance.now();
  const echo = name !== 'win' && now - lastMoment < ECHO_MS;
  if (!echo) lastMoment = now;
  return echo;
}

export function createSounds(isOn = () => true) {
  const wake = () => { if (isOn()) wakeAudio(); };

  function play(asked, volume = 1) {
    if (isMuted() || !isOn()) return false;
    wakeAudio();
    const name = TAKES[asked] ? asked : STAND_INS[asked];
    if (!audio || !recordings[name] || isEcho(asked)) return false;
    const source = audio.createBufferSource();
    source.buffer = nextTake(name);
    if (VARIED.has(name)) source.playbackRate.value = 0.95 + Math.random() * 0.1;
    const gain = audio.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(audio.destination);
    source.start();
    return true;
  }

  return { wake, play };
}
