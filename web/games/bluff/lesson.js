import { BLUE, button, hand, person } from '../shared/lessonparts.js';

const PILE = [50, 19];

const faceDown = (s, names) => Promise.all(names.map(name => s.flip(name, '')));

async function claiming(s) {
  hand(s, ['H13', 'S13', 'D4', 'C9']);
  await s.say('Get rid of all your cards. You put them <b>face down</b> and say what they are.');
  await s.tap('You have two Kings. Pick this one…', 'H13');
  s.mark('H13');
  await s.tap('…and the other one.', 'S13');
  s.mark('H13', false);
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
  await s.tap('You have no King at all. You could pass. Or be brave, and <b>lie</b>.', 'lie');
  s.remove(['lie', 'pass']);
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
  await s.tap('But you hold two 9s yourself. So he can’t have three. Call him out!', 'call', 'stamp');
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
  await s.tap('Both are 7s! He told the truth, so the one who called picks up the pile. That is you.', 'you');
  await s.move(['p1', 'p2'], 85, 40, { ms: 600, scale: 0.6, sound: 'card' });
  s.write('So call when you are fairly sure. The first one with <b>no cards left</b> wins, unless they are caught on their last play.');
}

export const scenes = [claiming, lying, calling, honest];
