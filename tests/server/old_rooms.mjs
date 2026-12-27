/* A room saved by an older version, playing a game that Khelo no longer has, still opens. */
import { createRoom } from '../../server/room.js';
import { engines } from '../../server/engines.js';

const person = { id: 'secret', pid: 'p1', name: 'Asha', watch: false, online: true, left: false, done: 0 };
const saved = { key: 'k', settings: { game: 'gone', cpus: 1, level: 2, speed: 'slow', rules: { gone: { cards: 24 } } }, phase: 'game', playing: 'gone', round: 1, seats: [], muted: false, lastPid: 1, people: [person], screens: [], game: { players: [] }, version: 1 };

let state = null;
const room = createRoom({ code: 'BCDF', engines, think: () => null, saved });
room.enter({ post: message => { state = message.state || state; }, close() {}, replaced() {} }, { id: 'secret', name: 'Asha', watch: false, page: 'x' });
const ok = state && state.phase === 'lobby' && state.settings.game === '' && state.players.length === 1;
console.log(`${ok ? 'PASS' : 'FAIL'} the room opens in its lobby, with everyone in it${ok ? '' : ` ${JSON.stringify(state)}`}`);
room.close();
process.exit(ok ? 0 : 1);
