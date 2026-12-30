import { BLUE, GREEN, hand, person } from '../shared/lessonparts.js';

const Y = 18;

function table(s, cards) {
  cards.forEach(([name, colour, id], k) => {
    const x = 28 + k * 22;
    s.card(id, id, x, Y + 2, { w: 14 });
    person(s, name, name, colour, x, 5);
  });
}

async function following(s) {
  table(s, [['Pinky', GREEN, 'H8'], ['Chachu', BLUE, 'H12']]);
  hand(s, ['S5', 'C3', 'H11', 'D10']);
  await s.say('Get rid of all your cards, and don\u2019t be the last one holding any. The first card says which <b>suit</b> everyone must play.');
  await s.tap('Pinky started with a heart, so you must play your heart.', 'H11', 'card');
  await s.move('H11', 72, Y + 2, { sound: 'card' });
  await s.say('Everyone played a heart, so these cards are <b>thrown away</b>. Good for all of you.');
  await s.move(['H8', 'H12', 'H11'], 50, -20, { ms: 520, sound: 'card' });
  s.write('Chachu had the highest one, the Queen, so Chachu starts the next round. Aces are the highest of all.');
}

async function cutting(s) {
  table(s, [['Pinky', GREEN, 'H8'], ['Chachu', BLUE, 'H12']]);
  hand(s, ['S5', 'C3', 'S13']);
  await s.say('Now the fun starts. Hearts again, but you have <b>none</b>. Then you may play any card: that is a <b>cut</b>.');
  await s.tap('Throw away a high one, like the King. High cards make you pick up later.', 'S13', 'card');
  await s.move('S13', 72, Y + 2, { turn: 8, sound: 'card' });
  await s.stamp('Cut!', 72, Y + 2);
  await s.tap('A cut stops the round. The highest <b>heart</b> picks everything up, and that is Chachu’s Queen.', 'Chachu');
  await s.move(['H8', 'H12', 'S13'], 50, 20, { ms: 560, scale: 0.6, sound: 'card' });
  s.write('Poor Chachu! He takes all three cards and starts the next round.');
}

async function winning(s) {
  hand(s, ['D2']);
  person(s, 'you', 'You', 'var(--p-red)', 50, 32);
  person(s, 'a', 'Pinky', GREEN, 22, 8);
  person(s, 'b', 'Chachu', BLUE, 78, 8);
  [0, 1, 2, 3, 4].forEach(k => s.card(`x${k}`, '', 68 + k * 5, 21, { w: 10 }));
  await s.say('One card left in your hand, and it is your turn to start.');
  await s.tap('You play it, and your hand is empty.', 'D2', 'card');
  await s.move('D2', 50, 14, { sound: 'card' });
  s.sound('win');
  await s.stamp('Safe!', 50, 32);
  await s.tap('Pinky has no cards left either. So the Donkey is… Chachu!', 'b');
  s.write('The last one holding cards loses. In Hindi the game is called <b>Gadha</b>: donkey.');
}

export const scenes = [following, cutting, winning];
