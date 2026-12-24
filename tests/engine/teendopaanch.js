import assert from 'node:assert';
import { bestReturn, chooseCard, chooseTrump, exchanges, fullPack, legalCards, playingOrder, quotaOf, returnable, trickWinner } from '../../web/games/teendopaanch/rules.js';

const pack = fullPack();
assert.equal(pack.length, 30);
assert.equal(new Set(pack).size, 30);
assert.deepEqual(pack.filter(id => id.slice(1) === '7').sort(), ['H7', 'S7'], 'only two sevens');
assert.ok(!pack.some(id => +id.slice(1) > 1 && +id.slice(1) < 7), 'nothing from 2 to 6');

assert.deepEqual(playingOrder(2), [0, 1, 2], 'the player after the dealer goes first, the dealer last');
assert.deepEqual([0, 1, 2].map(seat => quotaOf(seat, 2)), [5, 3, 2]);
assert.deepEqual([0, 1, 2].map(seat => quotaOf(seat, 0)), [2, 5, 3], 'targets move with the deal');

assert.deepEqual(legalCards(['S9', 'H8', 'S1'], 'S'), ['S9', 'S1'], 'follow suit');
assert.deepEqual(legalCards(['S9', 'H8'], 'D'), ['S9', 'H8'], 'otherwise any card');

const trick = (...cards) => cards.map((id, pi) => ({ pi, id }));
assert.equal(trickWinner(trick('H8', 'H1', 'H13'), 'S').pi, 1, 'the ace is high');
assert.equal(trickWinner(trick('H1', 'S7', 'H13'), 'S').pi, 1, 'the lowest trump beats an ace');
assert.equal(trickWinner(trick('H8', 'D1', 'C1'), 'S').pi, 0, 'an off-suit ace wins nothing');
assert.equal(trickWinner(trick('S7', 'S8', 'S13'), 'S').pi, 2);

assert.deepEqual(exchanges([0, 1, 2], [0, 0, 0]), [], 'nobody owes, nobody takes');
assert.deepEqual(exchanges([0, 1, 2], [-1, 2, -1]), [{ to: 1, from: 2 }, { to: 1, from: 0 }], 'the dealer pays first');
assert.deepEqual(exchanges([0, 1, 2], [1, 1, -2]), [{ to: 0, from: 2 }, { to: 1, from: 2 }], 'the 5 takes first');
assert.deepEqual(exchanges([1, 2, 0], [-2, 1, 1]), [{ to: 1, from: 0 }, { to: 2, from: 0 }]);

const eleven = ['S9', 'S1', 'H8', 'H9', 'H10', 'D8', 'D9', 'C8', 'C9', 'C10', 'C11'];
assert.deepEqual(returnable(eleven, 'H9'), ['H8', 'H10', 'C8', 'C9', 'C10', 'C11'], 'keep two of the suit, never the same card back');

let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const deal = () => { const cards = fullPack(); for (let i = 29; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [cards[i], cards[k]] = [cards[k], cards[i]]; } return cards; };
const wins = { 1: 0, 3: 0 };
for (let round = 0; round < 600; round++) {
  const cards = deal();
  const hands = [0, 1, 2].map(k => cards.slice(k * 10, k * 10 + 10));
  assert.ok(returnable([...hands[0], hands[1][0]], hands[1][0]).length, 'there is always a card to give back');
  assert.ok(returnable([...hands[0], hands[1][0]], hands[1][0]).includes(bestReturn([...hands[0], hands[1][0]], hands[1][0], 'S')));
  const trump = chooseTrump(hands[0].slice(0, 5));
  assert.ok('SHDC'.includes(trump));
  const strong = round % 3;
  const won = [0, 0, 0];
  const played = [];
  let leader = 0;
  for (let t = 0; t < 10; t++) {
    const table = [];
    for (let k = 0; k < 3; k++) {
      const pi = (leader + k) % 3;
      const legal = legalCards(hands[pi], table.length ? table[0].id[0] : null);
      const id = chooseCard({ legal, trick: table, trump, played, level: pi === strong ? 3 : 1, random });
      assert.ok(legal.includes(id), 'a computer only plays legal cards');
      hands[pi].splice(hands[pi].indexOf(id), 1);
      table.push({ pi, id });
    }
    played.push(...table.map(card => card.id));
    leader = trickWinner(table, trump).pi;
    won[leader] += 1;
  }
  assert.equal(won[0] + won[1] + won[2], 10);
  wins[3] += won[strong];
  wins[1] += (10 - won[strong]) / 2;
}
assert.ok(wins[3] > wins[1] * 1.15, `Hard beats Easy: ${wins[3]} to ${wins[1]}`);
console.log(`teen do paanch: rules hold, Hard takes ${(wins[3] / 600).toFixed(2)} tricks a deal, Easy ${(wins[1] / 600).toFixed(2)}`);
