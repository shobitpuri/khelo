import { createPlayback } from '../../web/online/playback.js';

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
  finish[0].done();
  await settle();
  check('a device that falls behind jumps to the present', log.join() === 'play 0,apply 5', log);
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
  check('a hidden page never plays moves', log.join() === 'apply 1,apply 2', log);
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
