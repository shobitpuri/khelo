import { RED } from '../shared/lessonparts.js';
import { WHEEL_MS, wheelSvg } from '../shared/remote.js';
import { carSvg } from './car.js';
import { pictureHtml } from './pictures.js';

const offer = (s, name, art, title, sub, x, y, w = 40) => s.add(name, `<span class="l-offer">${pictureHtml(art)}<b>${title}</b><small>${sub}</small></span>`, x, y, { w, label: title });

function road(s, arts, y = 46) {
  const at = arts.map((_, k) => [11 + k * (78 / (arts.length - 1)), y]);
  s.add('road', '<span class="l-road"></span>', 50, y, { w: 104, h: 14, cls: 'under' });
  arts.forEach((art, k) => { if (art) s.add(`r${k}`, pictureHtml(art), ...at[k], { w: 9, cls: 'small' }); });
  return at;
}

const car = (s, [x, y], look = {}) => s.add('car', carSvg({ color: RED, ...look }), x, y - 1, { w: 15, cls: 'over' });

async function choosing(s) {
  await s.say('This is the road through life, from school to your favourite chair. Whoever is <b>richest</b> at the end wins.');
  offer(s, 'college', 'cap', 'College', 'Pay \u20b91 lakh, earn more later', 27, 30);
  offer(s, 'work', 'office', 'Work', 'A job and a salary now', 73, 30);
  const picked = await s.ask('The first choice is yours.', ['college', 'work']);
  s.dim(picked === 'college' ? 'work' : 'college');
  s.sound('good');
  s.write(picked === 'college' ? 'Clever: it costs money and time, but the jobs pay better. You may become a doctor or a pilot.' : 'Money from the first day! You may open a chai stall or play at weddings.');
}

async function driving(s) {
  const at = road(s, ['', 'bolt', 'rupee', 'paw', 'house', 'clover']);
  car(s, at[0]);
  const wheel = spins => wheelSvg({ key: 'lesson', n: spins ? 3 : 1, spins });
  s.add('wheel', `<span class="l-wheel">${wheel(0)}</span>`, 24, 19, { w: 33, label: 'The wheel' });
  await s.say('Spin the wheel, and drive that far.');
  await s.ask('Tap the wheel.', 'wheel', { sound: 'tick' });
  s.html('wheel', `<span class="l-wheel">${wheel(1)}</span>`);
  await s.wait(WHEEL_MS + 150);
  for (const k of [1, 2, 3]) {
    await s.move('car', at[k][0], at[k][1] - 1, { ms: 380, sound: 'piece' });
    if (k === 2) {
      s.note('pay', '+\u20b91 lakh', 70, 20, 'big good');
      s.sound('good');
    }
  }
  s.write('A 3! You passed a <b>payday</b> on the way, so you get your salary. At a red stop sign you always stop, whatever you spun.');
}

async function squaresOnTheRoad(s) {
  offer(s, 'paw', 'paw', 'Pet', '', 18, 17, 27);
  offer(s, 'bolt', 'bolt', 'Action card', '', 50, 17, 27);
  offer(s, 'house', 'house', 'House', '', 82, 17, 27);
  offer(s, 'clover', 'clover', 'Lucky wheel', '', 34, 45, 27);
  offer(s, 'ring', 'ring', 'Wedding', '', 66, 45, 27);
  await s.say('Every square brings something else.');
  const wrong = { paw: 'A pet is worth \u20b91 lakh at the end, and good company.', bolt: 'An action card surprises you, and is worth \u20b91 lakh at the end.', house: 'You buy a house now and sell it later, for more or for less.', ring: 'At the wedding everyone gives you money.' };
  await s.ask('Pick your numbers, and with luck you win \u20b92 lakh at once. Which one is that?', 'clover', { wrong });
  s.sound('good');
  s.write('The clover: pick two numbers, everyone else gets one. Tap <b>\u21ba</b> if you want to look at the others.');
}

async function theEnd(s) {
  const at = road(s, ['tree', 'pram', 'house', 'cat', '', 'chair'], 50);
  car(s, at[0], { married: true, kids: 2, pets: 1 });
  await s.move('car', at[5][0], at[5][1] - 1, { ms: 1500 });
  s.sound('good');
  await s.say('Retired at last! The <b>first</b> one there gets \u20b94 lakh. Then everything you own is counted.');
  offer(s, 'kids', 'pram', 'Two children', '\u20b950,000 each', 27, 21);
  offer(s, 'cards', 'bolt', 'Two action cards', '\u20b91 lakh each', 73, 21);
  await s.ask('Which is worth more at the end?', 'cards', { wrong: { kids: 'Priceless, of course. But in this game it is \u20b91 lakh for both.' } });
  s.sound('good');
  s.write('Two lakh. Houses are sold, and loans cost <b>\u20b960,000</b> each to pay back. The richest one wins, and everyone has a story to tell.');
}

export const scenes = [choosing, driving, squaresOnTheRoad, theEnd];
