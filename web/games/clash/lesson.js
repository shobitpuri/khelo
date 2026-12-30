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
  await s.tap('On a red 5 the red 9 fits: it has the same colour.', 'R9', 'card');
  await play(s, 'R9');
  s.mark('G5');
  s.write('The green 5 would have worked too: it has the same <b>number</b>. The blue 2 and the yellow 7 don\u2019t fit.');
}

async function actions(s) {
  deal(s, 'G4', ['GS', 'GR', 'GD']);
  person(s, 'next', 'Chachu is next', BLUE, 80, 14);
  await s.say('Some cards do something to the <b>next player</b>.');
  await s.tap('With a <b>+2</b> Chachu must draw two cards.', 'GD', 'card');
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
  await s.tap('You have no blue card and no 8. So you play the wild one.', 'KW', 'card');
  await play(s, 'KW');
  const paints = [['red', RED], ['yellow', YELLOW], ['green', GREEN], ['blue', BLUE]];
  paints.forEach(([name, colour], k) => {
    s.add(name, `<span style="display:block;height:100%;border:.8cqw solid var(--line);border-radius:50%;background:${colour}"></span>`, 70 + (k % 2) * 13, 12 + Math.floor(k / 2) * 13, { w: 11, h: 11, label: `Choose ${name}` });
  });
  await s.tap('Now you choose the colour. You still hold two red cards, so red is best for you.', 'red');
  s.remove(['yellow', 'green', 'blue']);
  await s.move('red', 76, 18, { scale: 1.4 });
  await s.say('Everyone must follow with red, and you have two of them.');
  s.write('The <b>wild +4</b> also makes the next player draw four. Can\u2019t play at all? <b>Draw</b> a card: if it fits, you may play it.');
}

async function lastCard(s) {
  deal(s, 'R2', ['R7', 'G7']);
  button(s, 'call', 'Last card!', 81, 18);
  await s.say('About to have only one card left? You must say so <b>before</b> you play.');
  await s.tap('You call it first…', 'call', 'stamp');
  s.remove('call');
  await s.stamp('Last card!');
  await s.tap('…and then you play the red 7.', 'R7', 'card');
  await play(s, 'R7');
  await s.say('Forget it, and anyone can <b>catch</b> you. Then you draw two cards.');
  await s.tap('Your turn again, and a 7 fits on a 7.', 'G7', 'card');
  await play(s, 'G7', -6);
  s.sound('win');
  s.write('No cards left: you win!');
}

export const scenes = [matching, actions, wild, lastCard];
