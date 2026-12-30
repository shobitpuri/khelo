import { BLUE, RED, button, disc, fan, hand, person } from '../shared/lessonparts.js';

const TABLE = ['H13', 'C7', 'S2', 'D9', 'C1'];
const spotOf = k => [16 + k * 17, 18];

async function deal(s, from, to) {
  for (let k = from; k < to; k++) {
    s.card(`t${k}`, '', 50, -14, { w: 14.5 });
    await s.wait(30);
    await s.move(`t${k}`, ...spotOf(k), { ms: 260 });
    await s.flip(`t${k}`, TABLE[k]);
  }
}

async function cards(s) {
  hand(s, ['S1', 'D1'], { y: 49 });
  person(s, 'you', 'You', RED, 18, 49);
  await s.say('You get two <b>secret</b> cards. Two Aces, what a start! No real money, only play chips.');
  await s.say('Then five more are turned over for <b>everybody</b>. First three at once: the flop.');
  await deal(s, 0, 3);
  await s.say('Then the turn, and then the river. Before each one you can bet.');
  await deal(s, 3, 5);
  const no = 'That one doesn\u2019t match your Aces.';
  await s.ask('Your hand is the <b>best five</b> out of all seven. Which card on the table helps you most?', 't4', { wrong: { t0: no, t1: no, t2: no, t3: no } });
  s.mark(['t4', 'S1', 'D1']);
  s.sound('good');
  s.write('Three Aces! Two are yours alone, the third belongs to everybody.');
}

async function duel(s, left, right, winner, ask, why, done) {
  fan(s, 'left', left, 50, 16, { w: 14, label: 'The upper hand' });
  fan(s, 'right', right, 50, 45, { w: 14, label: 'The lower hand' });
  const loser = winner === 'left' ? 'right' : 'left';
  await s.ask(ask, winner, { wrong: { [loser]: why } });
  s.dim(loser);
  s.sound('good');
  await s.say(done);
  s.remove(['left', 'right']);
  await s.wait(260);
}

async function hands(s) {
  await duel(s, ['H13', 'S13', 'D8', 'C5', 'H2'], ['C11', 'D11', 'H4', 'S4', 'D9'], 'right', 'Which hand wins?', 'One pair of Kings is good, but below there are two pairs.', '<b>Two pairs</b> beat one pair. Three of a kind beats both.');
  await duel(s, ['C5', 'H6', 'S7', 'D8', 'C9'], ['D2', 'D5', 'D9', 'D11', 'D13'], 'right', 'And here? Look at the suits.', 'Five in a row is a straight. But the others are all diamonds!', 'Five in a row is a <b>straight</b>. Five of one suit is a <b>flush</b>, and that is better.');
  const order = ['Straight flush', 'Four of a kind', 'Full house: three and two', 'Flush: one suit', 'Straight: five in a row', 'Three of a kind', 'Two pairs', 'Pair', 'High card'];
  order.forEach((name, k) => s.add(`n${k}`, `<span>${k + 1}. ${name}</span>`, k < 5 ? 28 : 77, 9 + (k % 5) * 11, { w: k < 5 ? 50 : 40, cls: `note left small ${k ? '' : 'gold'}` }));
  s.write('That is the order, best first. You find it under All rules too.');
}

async function betting(s) {
  hand(s, ['H4', 'C9'], { y: 48, w: 14 });
  ['S13', 'D12', 'S1'].forEach((id, k) => s.card(`t${k}`, id, 30 + k * 16, 17, { w: 14 }));
  person(s, 'them', 'Chachu', BLUE, 86, 8);
  await s.say('Nobody has bet yet? Then you can <b>check</b>: stay in for nothing. But Chachu puts in 100.');
  disc(s, 'chip', 'var(--leaf)', [86, 8], 8, '', 'over');
  await s.move('chip', 86, 24, { ms: 420, sound: 'chip' });
  button(s, 'call', 'Call 100', 15, 40, 25);
  button(s, 'raise', 'Raise', 15, 53, 25);
  button(s, 'fold', 'Fold', 85, 47, 22);
  await s.ask('You have a 4 and a 9, and nothing fits. What is wise?', 'fold', { wrong: { call: 'Calling means paying 100 to stay in. With this hand?', raise: 'Raising means betting even more. That would be a bold bluff!' }, sound: 'card' });
  s.remove(['call', 'raise', 'fold']);
  await s.move(['H4', 'C9'], 50, 76, { ms: 420 });
  s.write('<b>Fold</b>: you lose nothing more. <b>Call</b> pays the same as the others, <b>raise</b> asks for more. A good bluffer raises with nothing.');
}

async function showdown(s) {
  TABLE.forEach((id, k) => s.card(`t${k}`, id, ...spotOf(k), { w: 14.5 }));
  fan(s, 'mine', ['S1', 'D1'], 27, 51, { w: 13, label: 'Your two Aces' });
  fan(s, 'theirs', ['S13', 'D13'], 73, 51, { w: 13, label: 'Chachu\u2019s two Kings' });
  person(s, 'you', 'You', RED, 27, 35.5);
  person(s, 'them', 'Chachu', BLUE, 73, 35.5);
  await s.say('Everyone who is still in shows their cards.');
  await s.ask('Aces on the left, Kings on the right. Look at the table: who wins?', 'mine', { wrong: { theirs: 'Three Kings are strong. But you have three Aces!' } });
  s.mark('t4');
  s.sound('win');
  await s.stamp('Your pot!', 40, 34);
  s.write('Three Aces beat three Kings. You can also win <b>without showing</b>, if everyone else folds.');
}

export const scenes = [cards, hands, betting, showdown];
