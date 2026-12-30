import { AWARDS, progressOf } from '../../engine/awards.js';
import { esc } from '../../games/shared/util.js';
import { pictureHtml } from '../../games/zindagi/pictures.js';
import { ask, me } from '../account.js';
import { GAMES } from '../registry.js';
import { keepActions, keepsHtml, labelHtml } from './keeps.js';
import { clockText, faceHtml, panel, timeText, variantText, whenText } from './parts.js';

/* My page: games that wait, my numbers, achievements, best points, and what I played last. */

const FEW = 8;
let all = false;

const tile = (value, name) => `<li><b>${value}</b><small>${name}</small></li>`;

const tilesHtml = ({ plays, wins, seconds, today }) => `<ul class="metiles">${tile(plays, plays === 1 ? 'game' : 'games')}${tile(wins, wins === 1 ? 'win' : 'wins')}${tile(timeText(seconds), 'played')}${tile(today, today === 1 ? 'day in a row' : 'days in a row')}</ul>`;

function awardHtml({ id, title, text, picture }, progress, got) {
  const { now, goal } = progress.find(entry => entry.id === id);
  const left = got ? '' : `<span class="mebar" style="--part:${(100 * now / goal).toFixed(0)}%" role="img" aria-label="${now} of ${goal}"></span>`;
  return `<li class="${got ? 'got' : ''}">${pictureHtml(picture)}<b>${title}</b><small>${text}</small>${left}</li>`;
}

function awardsHtml(numbers, awards) {
  const got = new Set(awards.map(({ award }) => award));
  const progress = progressOf(numbers);
  const nearness = ({ id }) => {
    const { now, goal } = progress.find(entry => entry.id === id);
    return got.has(id) ? 2 : now / goal;
  };
  const sorted = [...AWARDS].sort((a, b) => nearness(b) - nearness(a));
  const shown = all ? sorted : sorted.slice(0, FEW);
  return panel(`Achievements <small>${got.size} of ${AWARDS.length}</small>`, `<ul class="meawards">${shown.map(award => awardHtml(award, progress, got.has(award.id))).join('')}</ul>${all ? '' : '<button type="button" class="m-go quiet" data-do="all">Show all</button>'}`);
}

const bestHtml = ({ game, variant, points, seconds }) => `<li>${labelHtml(game)}<span><b>${GAMES[game].title}</b><small>${variantText(game, variant)}</small></span><span class="mevalue"><b>${points}</b><small>${clockText(seconds)}</small></span></li>`;

const ENDS = { 1: ['Won', 'won'], 0: ['Draw', ''], '-1': ['', ''] };
const PLACES = ['', '1st', '2nd', '3rd'];

function endText({ result, place, players }) {
  if (result === null) return 'Played';
  if (result >= 0) return ENDS[result][0];
  return players > 2 ? PLACES[place] || `${place}th` : 'Lost';
}

function withText({ seats, players }) {
  if (seats) return seats.filter(seat => !seat.me).map(({ name }) => esc(name)).join(', ');
  return players > 1 ? 'One screen' : 'Alone';
}

const playHtml = play => `<li>${labelHtml(play.game)}<span><b>${GAMES[play.game].title}</b><small>${withText(play)}, ${whenText(play.at)}</small></span><span class="mevalue"><b class="${play.result === 1 ? 'won' : ''}">${endText(play)}</b></span></li>`;

export const scores = {
  tab: 'You',
  get title() { return me().name; },
  async load() {
    const [mine, { keeps }] = await Promise.all([ask('/scores'), ask('/keeps')]);
    return { ...mine, keeps };
  },
  html({ numbers, awards, bests, history, keeps }) {
    const known = history.filter(({ game }) => GAMES[game]);
    return [
      keeps.length ? panel('Go on with', keepsHtml(keeps)) : '',
      panel('', `<div class="mehead">${faceHtml(me().face)}${tilesHtml(numbers)}</div>`),
      awardsHtml(numbers, awards),
      bests.length ? panel('Best points', `<ul class="melist">${bests.filter(({ game }) => GAMES[game]).map(bestHtml).join('')}</ul>`) : '',
      panel('Last games', known.length ? `<ul class="melist">${known.map(playHtml).join('')}</ul>` : '<p>The games you finish show up here.</p>')
    ].join('');
  },
  left: () => { all = false; },
  actions: {
    ...keepActions,
    all() {
      all = true;
      return null;
    }
  }
};

export const games = {
  title: 'Go on with',
  load: () => ask('/keeps'),
  html: ({ keeps }) => panel('', keeps.length ? keepsHtml(keeps) : '<p>No game is waiting. In a room, the host can keep a game for another day, and a game that everybody leaves is kept by itself.</p>'),
  actions: keepActions
};
