import { BLUE, GREEN, RED, button, person } from '../shared/lessonparts.js';

const ROWS = [['Name', 'Meera'], ['Place', 'Mumbai'], ['Animal', ''], ['Thing', 'Mirror']];

const slip = (label, text) => `<span class="l-slip"><small>${label}</small><b>${text || '&nbsp;'}</b></span>`;

async function writing(s) {
  s.add('letter', '<b class="l-letterbig">M</b>', 15, 14);
  ROWS.forEach(([label], k) => s.add(`r${k}`, slip(label, ''), 62, 8 + k * 11, { w: 64 }));
  await s.say('A letter is drawn. Write a <b>name</b>, a <b>place</b>, an <b>animal</b> and a <b>thing</b> that start with it.');
  for (const [k, [label, text]] of ROWS.entries()) {
    if (!text) continue;
    s.html(`r${k}`, slip(label, text));
    s.sound('pencil');
    await s.wait(420);
  }
  button(s, 'monkey', 'Monkey', 20, 55, 27);
  button(s, 'tiger', 'Tiger', 50, 55, 27);
  button(s, 'mango', 'Mango', 80, 55, 27);
  await s.ask('Which animal can you write?', 'monkey', { wrong: { tiger: 'A fine animal, but it doesn\u2019t start with M.', mango: 'It starts with M, but it is no animal.' } });
  s.remove(['monkey', 'tiger', 'mango']);
  s.html('r2', slip('Animal', 'Monkey'));
  s.sound('pencil');
  s.write('All four boxes are full. Everybody writes at the same time, so be quick!');
}

async function stopping(s) {
  ROWS.forEach(([label, text], k) => s.add(`r${k}`, slip(label, text || 'Monkey'), 50, 8 + k * 11, { w: 70 }));
  button(s, 'stop', 'Stop!', 50, 55, 36);
  await s.say('First with four answers? Then don\u2019t wait for the others.');
  await s.ask('Shout it!', 'stop', { sound: 'stamp' });
  s.remove('stop');
  await s.stamp('Stop!', 50, 25);
  for (const n of [5, 4, 3, 2, 1]) {
    s.note('left', String(n), 50, 55, 'big gold');
    s.sound('tick');
    await s.wait(420);
  }
  s.write('The others get <b>five more seconds</b>, and then it is pens down.');
}

async function scoring(s) {
  [['You', RED, 'Mongoose'], ['Pinky', GREEN, 'Monkey'], ['Chachu', BLUE, 'Monkey']].forEach(([name, colour, text], k) => {
    person(s, `p${k}`, name, colour, 18, 11 + k * 17);
    s.add(`a${k}`, slip('Animal', text), 57, 11 + k * 17, { w: 44, label: `${name}: ${text}` });
  });
  await s.say('Now you compare. An answer <b>nobody else</b> wrote is worth 10. The same answer as somebody else, only 5.');
  await s.ask('Which animal is worth 10?', 'a0', { wrong: { a1: 'Chachu wrote Monkey too, so it is only 5.', a2: 'Pinky wrote Monkey too, so it is only 5.' } });
  s.note('s0', '10', 88, 11, 'big good');
  s.note('s1', '5', 88, 28, 'big');
  s.note('s2', '5', 88, 45, 'big');
  s.sound('good');
  s.write('So be original! But if you make a word up, the others can <b>challenge</b> it, and it scores nothing.');
}

export const scenes = [writing, stopping, scoring];
