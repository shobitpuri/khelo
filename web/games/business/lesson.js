import { BLUE, RED, button, person, token } from '../shared/lessonparts.js';
import { GROUPS, SQUARES, fmt } from './board.js';
import { deedHtml } from './deed.js';
import { houseArt, placeArt } from './places.js';

const me = { name: 'You', color: RED };
const nameOf = i => SQUARES[i].name;

/* A few squares of the board, in a row. */
function street(s, squares, y = 17, w = 18.6) {
  const at = {};
  squares.forEach((i, k) => {
    const sq = SQUARES[i];
    const strip = sq.g ? GROUPS[sq.g].c : 'var(--card)';
    at[i] = [50 + (k - (squares.length - 1) / 2) * w, y];
    s.add(`sq${i}`, `<span class="l-street" style="--g:${strip}"><i></i>${placeArt(sq.name)}<b>${sq.name}</b></span>`, ...at[i], { w: w - 0.6, h: 27, cls: 'under', label: sq.name });
  });
  return at;
}

const deed = (s, i, more = {}) => s.add('deed', deedHtml({ i, owner: null, houses: 0, set: false, mort: false, ...more }, { short: true }), 30, 46.5, { w: 44, cls: 'small' });

async function buying(s) {
  const at = street(s, [0, 1, 2, 3, 4]);
  token(s, 'mine', RED, at[0][0], 17, 7);
  s.note('cash', `You have ${fmt(15000)}`, 78, 40);
  await s.say('Buy cities, collect rent, and don\u2019t go broke. You start with \u20b915,000.');
  await s.hop('mine', [at[1], at[2], at[3]]);
  s.sound('card');
  s.remove('cash');
  deed(s, 3);
  button(s, 'buy', `Buy for ${fmt(1200)}`, 80, 40, 34);
  button(s, 'leave', 'Don\u2019t buy', 80, 53, 34);
  await s.ask('You land on Ranchi, and nobody owns it. Buy it!', 'buy', { wrong: { leave: 'Then it goes to an <b>auction</b> and somebody else may get it cheap. Try buying it.' }, sound: 'stamp' });
  s.remove(['buy', 'leave']);
  deed(s, 3, { owner: me });
  await s.stamp('Sold!', 76, 44);
  s.write('Ranchi is yours. If you <b>don\u2019t</b> want a city, everyone can bid for it.');
}

async function rent(s) {
  const at = street(s, [1, 2, 3, 4, 5]);
  person(s, 'you', 'You', RED, 69, 40);
  person(s, 'them', 'Chachu', BLUE, 69, 54);
  deed(s, 3, { owner: me });
  token(s, 'rival', BLUE, at[1][0], 17, 7);
  await s.say('Now the good part. Chachu rolls, and lands on <b>your</b> city.');
  await s.hop('rival', [at[2], at[3]]);
  await s.ask('Who gets the rent?', 'you', { wrong: { them: 'Chachu is the guest here, so Chachu pays.' } });
  s.note('money', fmt(120), 69, 54, 'gold over');
  await s.move('money', 69, 40, { ms: 700, sound: 'chip' });
  s.remove('money');
  s.note('plus', `+${fmt(120)}`, 91, 40, 'good small');
  s.note('minus', `\u2212${fmt(120)}`, 91, 54, 'bad small');
  s.write('Whoever lands on a city pays its owner. Passing or landing on <b>Start</b> pays everyone \u20b91,500.');
}

async function sets(s) {
  street(s, [1, 3, 10], 17, 26);
  s.note('n1', 'Yours', 24, 37, 'good small');
  s.note('n3', '?', 50, 37, 'small');
  s.note('n10', '?', 76, 37, 'small');
  await s.say('Cities come in colours. Own <b>every city of one colour</b>, and its rent doubles.');
  await s.ask(`You own ${nameOf(1)}. Which city completes the brown set?`, 'sq3', { wrong: { sq10: 'Lucknow is pink. Look at the stripe on top.' } });
  s.note('n3', 'Yours', 50, 37, 'good small');
  await s.stamp('Rent \u00d7 2', 50, 46);
  button(s, 'build', 'Build a house', 37, 51);
  await s.ask('With a full set you can also build. Try it.', 'build', { sound: 'stamp' });
  s.remove(['build', 'n1', 'n3', 'n10']);
  s.add('h1', houseArt(), 24, 38, { w: 9 });
  s.add('h3', houseArt(), 50, 38, { w: 9 });
  s.sound('good');
  s.write('Up to four houses and then a hotel, evenly across the set. Each one makes the rent <b>much</b> higher.');
}

async function winning(s) {
  const at = street(s, [7, 8, 9, 10, 11]);
  token(s, 'mine', RED, 7, 48, 7);
  s.die(30, 47, 'd1');
  s.die(44, 47, 'd2');
  await s.say('Roll a <b>double</b> and you roll again. But three doubles in a row send you to jail.');
  await s.both(s.roll(4, 'd1'), s.roll(4, 'd2'));
  await s.stamp('Double!', 72, 47);
  await s.move('mine', ...at[9], { ms: 600, sound: 'piece' });
  await s.say('Jail also comes from some cards. Pay \u20b9500, use a card or roll a double to get out.');
  s.remove(['d1', 'd2']);
  button(s, 'trade', 'Trade', 24, 46);
  button(s, 'mortgage', 'Mortgage', 50, 46);
  button(s, 'cry', 'Cry', 76, 46);
  await s.ask('Short of money? What can you do?', ['trade', 'mortgage'], { wrong: { cry: 'Understandable, but the bank doesn\u2019t care.' } });
  s.write('You can <b>trade</b> with others or <b>mortgage</b> a city: the bank lends you half its price. Can\u2019t pay at all? You are out. The <b>last one left</b> wins.');
}

export const scenes = [buying, rent, sets, winning];
