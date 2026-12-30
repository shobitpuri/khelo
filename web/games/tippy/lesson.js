import { REDUCED } from '../shared/util.js';
import { spot } from '../shared/lessonparts.js';
import { COLOURS } from './engine.js';
import { createModel } from './model.js';
import { fromAbove, inHand, liftedPose, openedPose, shutPose } from './poses.js';

const TOY = [40, 31];
const PINCH_MS = 560;
const CORNER = { red: [1, 1], green: [-1, 1], blue: [-1, -1], yellow: [1, -1] };

/* The folded paper itself, the same as in the game. */
function paper(s, pose) {
  s.add('toy', '<div class="tptoy l-toy"><canvas aria-hidden="true"></canvas><svg viewBox="-130 -130 260 260"></svg></div>', ...TOY, { w: 60, h: 60 });
  const model = createModel(s.el('toy').firstElementChild, { colours: COLOURS.slice(0, 4), onPick() {}, still: REDUCED });
  model.jump(pose);
  s.atEnd(() => model.stop());
  return model;
}

const say = (s, says, count) => says.forEach((text, k) => {
  const [x, y] = says.length > 5 ? [80 + (k % 2) * 11, 8 + Math.floor(k / 2) * 11.5] : [85, 8 + k * 11.5];
  s.add(`say${k}`, `<span>${text}</span>`, x, y, { w: 9.6, cls: `letter small ${k < count ? 'gold' : ''}` });
});

/* Opens and shuts once for every letter or number. */
async function count(s, model, says, way) {
  for (let k = 0; k < says.length; k++) {
    say(s, says, k + 1);
    model.to(shutPose());
    model.push('hop', 1.1);
    s.sound('tick');
    await s.wait(PINCH_MS * 0.34);
    way = 3 - way;
    model.to({ ...openedPose(way), ...fromAbove, tilt: 0.3 });
    await s.wait(PINCH_MS * 0.66);
  }
  model.to({ ...openedPose(way), ...fromAbove });
  return way;
}

const place = (s, name, [x, y], size, label) => spot(s, name, [TOY[0] + x, TOY[1] + y], size, label, 'clear');

async function colour(s) {
  const model = paper(s, { ...shutPose(), ...inHand });
  await s.say('Tippy tippy top, what colour do you want? The folded paper from school.');
  Object.entries(CORNER).forEach(([name, [x, y]]) => place(s, name, [x * 11, y * 11], 19, name));
  const picked = await s.ask('Tap a colour.', Object.keys(CORNER));
  s.remove(Object.keys(CORNER));
  const letters = [...picked.toUpperCase()];
  await count(s, model, letters, 2);
  s.write(`${letters.join(', ')}: the paper opens and shuts <b>${letters.length} times</b>, once for every letter.`);
}

const SEEN = { 2: [10, 6], 3: [-10, 6], 6: [-10, -6], 7: [10, -6] };

async function number(s) {
  const model = paper(s, { ...openedPose(1), ...fromAbove });
  await s.say('Now you see four numbers inside.');
  Object.entries(SEEN).forEach(([n, spotAt]) => place(s, `n${n}`, spotAt, 15, `Number ${n}`));
  const names = Object.keys(SEEN).map(n => `n${n}`);
  const picked = Number((await s.ask('Pick one of them.', names))[1]);
  s.remove(names);
  await count(s, model, Array.from({ length: picked }, (_, k) => String(k + 1)), 1);
  s.write(`It opens and shuts <b>${picked} times</b>, and other numbers may show up.`);
}

const FLAP = 5;

async function fortune(s) {
  const model = paper(s, { ...openedPose(2), ...fromAbove });
  await s.say('Pick a number once more. This time its <b>flap</b> is lifted.');
  place(s, 'flap', [0, 0], 30, 'The middle of the paper');
  await s.ask('Tap the paper.', 'flap');
  s.remove('flap');
  model.to(liftedPose(FLAP));
  s.sound('open');
  await s.wait(900);
  s.add('chit', '<div class="l-fortune"><b>You will find money in an old coat.</b><span>\u2605\u2605\u2605\u2605<i>\u2605</i></span></div>', 50, 31, { w: 62, cls: 'over' });
  s.sound('good');
  s.write('Inside are fortunes, answers or dares, with 1 to 5 <b>stars</b>. The most stars win, but a dare only counts if you do it!');
}

export const scenes = [colour, number, fortune];
