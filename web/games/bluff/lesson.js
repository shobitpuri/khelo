import { BLUE, button, hand, person } from '../shared/lessonparts.js';

const PILE = [50, 19];

const faceDown = (s, names) => Promise.all(names.map(name => s.flip(name, '')));

async function claiming(s) {
  hand(s, ['H13', 'S13', 'D4', 'C9']);
  await s.say('Get rid of all your cards. You put them <b>face down</b> and say what they are.');
  const wrong = { D4: 'That is a 4. This time let\u2019s be honest: tap a King.', C9: 'That is a 9. This time let\u2019s be honest: tap a King.' };
  const first = await s.ask('Pick your two Kings.', ['H13', 'S13'], { wrong });
  s.mark(first);
  const second = first === 'H13' ? 'S13' : 'H13';
  await s.ask('And the other one.', second, { wrong });
  s.mark(first, false);
  await faceDown(s, ['H13', 'S13']);
  await s.both(s.move('H13', 47, PILE[1], { turn: -6 }), s.move('S13', 54, PILE[1], { turn: 5, sound: 'card' }));
  s.note('claim', '\u201cTwo Kings\u201d', 82, 19, 'gold');
  s.write('Nobody sees them. They only hear what you say. You may play <b>1 to 4</b> cards at a time.');
}

async function lying(s) {
  hand(s, ['D4', 'C9', 'H2', 'S11']);
  s.card('p1', '', 47, PILE[1], { w: 15, turn: -6 });
  s.card('p2', '', 53, PILE[1], { w: 15, turn: 5 });
  s.note('claim', 'Kings', 82, 19, 'gold');
  await s.say('Everybody after that must also say <b>Kings</b>, whatever they really play. Or they pass.');
  button(s, 'lie', 'Lie', 16, 13, 22);
  button(s, 'pass', 'Pass', 16, 26, 22);
  const picked = await s.ask('You have no King at all. What do you do?', ['lie', 'pass']);
  s.remove(['lie', 'pass']);
  if (picked === 'pass') await s.say('Safe, but you keep all your cards. The brave ones do this:');
  await s.flip('D4', '');
  await s.move('D4', 50, PILE[1], { turn: 12, sound: 'card' });
  s.note('claim', '\u201cOne King!\u201d', 82, 19, 'gold');
  s.write('It was a 4. Keep a straight face! Lying is allowed, as long as nobody catches you.');
}

async function calling(s) {
  hand(s, ['H9', 'S9', 'D5', 'C12']);
  person(s, 'them', 'Chachu', BLUE, 15, 8);
  ['p1', 'p2', 'p3'].forEach((name, k) => s.card(name, '', 38 + k * 12, PILE[1], { w: 15, turn: (k - 1) * 4 }));
  s.note('claim', '\u201cThree 9s\u201d', 82, 19, 'gold');
  await s.say('Chachu plays three cards and says they are 9s. There are only <b>four</b> of every number.');
  button(s, 'call', 'Bluff!', 88, 31);
  button(s, 'trust', 'I believe it', 16, 31);
  await s.ask('Look at your own cards. Is that true?', 'call', { wrong: { trust: 'You hold two 9s yourself. Then he can\u2019t have three.' }, sound: 'stamp' });
  s.remove(['call', 'trust']);
  for (const [name, id] of [['p1', 'D9'], ['p2', 'C4'], ['p3', 'H11']]) await s.flip(name, id);
  await s.stamp('Caught!', 50, 19);
  await s.move(['p1', 'p2', 'p3'], 15, 18, { ms: 600, scale: 0.5, sound: 'card' });
  s.write('Chachu lied, so he picks up the <b>whole pile</b>. You start the next one, with any number you like.');
}

async function honest(s) {
  hand(s, ['S9', 'D5']);
  person(s, 'them', 'Chachu', BLUE, 15, 8);
  person(s, 'you', 'You', 'var(--p-red)', 85, 48);
  ['p1', 'p2'].forEach((name, k) => s.card(name, '', 44 + k * 12, PILE[1], { w: 15 }));
  s.note('claim', '\u201cTwo 7s\u201d', 82, 19, 'gold');
  await s.say('But careful. This time you call bluff, the cards turn over\u2026');
  await s.flip('p1', 'H7');
  await s.flip('p2', 'C7');
  await s.ask('Both are 7s! Who picks up the pile now?', 'you', { wrong: { them: 'He told the truth. A wrong call costs the one who called.' } });
  await s.move(['p1', 'p2'], 85, 40, { ms: 600, scale: 0.6, sound: 'card' });
  s.write('You do. So call when you are fairly sure. The first one with <b>no cards left</b> wins, unless they are caught on their last play.');
}

export const scenes = [claiming, lying, calling, honest];
