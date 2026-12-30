import { BLUE, GREEN, RED, YELLOW, button, person } from '../shared/lessonparts.js';
import { clashFace } from './engine.js';

const TABLE = [50, 18];
const HAND_Y = 48;

const WIDTH = 16;
const put = (s, name, id, x, y, more) => s.card(name, '', x, y, { w: WIDTH, face: clashFace(id), label: clashFace(id).name, ...more });

function deal(s, top, hand) {
  put(s, 'top', top, ...TABLE, { cls: 'under' });
  hand.forEach((id, k) => put(s, id, id, 50 + (k - (hand.length - 1) / 2) * 19.5, HAND_Y));
}

const play = (s, id, turn = 5) => s.move(id, ...TABLE, { turn, sound: 'card' });

async function matching(s) {
  deal(s, 'R5', ['B2', 'R9', 'G5', 'Y7']);
  await s.say('Get rid of all your cards. Play one that has the same <b>colour</b> as the top card, or the same <b>number</b>.');
  const wrong = { B2: 'Blue 2 has another colour and another number.', Y7: 'Yellow 7 has another colour and another number.' };
  const first = await s.ask('The top card is a red 5. Which card can you play?', ['R9', 'G5'], { wrong, sound: 'card' });
  await play(s, first);
  const other = first === 'R9' ? 'G5' : 'R9';
  await s.say(first === 'R9' ? 'Red on red. Right!' : 'A 5 on a 5. Right!');
  s.mark(other);
  s.write(first === 'R9' ? 'The green 5 would have worked too: it has the same number.' : 'The red 9 would have worked too: it has the same colour.');
}

async function actions(s) {
  deal(s, 'G4', ['GS', 'GR', 'GD']);
  person(s, 'next', 'Chachu is next', BLUE, 80, 14);
  await s.say('Some cards do something to the <b>next player</b>.');
  await s.ask('Make Chachu draw two cards.', 'GD', { wrong: { GS: 'That is Skip: the next player only misses a turn.', GR: 'That is Reverse: the game goes the other way round.' }, sound: 'card' });
  await play(s, 'GD');
  for (const k of [0, 1]) {
    s.card(`draw${k}`, '', 16, 18, { w: WIDTH });
    await s.move(`draw${k}`, 78 + k * 7, 35, { ms: 380, scale: 0.6, sound: 'card' });
  }
  await s.stamp('+2', 76, 18);
  await s.say('Chachu draws two <b>and</b> misses a turn.');
  s.write('<b>Ø</b> skips the next player. <b>⇄</b> turns the game round.');
  s.mark(['GS', 'GR']);
}

async function wild(s) {
  deal(s, 'B8', ['R3', 'R6', 'KW', 'Y1']);
  await s.say('Nothing fits? A <b>wild</b> card goes on anything.');
  await s.ask('Play the wild card.', 'KW', { wrong: { R3: 'Red doesn\u2019t go on a blue 8.', R6: 'Red doesn\u2019t go on a blue 8.', Y1: 'Yellow doesn\u2019t go on a blue 8.' }, sound: 'card' });
  await play(s, 'KW');
  const paints = [['red', RED], ['yellow', YELLOW], ['green', GREEN], ['blue', BLUE]];
  paints.forEach(([name, colour], k) => {
    s.add(name, `<span style="display:block;height:100%;border:.8cqw solid var(--line);border-radius:50%;background:${colour}"></span>`, 70 + (k % 2) * 13, 12 + Math.floor(k / 2) * 13, { w: 11, h: 11, label: `Choose ${name}` });
  });
  await s.ask('Now you choose the colour. You still hold two red cards: which one is best for you?', 'red', { wrong: { yellow: 'You only have one yellow card.', green: 'You have no green card at all.', blue: 'You have no blue card at all.' } });
  s.remove(['yellow', 'green', 'blue']);
  await s.move('red', 76, 18, { scale: 1.4 });
  await s.say('Everyone must follow with red, and you have two of them.');
  s.write('The <b>wild +4</b> also makes the next player draw four. Can\u2019t play at all? <b>Draw</b> a card: if it fits, you may play it.');
}

async function lastCard(s) {
  deal(s, 'R2', ['R7', 'G7']);
  button(s, 'call', 'Last card!', 81, 18);
  await s.say('About to have only one card left? You must say so <b>before</b> you play.');
  await s.ask('Call it!', 'call', { wrong: { R7: 'Wait! Say \u201cLast card!\u201d first.', G7: 'Wait! Say \u201cLast card!\u201d first.' }, sound: 'stamp' });
  s.remove('call');
  await s.stamp('Last card!');
  await s.ask('Now play the red 7.', 'R7', { wrong: { G7: 'Green doesn\u2019t go on a red 2. Keep it for the 7.' }, sound: 'card' });
  await play(s, 'R7');
  await s.say('Forget it, and anyone can <b>catch</b> you. Then you draw two cards.');
  await s.ask('It is your turn again. Finish!', 'G7', { sound: 'card' });
  await play(s, 'G7', -6);
  s.sound('win');
  s.write('No cards left: you win!');
}

export const scenes = [matching, actions, wild, lastCard];
