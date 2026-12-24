import assert from 'node:assert';
import { youGrammar } from '../../web/games/shared/wording.js';

const SAID = {
  'You wins round 2': 'You win round 2',
  'You is out': 'You are out',
  'Chachu cuts. You picks up 3 cards': 'Chachu cuts. You pick up 3 cards',
  "You's turn.": 'Your turn.',
  'Bittu takes a card from You, who fell short.': 'Bittu takes a card from you, who fell short.',
  'You caught Pinky bluffing. Pinky picks up 4 cards': 'You caught Pinky bluffing. Pinky picks up 4 cards',
  'You passes.': 'You pass.',
  'Asha wins!': 'Asha wins!'
};
for (const [text, wanted] of Object.entries(SAID)) assert.equal(youGrammar(text), wanted);
console.log('wording: You is always spoken to properly');
