import assert from 'node:assert';
import { compareScores, payOut, splitPots } from '../../web/games/shared/pots.js';
import { betsFor, handName, scoreHand, stakeAfter, strength } from '../../web/games/teenpatti/rules.js';
import { bestFive, equity, fullPack, handName as pokerName, scoreFive } from '../../web/games/poker/rules.js';

const falling = (list, score) => list.forEach((hand, i) => {
  if (i) assert.ok(compareScores(score(list[i - 1].split(' ')), score(hand.split(' '))) > 0, `${list[i - 1]} beats ${hand}`);
});

/* pots */
assert.deepEqual(splitPots([100, 100, 100], [false, false, false]), [{ amount: 300, seats: [0, 1, 2] }]);
assert.deepEqual(splitPots([50, 200, 200], [false, false, false]), [{ amount: 150, seats: [0, 1, 2] }, { amount: 300, seats: [1, 2] }]);
assert.deepEqual(splitPots([50, 200, 120], [false, false, true]), [{ amount: 150, seats: [0, 1] }, { amount: 220, seats: [1] }], 'a folded player pays but cannot win');
assert.deepEqual(splitPots([50, 80, 200], [false, false, true]), [{ amount: 150, seats: [0, 1] }, { amount: 180, seats: [1] }], 'folded chips above the rest stay in the last pot');
assert.deepEqual(payOut([50, 200, 200], [false, false, false], [[9], [1], [2]], [1, 2, 0]), [150, 0, 300], 'all in for less wins only the main pot');
assert.deepEqual(payOut([25, 25, 25], [false, false, true], [[5], [5], [9]], [1, 2, 0]), [37, 38, 0], 'the odd chip goes to the dealer\u2019s left');
for (let seed = 1; seed < 400; seed++) {
  const paid = [0, 1, 2, 3, 4].map(k => (seed * (k + 3) * 37) % 211);
  const folded = paid.map((p, k) => (seed >> k) % 3 === 0 && k > 0);
  if (!paid[0]) continue;
  const won = payOut(paid, folded, paid.map((p, k) => [(seed * (k + 1)) % 5]), [2, 3, 4, 0, 1]);
  assert.equal(won.reduce((a, b) => a + b), paid.reduce((a, b) => a + b), 'no chip is lost or made');
  folded.forEach((out, k) => { if (out) assert.equal(won[k], 0); });
}

/* teen patti, Pagat's order */
falling(['S1 H1 D1', 'S2 H2 D2', 'S1 S2 S3', 'S1 S13 S12', 'S4 S3 S2', 'S1 H2 D3', 'S1 H13 D12', 'S4 H3 D2', 'S1 S13 S11', 'S5 S3 S2', 'S1 H1 D13', 'S2 H2 D3', 'S1 H13 D11', 'S5 H3 D2'], scoreHand);
assert.equal(scoreHand(['S2', 'H1', 'D13'])[0], 1, 'a run cannot wrap round');
assert.deepEqual(betsFor(10, false), { least: 10, most: 20 });
assert.deepEqual(betsFor(10, true), { least: 20, most: 40 });
assert.equal(stakeAfter(40, true), 20);
assert.equal(handName(scoreHand(['S9', 'H9', 'D2'])), 'Pair of 9s');
assert.ok(strength(['S1', 'H1', 'D1'], 1) > 0.98 && strength(['S5', 'H3', 'D2'], 1) < 0.1);

/* poker */
falling(['S1 S13 S12 S11 S10', 'S13 S12 S11 S10 S9', 'S5 S4 S3 S2 S1', 'S9 H9 D9 C9 S2', 'S13 H13 D13 C2 S2', 'S12 H12 D12 C1 S1', 'S1 S9 S7 S4 S2', 'S1 H13 D12 C11 S10', 'S5 H4 D3 C2 S1', 'S7 H7 D7 C1 S2', 'S13 H13 D2 C2 S3', 'S12 H12 D11 C11 S1', 'S1 H1 D13 C4 S2', 'S1 H1 D12 C11 S10', 'S1 H13 D9 C4 S2'], scoreFive);
assert.equal(bestFive(['S1', 'H2', 'S13', 'S12', 'D4', 'S11', 'S10']).score.join(), '9,14');
assert.equal(bestFive(['H9', 'D9', 'S9', 'H4', 'D4', 'S4']).score.join(), '7,9,4', 'six cards on the turn');
assert.equal(bestFive(['S1', 'H1', 'D1', 'C1', 'S13', 'H2']).score.join(), '8,14,13', 'any of the six can be left out');
assert.equal(pokerName(scoreFive(['S13', 'H13', 'D2', 'C2', 'S3'])), 'Kings and 2s');
assert.equal(compareScores(bestFive(['S2', 'H3', 'S1', 'D13', 'C12', 'H11', 'S10']).score, bestFive(['D4', 'C5', 'S1', 'D13', 'C12', 'H11', 'S10']).score), 0, 'the board can be a tie');
assert.equal(fullPack().length, 52);
const aces = equity(['S1', 'H1'], [], 1, 600);
const poor = equity(['S7', 'H2'], [], 1, 600);
assert.ok(aces > 0.78 && aces < 0.92 && poor > 0.25 && poor < 0.45, `known odds: aces ${aces}, seven-two ${poor}`);
console.log(`betting: pots, Teen Patti and poker hands all rank right (aces win ${(aces * 100).toFixed(0)}%)`);
