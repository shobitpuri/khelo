import { app } from '../online/core.js';
import { phone } from '../online/phone.js';
import { RULES } from '../online/rules.js';
import { gameHere } from './view.js';

/* What is played on this device now: on one screen, or in a room. */

const levelOf = (id, level) => (RULES[id].levels && level) || 0;

function onOneScreen() {
  const { id, table, engine } = gameHere() || {};
  const G = table && table.game;
  if (!G || !G.started) return null;
  const people = G.players.filter(player => !player.cpu).length;
  return { id, G, how: 'one', key: String(G.started), level: levelOf(id, G.level), people, cpus: G.players.length - people, over: engine.turnOf(G) < 0, seat: G.players.findIndex(player => !player.cpu), room: '', counts: true };
}

function inRoom() {
  const { state } = phone;
  if (!state || state.phase !== 'game' || !state.seated) return null;
  const G = state.game.view;
  const people = state.seats.length;
  return { id: state.playing, G, how: state.table ? 'own' : 'big', key: `${state.code} ${state.game.round}`, level: levelOf(state.playing, state.settings.level), people, cpus: G.players.length - people, over: state.over, seat: state.game.seat, room: state.code, counts: state.host };
}

export function playingNow() {
  if (!app.available) return null;
  if (app.mode === 'phone') return inRoom();
  return app.mode ? null : onOneScreen();
}
