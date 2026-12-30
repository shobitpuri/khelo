import { hand } from '../shared/lessonparts.js';

const FLOOR_Y = 17;

const floor = (s, ids) => hand(s, ids, { y: FLOOR_Y, w: 14 });
const allTo = (s, names) => s.move(names, 114, 32, { ms: 560, scale: 0.5, sound: 'card' });

async function capturing(s) {
  floor(s, ['D4', 'C5', 'S8']);
  hand(s, ['H9', 'C11', 'D3']);
  await s.say('Cards lie open on the floor, and you <b>capture</b> them with a card worth the same. Ace is 1, Jack 11, Queen 12, King 13.');
  await s.ask('Which of your cards takes the 4 <b>and</b> the 5?', 'H9', { wrong: { C11: 'A Jack is 11. The 4 and the 5 make 9.', D3: 'A 3 is too little. The 4 and the 5 make 9.' }, sound: 'card' });
  s.mark(['D4', 'C5']);
  await s.move('H9', 42, FLOOR_Y + 4, { ms: 480, sound: 'card' });
  await s.wait(350);
  await allTo(s, ['D4', 'C5', 'H9']);
  s.write('4 + 5 = 9. All three cards are yours now. If you can\u2019t take anything, you leave a card on the floor.');
}

async function houses(s) {
  floor(s, ['D6', 'S2']);
  hand(s, ['C5', 'H11', 'D3']);
  await s.say('You can also build a <b>house</b> of 9 to 13, and capture it on a later turn. You must keep the card that takes it.');
  await s.ask('You keep the Jack, worth 11. Which card makes a house of 11 with the 6?', 'C5', { wrong: { H11: 'That one you need later, to take the house.', D3: '6 + 3 is 9, and you have no 9 to take it with.' }, sound: 'card' });
  await s.move('C5', 45, FLOOR_Y + 2, { turn: 6, sound: 'card' });
  s.note('house', 'House of 11', 42, 33, 'gold over');
  await s.say('But be quick: anyone with a Jack can take your house, and others can <b>raise</b> it with another card.');
  await s.ask('Your turn comes round again. Take it!', 'H11', { sound: 'card' });
  await s.move('H11', 42, FLOOR_Y + 3, { sound: 'card' });
  s.remove('house');
  await allTo(s, ['D6', 'C5', 'H11']);
  s.sound('good');
  s.write('Two houses of the same number join into one that nobody can raise any more: it is <b>fixed</b>.');
}

async function sweep(s) {
  floor(s, ['S7', 'D3']);
  hand(s, ['C10', 'H7', 'S12']);
  await s.say('The best thing that can happen: you clear the <b>whole floor</b> with one card.');
  await s.ask('Which card takes everything?', 'C10', { wrong: { H7: 'That only takes the 7. The 3 stays behind.', S12: 'A Queen is 12. The floor makes 10.' }, sound: 'card' });
  await s.move('C10', 50, FLOOR_Y + 4, { ms: 480, sound: 'card' });
  await allTo(s, ['S7', 'D3', 'C10']);
  s.sound('good');
  await s.stamp('Seep! +50', 50, 20);
  s.write('An empty floor is a <b>Seep</b>, and worth 50 points. Only the very last play of the game doesn\u2019t count.');
}

async function points(s) {
  s.card('S13', 'S13', 24, 24, { w: 18 });
  s.card('H1', 'H1', 50, 24, { w: 18 });
  s.card('D10', 'D10', 76, 24, { w: 18 });
  await s.say('At the end you count the cards you captured. Every <b>spade</b> is worth its number, and most others are worth nothing.');
  await s.ask('Which of these is worth the most?', 'S13', { wrong: { H1: 'Aces are worth 1.', D10: 'The 10 of diamonds is special, but only worth 6.' } });
  s.note('p1', '13', 24, 45, 'gold');
  s.note('p2', '1', 50, 45);
  s.note('p3', '6', 76, 45);
  s.write('There are 100 points in the pack. Most points win. At the start one player <b>bids</b> 9 to 13, and their first move must use that number.');
}

export const scenes = [capturing, houses, sweep, points];
