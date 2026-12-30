import { BLUE, GREEN, RED, YELLOW, person } from '../shared/lessonparts.js';
import { pawnArt } from './art.js';

const NAMES = ['You', 'Chachu', 'Pinky', 'Bittu'];
const COLOURS = [RED, BLUE, GREEN, YELLOW];
const xOf = k => 14 + k * 24;
const [YOU, CHACHU, PINKY, BITTU] = [0, 1, 2, 3];

const back = '<span class="l-imcard">?</span>';
const face = (text, bad = false) => `<span class="l-imcard up${bad ? ' bad' : ''}">${text}</span>`;

function table(s, y = 34, masked = -1) {
  NAMES.forEach((name, k) => {
    s.add(`p${k}`, `<span class="l-impawn">${pawnArt(COLOURS[k], k === masked)}</span>`, xOf(k), y, { w: 13, label: name });
    person(s, `n${k}`, name, COLOURS[k], xOf(k), y + 13);
  });
}

const says = (s, k, text) => s.note(`w${k}`, `\u201c${text}\u201d`, xOf(k), 13);

async function cards(s) {
  table(s, 40);
  NAMES.forEach((name, k) => s.add(`c${k}`, back, xOf(k), 16, { w: 20, label: `${name}\u2019s card` }));
  await s.tap('Everyone gets a card, and looks at it alone. You hold yours to look.', 'c0', 'card');
  s.html('c0', face('Samosa'));
  await s.say('The secret word is <b>Samosa</b>. Chachu and Pinky see the same.');
  s.write('But one of you is the <b>imposter</b>, and only sees that. Who is it?');
}

async function clues(s) {
  table(s);
  await s.say('Now say one word each that has to do with it. You go first:');
  says(s, YOU, 'Triangle');
  s.sound('card');
  await s.say('Clear enough for your friends, not so clear that the imposter gets it.');
  says(s, CHACHU, 'Chutney');
  s.sound('card');
  await s.wait(700);
  says(s, PINKY, 'Chai');
  s.sound('card');
  await s.wait(700);
  says(s, BITTU, 'Nice');
  await s.tap('\u201cNice\u201d? Hmm, that could be anything.', 'w3', 'card');
  s.write('The imposter has to make something up. Go round again, and talk about it.');
}

async function voting(s) {
  table(s);
  await s.say('Ready? Count to three, and everybody points.');
  await s.tap('Most of you point at Bittu, so you tap Bittu.', 'p3');
  s.html('p3', `<span class="l-impawn">${pawnArt(COLOURS[BITTU], true)}</span>`);
  s.sound('good');
  await s.stamp('Caught!', 50, 12);
  s.write('It <b>was</b> Bittu! That\u2019s 1 point for each of you. If the imposter gets away, they get 2.');
}

async function lastChance(s) {
  s.add('p', `<span class="l-impawn">${pawnArt(COLOURS[BITTU], true)}</span>`, 15, 27, { w: 17, label: 'Bittu' });
  const words = ['Pizza', 'Jalebi', 'Samosa', 'Dosa', 'Popcorn', 'Kheer'];
  words.forEach((word, k) => s.add(word, face(word), 46 + (k % 2) * 30, 12 + Math.floor(k / 2) * 17, { w: 27, label: word }));
  await s.say('But a caught imposter has one last chance: which word was it?');
  await s.tap('Triangle, chutney, chai\u2026 Bittu picks Samosa.', 'Samosa');
  s.mark('Samosa');
  s.sound('bad');
  s.write('Right! So Bittu gets 1 point after all, and you get none. The most points after the last round win.');
}

export const scenes = [cards, clues, voting, lastChance];
