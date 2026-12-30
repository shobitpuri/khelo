import { GAMES } from '../web/app/registry.js';
import { allOf } from '../web/games/shared/choices.js';
import { RULES } from '../web/online/rules.js';

/* Who may play what, and with how many. */

export function startProblem(game, humans, cpus) {
  if (!humans) return 'Waiting for someone to join.';
  if (!game) return 'Pick a game.';
  const { min, max, counts } = RULES[game];
  const { title } = GAMES[game];
  const total = humans + cpus;
  if (total < min) return `${title} needs ${min} players. Add a CPU player or wait for a friend.`;
  if (total > max) return `${title} takes at most ${max} players.`;
  if (counts && !counts.includes(total)) return `${title} is for ${counts.join(', ')} players. You have ${total}.`;
  return '';
}

export function withChoices(options, chosen = {}) {
  return options.map(option => ({ ...option, value: option.key in chosen ? chosen[option.key] : option.value }));
}

export function mayChoose(option, value) {
  if (!option) return false;
  if (option.many) return Number.isInteger(value) && value > 0 && value <= allOf(option);
  if (option.choices) return option.choices.some(([, choice]) => choice === value);
  return typeof value === 'boolean';
}
