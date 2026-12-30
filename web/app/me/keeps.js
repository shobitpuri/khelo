import { app } from '../../online/core.js';
import { esc } from '../../games/shared/util.js';
import { ask } from '../account.js';
import { LABELS, labelArt } from '../labels.js';
import { GAMES } from '../registry.js';
import { whenText } from './parts.js';

/* Games in rooms that wait for another day. */

export const labelHtml = game => `<span class="melabel on-${LABELS[game].colour}">${labelArt(game)}</span>`;

const others = seats => seats.filter(({ me }) => !me).map(({ name }) => name);

function withText(seats) {
  const names = others(seats);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '';
}

const keepHtml = ({ id, game, seats, saved, live, old }) => `<li>${labelHtml(game)}<span><b>${GAMES[game].title}</b><small>With ${esc(withText(seats))}, ${live ? 'being played now' : whenText(saved)}</small>${old ? '<small>Khelo changed since then, so it can\u2019t go on.</small>' : ''}</span>
  ${old ? '' : `<button type="button" class="mesmall main" data-do="goOn" data-id="${id}" data-live="${live}">${live ? 'Join' : 'Go on'}</button>`}<button type="button" class="mesmall" data-do="dropKeep" data-id="${id}" aria-label="Take ${GAMES[game].title} off my list">✕</button></li>`;

export const keepsHtml = keeps => `<ul class="melist megames">${keeps.map(keepHtml).join('')}</ul>`;

export const keepActions = {
  goOn({ dataset }) {
    if (dataset.live) {
      location.href = `${location.pathname}?room=${dataset.live}`;
      return;
    }
    app.wantedKeep = dataset.id;
    location.hash = 'table';
  },
  async dropKeep({ dataset }) {
    await ask('/keeps', { leave: dataset.id });
    return null;
  }
};
