import { BLUE, GREEN, YELLOW, person } from '../shared/lessonparts.js';
import { ROLES } from './engine.js';

const [RAJA, MANTRI, CHOR, SIPAHI] = ROLES;
const NAMES = ['You', 'Chachu', 'Bittu', 'Pinky'];
const COLOURS = ['var(--p-red)', BLUE, YELLOW, GREEN];
const spotOf = k => [16 + k * 22.7, 28];

const closed = '<span class="chit l-chit"><i>?</i></span>';
const opened = ({ color, icon, name, points }) => `<span class="chit up l-chit" style="--rc:${color}"><i>${icon}</i><b>${name}</b><em>${points}</em></span>`;

function deal(s, open = {}) {
  NAMES.forEach((name, k) => {
    s.add(`c${k}`, open[k] ? opened(open[k]) : closed, ...spotOf(k), { w: 20, label: `${name}\u2019s chit` });
    person(s, `n${k}`, name, COLOURS[k], spotOf(k)[0], 48);
  });
}

function open(s, k, role) {
  s.html(`c${k}`, opened(role));
  s.sound('card');
}

async function chits(s) {
  deal(s);
  await s.say('Four folded chits: Raja, Mantri, Chor and Sipahi. The king, his minister, the thief and the soldier.');
  await s.ask('Everyone takes one in secret. Open yours.', 'c0', { sound: 'card' });
  open(s, 0, MANTRI);
  await s.say('You are the <b>Mantri</b>, worth 800 points. Now the Raja shows up:');
  open(s, 1, RAJA);
  s.write('\u201cMantri, find the Chor!\u201d says the Raja, and gets 1000 points for doing nothing.');
}

async function finding(s) {
  deal(s, { 0: MANTRI, 1: RAJA });
  await s.say('Bittu and Pinky hold the last two chits. One is the <b>Chor</b>, the thief. The other is the Sipahi.');
  const picked = await s.ask('Look them in the eye. Who is the Chor?', ['c2', 'c3']);
  const [chor, sipahi] = picked === 'c2' ? [2, 3] : [3, 2];
  await s.wait(300);
  open(s, chor, CHOR);
  s.sound('good');
  await s.stamp('Caught!', ...spotOf(chor));
  open(s, sipahi, SIPAHI);
  s.write('Got the thief! You keep your 800, the Sipahi gets 500 and the Chor nothing.');
}

async function mistakes(s) {
  deal(s, { 0: MANTRI, 1: RAJA });
  await s.say('But if you pick wrong\u2026');
  s.mark('c3');
  await s.wait(500);
  s.mark('c3', false);
  open(s, 3, SIPAHI);
  s.sound('bad');
  await s.say('Oh no, that was the Sipahi!');
  open(s, 2, CHOR);
  s.note('m', '800', ...spotOf(0), 'gold over');
  await s.ask('Who gets your 800 points now?', 'c2', { wrong: { c1: 'The Raja always has 1000 and wants nothing more.', c3: 'The Sipahi always gets 500.' } });
  await s.move('m', ...spotOf(2), { ms: 700, sound: 'chip' });
  s.write('The Chor does, and you get nothing. So if you are the Chor, look innocent! The highest total after the last round wins.');
}

export const scenes = [chits, finding, mistakes];
