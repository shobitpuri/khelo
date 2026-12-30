import { button, letter } from '../shared/lessonparts.js';
import { drawing } from './drawing.js';

const WORD = 'MANGO';
const spotOf = k => [45 + k * 11.6, 24];

function start(s, shown, misses) {
  s.add('man', drawing(misses, misses), 19, 31, { w: 30 });
  s.note('kind', 'Fruit', 68, 8, 'plain big');
  [...WORD].forEach((ch, k) => letter(s, `w${k}`, shown.includes(ch) ? ch : '', ...spotOf(k), { w: 10.4 }));
}

const keys = (s, letters) => letters.forEach((ch, k) => letter(s, `k${ch}`, ch, 68 + (k - (letters.length - 1) / 2) * 13.5, 48, { w: 11.5, cls: 'gold' }));

function reveal(s, ch) {
  [...WORD].forEach((own, k) => { if (own === ch) letter(s, `w${k}`, ch, ...spotOf(k), { w: 10.4, cls: 'green' }); });
  s.sound('good');
}

async function guessing(s) {
  start(s, '', 0);
  await s.say('A word is hidden. You know what kind of word it is, and how many letters it has.');
  keys(s, ['A', 'Z', 'X', 'O']);
  const no = 'Hardly any fruit has that one. Try a letter you see everywhere.';
  const picked = await s.ask('Guess a letter. Start with a common one.', ['kA', 'kO'], { wrong: { kZ: no, kX: no } });
  reveal(s, picked[1]);
  s.remove(picked);
  s.write('It is in the word! You get <b>10 points</b> for each time it appears, and you go again.');
}

async function missing(s) {
  start(s, 'AO', 0);
  keys(s, ['E', 'T']);
  await s.say('Not every guess is lucky.');
  await s.ask('Try one of these.', ['kE', 'kT']);
  s.remove(['kE', 'kT']);
  s.add('man', drawing(1, 0), 19, 31, { w: 30 });
  s.sound('pencil');
  await s.say('Not in the word. The drawing gets a line, and it is the <b>next</b> player\u2019s turn.');
  for (const misses of [2, 3, 4, 5, 6, 7]) {
    s.add('man', drawing(misses, misses - 1), 19, 31, { w: 30 });
    s.sound('pencil');
    await s.wait(300);
  }
  s.write('After <b>seven</b> wrong guesses the drawing is done, and nobody gets the word.');
}

async function solving(s) {
  start(s, 'MAO', 2);
  await s.say('Do you know it already? Then don\u2019t guess letter by letter. <b>Solve</b> it!');
  button(s, 'mango', 'Mango', 68, 40, 26);
  button(s, 'melon', 'Melon', 68, 53, 26);
  await s.ask('M A _ _ O. Which fruit is it?', 'mango', { wrong: { melon: 'Look at the second letter.' } });
  s.remove(['mango', 'melon']);
  reveal(s, 'N');
  reveal(s, 'G');
  await s.stamp('+30', 68, 44);
  s.write('5 points for each hidden letter, and 20 on top. But a wrong answer counts as a wrong letter.');
}

export const scenes = [guessing, missing, solving];
