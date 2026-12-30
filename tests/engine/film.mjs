/* The clock behind the lessons: the same film at any speed, and any moment can be found. */
import { clockText, createClock, placeAt, startOf } from '../../web/games/shared/film.js';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail);
}

async function story(clock, log) {
  const say = word => log.push(`${word} at ${clock.now()}`);
  say('start');
  await clock.wait(300);
  say('one');
  await Promise.all([clock.wait(500).then(() => say('long')), clock.wait(200).then(() => say('short'))]);
  say('both');
  await clock.wait(0);
  say('end');
}

async function told(steps) {
  const clock = createClock();
  const log = [];
  story(clock, log);
  for (const time of steps) await clock.goTo(time);
  return log.join(', ');
}

const wanted = 'start at 0, one at 300, short at 500, long at 800, both at 800, end at 800';
check('in one go', await told([2000]) === wanted, await told([2000]));
check('in small steps, it is the same', await told(Array.from({ length: 200 }, (_, k) => k * 7)) === wanted);
check('it stands still in between', await told([350]) === 'start at 0, one at 300');

const clock = createClock();
story(clock, []);
check('it knows how long it takes', await clock.toTheEnd() === 800);

const stopped = createClock();
const log = [];
story(stopped, log);
stopped.stop();
await stopped.goTo(5000);
check('a scene that is over does nothing more', log.length === 1, log);

const lengths = [1000, 2000, 500];
check('finds the scene of a moment', JSON.stringify([0, 999, 1000, 2999, 3000, 3500].map(time => Object.values(placeAt(lengths, time)))) === '[[0,0],[0,999],[1,0],[1,1999],[2,0],[2,500]]');
check('knows where a scene starts', startOf(lengths, 2) === 3000 && startOf(lengths, 3) === 3500);
check('writes the time', clockText(0) === '0:00' && clockText(61900) === '1:01');
console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
