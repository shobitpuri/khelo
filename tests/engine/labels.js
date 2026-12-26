import assert from 'node:assert';
import { GAMES } from '../../web/app/registry.js';
import { LABELS, labelArt } from '../../web/app/labels.js';

const COLOURS = ['red', 'gold', 'teal', 'navy', 'rani', 'leaf'];

assert.deepEqual(Object.keys(LABELS).sort(), Object.keys(GAMES).sort());
for (const id in LABELS) {
  assert.ok(COLOURS.includes(LABELS[id].colour), `${id} has a known colour`);
  assert.match(labelArt(id), /^<svg class="art" viewBox="0 0 120 120" aria-hidden="true">.+<\/svg>$/s);
  assert.doesNotMatch(labelArt(id), /\sid="/, `${id} art has no ids`);
  assert.doesNotMatch(labelArt(id), /undefined|NaN/, `${id} art is complete`);
}
assert.equal(new Set(Object.values(LABELS).map(label => label.art)).size, Object.keys(GAMES).length);
assert.equal(LABELS.ludo.colour, 'red');
assert.equal(LABELS.business.colour, 'gold');
assert.equal(LABELS.atlas.colour, 'leaf');
console.log(`labels: ${Object.keys(GAMES).length} games, all with their own art`);
