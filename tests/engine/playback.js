import { currentTempo } from '../../web/games/shared/tempo.js';
import { createPlayback, createTiming, tempoFor } from '../../web/online/playback.js';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const settle = () => new Promise(done => setTimeout(done, 5));

function setup({ hidden = () => false } = {}) {
  const log = [];
  const finish = [];
  const playback = createPlayback({
    play: move => new Promise((done, fail) => {
      log.push(`play ${move.t}`);
      finish.push({ done, fail });
    }),
    apply: state => log.push(`apply ${state}`),
    announce: event => log.push(`tell ${event}`),
    hidden
  });
  return { log, finish, playback };
}

{
  const { log, finish, playback } = setup();
  playback.state(1);
  playback.move({ t: 'roll' });
  playback.state(2);
  await settle();
  check('a state waits for the move before it', log.join() === 'apply 1,play roll', log);
  finish[0].done();
  await settle();
  check('then the state is applied', log.join() === 'apply 1,play roll,apply 2', log);
}

{
  const { log, finish, playback } = setup();
  playback.move({ t: 'walk' });
  playback.state(1);
  playback.state(2);
  playback.state(3);
  finish[0].done();
  await settle();
  check('only the newest waiting state is applied', log.join() === 'play walk,apply 3', log);
}

{
  const { log, finish, playback } = setup();
  playback.move({ t: 'a' });
  playback.state(1);
  playback.move({ t: 'b' });
  playback.state(2);
  finish[0].done();
  await settle();
  finish[1].done();
  await settle();
  check('moves and states keep their order', log.join() === 'play a,apply 1,play b,apply 2', log);
}

{
  const { log, finish, playback } = setup();
  for (let i = 0; i < 6; i++) {
    playback.move({ t: i });
    playback.state(i);
  }
  for (let i = 0; i < 6; i++) {
    finish[i].done();
    await settle();
  }
  check('a device that falls behind still sees every move', log.join() === 'play 0,apply 0,play 1,apply 1,play 2,apply 2,play 3,apply 3,play 4,apply 4,play 5,apply 5', log);
}

{
  const timing = createTiming();
  const log = [];
  const playback = createPlayback({ play: async move => { log.push([move.t, currentTempo()]); }, apply: () => {}, announce: () => {}, hidden: () => false, timing });
  const start = Date.now();
  for (let i = 0; i < 10; i++) timing.arrived(Date.now() - 100);
  playback.move({ t: 'on time' }, start - 100);
  await new Promise(done => setTimeout(done, 80));
  playback.move({ t: 'late' }, start - 4000);
  await new Promise(done => setTimeout(done, 400));
  check('on time plays at normal speed, late plays faster', log[0][1] === 1 && log[1][1] > 1.5, log);
  check('and the speed goes back to normal', currentTempo() === 1, currentTempo());
}

{
  const timing = createTiming(() => 5000);
  for (const trip of [100, 130, 90, 110, 900]) timing.arrived(5000 - trip);
  check('one freeze does not make everything wait', timing.fastest() === 90 && timing.cushion() <= 60, [timing.fastest(), timing.cushion()]);
  check('tempo grows with how late it is', tempoFor(0) === 1 && tempoFor(800) > 1.2 && tempoFor(3000) > tempoFor(800) && tempoFor(60000) < 3);
}

{
  const { log, finish, playback } = setup();
  playback.move({ t: 'walk' });
  for (let i = 0; i < 9; i++) playback.event(i);
  playback.state(1);
  finish[0].done();
  await settle();
  check('sounds and banners wait for the move, and never count as falling behind', log.join() === 'play walk,tell 0,tell 1,tell 2,tell 3,tell 4,tell 5,tell 6,tell 7,tell 8,apply 1', log);
}

{
  const { log, playback } = setup({ hidden: () => true });
  playback.move({ t: 'a' });
  playback.state(1);
  playback.move({ t: 'b' });
  playback.state(2);
  await settle();
  check('a hidden page never plays moves, and ends on the newest state', log.join() === 'apply 2', log);
}

{
  const { log, finish, playback } = setup();
  playback.move({ t: 'broken' });
  playback.state(1);
  finish[0].fail(new Error('no such token'));
  await settle();
  check('a move that fails does not stop the game', log.join() === 'play broken,apply 1', log);
}

{
  const { log, finish, playback } = setup();
  playback.move({ t: 'a' });
  playback.move({ t: 'b' });
  playback.state(1);
  playback.clear();
  finish[0].done();
  await settle();
  check('clearing forgets what was waiting', log.join() === 'play a', log);
}

process.exit(failed ? 1 : 0);
