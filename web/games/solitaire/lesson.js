const WIDTH = 17;
const TOP = 17;

const heightOf = (hidden, k, y = TOP) => y + hidden * 3.6 + k * 8;

/* A pile of the table: hidden cards first, then the open ones. */
function pile(s, x, hidden, open, y = TOP) {
  for (let k = 0; k < hidden; k++) s.card(`x${x}${k}`, '', x, heightOf(k, 0, y), { w: WIDTH });
  open.forEach((id, k) => s.card(id, id, x, heightOf(hidden, k, y), { w: WIDTH }));
}

async function building(s) {
  pile(s, 18, 2, ['S7']);
  pile(s, 40, 1, ['H6']);
  pile(s, 62, 1, ['C6']);
  pile(s, 84, 1, ['D9']);
  await s.say('On the table you build <b>down</b>, in turns of red and black.');
  const no = { C6: 'Black on black doesn\u2019t work. It needs a red one.', D9: 'A 9 is higher than a 7. You build downwards.' };
  await s.ask('Which card goes onto the black 7?', 'H6', { wrong: no, sound: 'card' });
  await s.move('H6', 18, heightOf(2, 1), { ms: 420, sound: 'card' });
  await s.wait(200);
  await s.flip('x400', 'S12');
  s.write('The red 6 lies on the black 7. And look: a <b>hidden card</b> turned over. Turning those over is what it is all about.');
}

async function kings(s) {
  s.add('empty', '<span></span>', 24, TOP, { w: WIDTH, h: WIDTH * 1.4, cls: 'sheet faded under' });
  pile(s, 50, 1, ['H13', 'S12']);
  pile(s, 76, 2, ['D11']);
  await s.say('You can move several cards at once if they are in order. An <b>empty</b> place only takes a King.');
  await s.ask('Which card may go to the empty place?', 'H13', { wrong: { S12: 'A Queen can\u2019t start a pile. Only a King can.', D11: 'A Jack can\u2019t start a pile. Only a King can.' }, sound: 'card' });
  await s.both(s.move('H13', 24, TOP, { ms: 460 }), s.move('S12', 24, heightOf(0, 1), { ms: 460, sound: 'card' }));
  await s.flip('x500', 'C3');
  s.write('The King takes the Queen along. Now a red Jack could follow: the one on the right fits!');
}

async function home(s) {
  s.add('place', '<span></span>', 84, 17, { w: WIDTH, h: WIDTH * 1.4, cls: 'sheet faded under' });
  s.card('H1', 'H1', 84, 17, { w: WIDTH });
  pile(s, 20, 1, ['H2'], 32);
  pile(s, 42, 2, ['S2'], 32);
  pile(s, 64, 1, ['D13'], 32);
  await s.say('To win you bring every suit <b>home</b>: up from the Ace to the King, one pile for each suit.');
  await s.ask('The Ace of hearts is home. Which card comes next?', 'H2', { wrong: { S2: 'Right number, wrong suit. This pile is for hearts.', D13: 'The King comes last, and this one is a diamond.' }, sound: 'card' });
  await s.move('H2', 84, 17, { ms: 480, sound: 'card' });
  await s.flip('x200', 'C8');
  s.sound('good');
  s.write('Ace, 2, 3\u2026 up to the King. When all four suits are home, you win.');
}

async function pack(s) {
  s.card('deck2', '', 18.8, 18, { w: WIDTH });
  s.card('deck', '', 18, 17, { w: WIDTH, label: 'The pack' });
  pile(s, 60, 1, ['S9'], 32);
  pile(s, 82, 1, ['C5'], 32);
  await s.say('Nothing left to move?');
  await s.ask('Tap the pack for a new card.', 'deck', { sound: 'card' });
  s.card('D8', '', 18, 17, { w: WIDTH });
  await s.wait(40);
  await s.move('D8', 38.5, 17, { ms: 300 });
  await s.flip('D8', 'D8');
  await s.ask('A red 8! Tap it and it goes where it fits.', 'D8', { sound: 'card' });
  await s.move('D8', 60, heightOf(1, 1, 32), { ms: 420, sound: 'card' });
  s.write('That works everywhere: <b>tap</b> a card and it finds its place, or drag it yourself. When the pack runs out, it starts again.');
}

export const scenes = [building, kings, home, pack];
