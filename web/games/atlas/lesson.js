import { BLUE, GREEN, RED, button, person } from '../shared/lessonparts.js';

const place = (s, name, text, colour, x, y) => s.add(name, `<span class="atlink" style="--c:${colour}">${text}</span>`, x, y);

const lastLetter = text => `${text.slice(0, -1)}<b class="l-last">${text.at(-1)}</b>`;

function next(s, ch) {
  s.add('letter', `<b class="l-letterbig">${ch}</b>`, 50, 32);
}

async function chaining(s) {
  person(s, 'a', 'Pinky', GREEN, 20, 7);
  place(s, 'p1', lastLetter('Delhi'), GREEN, 20, 17);
  await s.say('Name a place that starts with the <b>last letter</b> of the one before. Pinky says Delhi.');
  next(s, 'I');
  button(s, 'agra', 'Agra', 18, 53, 24);
  button(s, 'india', 'India', 50, 53, 24);
  button(s, 'dubai', 'Dubai', 82, 53, 24);
  await s.tap('Delhi ends with an I. So the next place must start with an <b>I</b>: India.', 'india');
  s.remove(['agra', 'india', 'dubai']);
  person(s, 'b', 'You', RED, 50, 7);
  place(s, 'p2', lastLetter('India'), RED, 50, 17);
  next(s, 'A');
  s.sound('good');
  s.write('India ends with an A, so the next player needs an A. Countries, Indian states and cities, and big cities of the world all count.');
}

async function noRepeats(s) {
  ['Delhi', 'India', 'Agra', 'Ankara'].forEach((name, k) => place(s, `c${k}`, name, [GREEN, RED, BLUE, GREEN][k], 16 + k * 22.5, 12));
  next(s, 'A');
  await s.say('Every place counts only <b>once</b> in a game.');
  button(s, 'agra', 'Agra', 18, 53, 24);
  button(s, 'assam', 'Assam', 50, 53, 24);
  button(s, 'ankara', 'Ankara', 82, 53, 24);
  await s.tap('You need an A. Agra and Ankara were said already, but Assam is still free.', 'assam');
  s.remove(['agra', 'assam', 'ankara']);
  next(s, 'M');
  s.sound('good');
  s.write('Assam, and now the next player needs an M. Good players leave the others a <b>nasty</b> letter, like Q.');
}

async function lives(s) {
  next(s, 'X');
  person(s, 'a', 'You', RED, 50, 8);
  s.note('hearts', '\u2764\ufe0f\u2764\ufe0f\u2764\ufe0f', 50, 18, 'plain');
  s.add('match', '<khelo-match left="4000" total="4000"></khelo-match>', 50, 52, { w: 60 });
  await s.say('You only have a little time. The match burns down\u2026');
  button(s, 'give', 'Give up', 84, 32, 24);
  await s.wait(900);
  await s.tap('A place with an X? If nothing comes to mind, you can give up.', 'give', 'bad');
  s.remove(['give', 'match']);
  s.note('hearts', '\u2764\ufe0f\u2764\ufe0f', 50, 18, 'plain');
  s.write('Giving up or running out of time costs you a <b>life</b>. No lives left and you are out. The last one still in wins.');
}

export const scenes = [chaining, noRepeats, lives];
