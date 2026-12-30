import { BLUE, GREEN, RED, button, hand, person } from '../shared/lessonparts.js';

const [YOU, PINKY, CHACHU] = [[50, 55], [20, 8], [80, 8]];

function people(s) {
  person(s, 'you', 'You', RED, ...YOU);
  person(s, 'pinky', 'Pinky', GREEN, ...PINKY);
  person(s, 'chachu', 'Chachu', BLUE, ...CHACHU);
}

async function targets(s) {
  people(s);
  await s.say('Three players share ten rounds, called <b>tricks</b>. Everyone needs a different number of them.');
  for (const [name, count, [x, y]] of [['t2', 2, CHACHU], ['t3', 3, PINKY], ['t5', 5, YOU]]) {
    s.note(name, String(count), x, y + (y > 30 ? -13 : 13), 'big gold');
    s.sound('tick');
    await s.wait(380);
  }
  await s.ask('2, 3 and 5: that is the name of the game. Who has the hardest job this time?', 'you', { wrong: { pinky: 'Pinky only needs 3.', chachu: 'Chachu dealt the cards, so he only needs 2.' } });
  s.write('You need 5. The dealer needs 2, and the third player 3. The jobs move on with every deal.');
}

async function trump(s) {
  hand(s, ['H1', 'H13', 'H9', 'C8', 'D10'], { y: 42 });
  await s.say('Whoever needs 5 looks at their first five cards and picks the <b>trump</b> suit. A trump beats every other suit.');
  button(s, 'H', '\u2665 Hearts', 20, 13, 27);
  button(s, 'C', '\u2663 Clubs', 50, 13, 27);
  button(s, 'D', '\u2666 Diamonds', 80, 13, 29);
  const no = 'You only have one card of that suit.';
  await s.ask('Which suit is best for you?', 'H', { wrong: { C: no, D: no } });
  s.remove(['C', 'D']);
  await s.both(s.move('H', 50, 13, { scale: 1.2 }), s.wait(200));
  s.mark(['H1', 'H13', 'H9']);
  s.write('Three hearts, two of them high. Now hearts are trump, and you play the first card.');
}

async function tricks(s) {
  person(s, 'pinky', 'Pinky', GREEN, 30, 5);
  person(s, 'chachu', 'Chachu', BLUE, 54, 5);
  s.card('C13', 'C13', 30, 20, { w: 14 });
  s.card('C9', 'C9', 54, 20, { w: 14 });
  s.note('trump', 'Trump \u2665', 86, 8, 'gold');
  hand(s, ['D1', 'H8', 'S9'], { y: 48 });
  await s.say('Pinky plays a club. If you have a club you must play it. You have <b>none</b>, so you may play anything.');
  await s.ask('Which card beats the King of clubs?', 'H8', { wrong: { D1: 'An Ace of another suit wins nothing. Only a trump helps now.', S9: 'Not the suit that was led, and no trump. That can\u2019t win.' }, sound: 'card' });
  await s.move('H8', 78, 22, { turn: 5, sound: 'card' });
  s.sound('good');
  await s.stamp('Your trick!', 54, 30);
  s.write('Even a small trump beats a King. Without a trump, the highest card of the <b>first suit</b> wins. Every trick is a point.');
}

async function debts(s) {
  people(s);
  s.note('a', 'needed 5, won 6', 50, 42, 'good small');
  s.note('b', 'needed 3, won 2', 20, 20, 'bad small');
  s.note('c', 'needed 2, won 2', 80, 20, 'small');
  await s.say('The sweet part comes in the next deal. You won one <b>more</b> than you needed. Pinky fell one <b>short</b>.');
  await s.ask('From whom do you take a card?', 'pinky', { wrong: { chachu: 'Chachu won exactly what he needed.' } });
  s.card('debt', '', 20, 20, { w: 13 });
  s.remove(['b', 'a']);
  await s.move('debt', 50, 38, { ms: 700, sound: 'card' });
  await s.flip('debt', 'S1');
  s.sound('good');
  s.write('You take one unseen, and give back a card <b>you</b> choose. A bad one, of course. Most points after the last deal win.');
}

export const scenes = [targets, trump, tricks, debts];
