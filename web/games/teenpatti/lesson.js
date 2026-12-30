import { GREEN, RED, button, disc, fan, person } from '../shared/lessonparts.js';

const MINE = ['H13', 'S13', 'D5'];

const chip = (s, name, x, y, colour = 'var(--navy)') => disc(s, name, colour, [x, y], 7.4, '', 'over');

async function bet(s, count, from, to, key) {
  for (let k = 0; k < count; k++) {
    chip(s, key + k, ...from);
    await s.wait(30);
    await s.move(key + k, to + k * 8, 18, { ms: 380, sound: 'chip' });
  }
}

async function blindOrSeen(s) {
  MINE.forEach((_, k) => s.card(`c${k}`, '', 34 + k * 16, 46, { w: 15 }));
  person(s, 'you', 'You', RED, 10, 46);
  [26, 34, 42].forEach((x, k) => chip(s, `boot${k}`, x, 18));
  await s.say('Everyone puts in the <b>boot</b> and gets three cards, face down. No real money, only play chips.');
  await s.say('You can bet without looking. That is playing <b>blind</b>, and it is cheap.');
  await bet(s, 1, [10, 46], 54, 'b');
  await s.ask('Or you look. Tap your cards.', ['c0', 'c1', 'c2'], { sound: 'card' });
  for (const [k, id] of MINE.entries()) await s.flip(`c${k}`, id);
  await s.say('Two Kings! But now you are <b>seen</b>, and every bet costs you double.');
  await bet(s, 2, [10, 46], 66, 's');
  s.write('So the brave play blind for half the price, and the clever look first.');
}

async function duel(s, { left, right, ask, winner, why, done }) {
  fan(s, 'left', left, 26, 30, { w: 15, label: 'The left hand' });
  fan(s, 'right', right, 74, 30, { w: 15, label: 'The right hand' });
  const loser = winner === 'left' ? 'right' : 'left';
  await s.ask(ask, winner, { wrong: { [loser]: why } });
  s.dim(loser);
  s.sound('good');
  await s.say(done);
  s.remove(['left', 'right']);
  await s.wait(260);
}

async function hands(s) {
  await duel(s, {
    left: ['H13', 'S13', 'D5'], right: ['C1', 'D12', 'S9'], winner: 'left',
    ask: 'Which hand wins?', why: 'An Ace is high, but two the same are better.', done: 'A <b>pair</b> beats high cards.'
  });
  await duel(s, {
    left: ['H13', 'S13', 'D5'], right: ['C5', 'H6', 'S7'], winner: 'right',
    ask: 'And now?', why: 'A pair is nice, but 5, 6, 7 is a row.', done: 'Three in a row is a <b>run</b>. It beats a pair, and three of one suit too.'
  });
  await duel(s, {
    left: ['D2', 'S2', 'C2'], right: ['H12', 'H13', 'H1'], winner: 'left',
    ask: 'Last one, and it is a hard one.', why: 'A run in one suit is second best. Only one thing is better.', done: 'Three the same is the best of all, even three 2s.'
  });
  const order = [['D2', 'S2', 'C2'], ['H12', 'H13', 'H1'], ['C5', 'H6', 'S7'], ['D3', 'D8', 'D11'], ['H13', 'S13', 'D5'], ['C1', 'D12', 'S9']];
  const names = ['Three the same', 'Run, one suit', 'Run', 'One suit', 'Pair', 'High card'];
  order.forEach((ids, k) => {
    const [x, y] = [19 + (k % 3) * 31, 15 + Math.floor(k / 3) * 30];
    fan(s, `o${k}`, ids, x, y, { w: 10.5 });
    s.note(`n${k}`, `${k + 1}. ${names[k]}`, x, y + 12, 'plain small');
  });
  s.write('That is the order, best first. You find it under All rules too.');
}

async function show(s) {
  person(s, 'you', 'You', RED, 24, 8);
  person(s, 'them', 'Pinky', GREEN, 76, 8);
  fan(s, 'mine', ['C5', 'H6', 'S7'], 24, 28, { w: 14 });
  fan(s, 'theirs', ['', '', ''], 76, 28, { w: 14 });
  await s.say('A bad hand? Tap <b>Pack</b> and you are out, but you lose nothing more. If everybody else packs, you win without showing.');
  button(s, 'show', 'Show', 36, 53, 22);
  button(s, 'pack', 'Pack', 64, 53, 22);
  await s.ask('Only you and Pinky are left. You have a run. What now?', 'show', { wrong: { pack: 'With a run? That would be a pity!' }, sound: 'chip' });
  s.remove(['show', 'pack']);
  fan(s, 'theirs', ['H11', 'C11', 'S4'], 76, 28, { w: 14 });
  s.sound('card');
  await s.wait(700);
  s.sound('win');
  await s.stamp('You win!', 24, 30);
  s.write('A run beats two Jacks, and the pot is yours. With three or more players you can also ask the one before you for a secret <b>side show</b>.');
}

export const scenes = [blindOrSeen, hands, show];
