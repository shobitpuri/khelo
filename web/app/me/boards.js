import { esc } from '../../games/shared/util.js';
import { ask } from '../account.js';
import { GAMES } from '../registry.js';
import { clockText, faceHtml, panel, segHtml, variantText } from './parts.js';

/* This week among friends, or everyone. For fun: no ratings, no ranks. */

const WHO = [['friends', 'My friends'], ['everyone', 'Everyone']];
const TIME = [['week', 'This week'], ['all', 'All time']];
const chosen = { who: 'friends', time: 'week', game: '', variant: '' };

const options = [['', 'All games'], ...Object.entries(GAMES).map(([id, { title }]) => [id, title])];
const selectHtml = (name, label, list, value) => `<select name="${name}" aria-label="${label}">${list.map(([id, text]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;

const rowHtml = isPuzzle => ({ name, face, value, more, me }) => `<li class="${me ? 'mine' : ''}">${faceHtml(face)}<span><b>${me ? 'You' : esc(name)}</b><small>${isPuzzle ? clockText(more) : `${more} ${more === 1 ? 'game' : 'games'} together`}</small></span><span class="mevalue"><b>${value}</b><small>${isPuzzle ? 'points' : value === 1 ? 'win' : 'wins'}</small></span></li>`;

const EMPTY = { points: 'No points yet. Finish this puzzle alone and yours show up here.', wins: 'Nobody here yet. Games in a room with others who have an account count.' };

export const boards = {
  tab: 'Boards',
  title: 'Boards',
  load: () => ask(`/board?${new URLSearchParams(chosen)}`),
  html({ kind, rows, variant, variants = [] }) {
    const isPuzzle = kind === 'points';
    chosen.variant = variant || '';
    return panel('', `${selectHtml('game', 'Game', options, chosen.game)}
      ${variants.length > 1 ? selectHtml('variant', 'Kind', variants.map(one => [one, variantText(chosen.game, one)]), variant) : ''}
      ${isPuzzle ? '' : segHtml('who', WHO, chosen.who)}${segHtml('time', TIME, chosen.time)}
      ${isPuzzle ? '<p class="mequiet">Puzzles are compared among friends.</p>' : ''}
      ${rows.length ? `<ul class="melist">${rows.map(rowHtml(isPuzzle)).join('')}</ul>` : `<p>${EMPTY[kind]}</p>`}`);
  },
  choices: {
    game(value) {
      Object.assign(chosen, { game: value, variant: '' });
      return null;
    },
    variant(value) {
      chosen.variant = value;
      return null;
    }
  },
  actions: {
    who({ dataset }) {
      chosen.who = dataset.value;
      return null;
    },
    time({ dataset }) {
      chosen.time = dataset.value;
      return null;
    }
  }
};
