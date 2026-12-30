/* What the lessons say must be what the games do. The numbers here are the ones in games/<id>/lesson.js. */
import { readFileSync } from 'node:fs';
import { LADDERS, SNAKES } from '../../web/games/snakes/board.js';
import { HOME, SAFE } from '../../web/games/ludo/board.js';
import { GROUPS, SALARY, SQUARES, START_CASH } from '../../web/games/business/board.js';
import { VALUES } from '../../web/games/wordtiles/board.js';
import { bestPartition } from '../../web/games/seep/sums.js';
import { legalCards, quotaOf, trickWinner } from '../../web/games/teendopaanch/rules.js';
import { solutions } from '../../web/games/queens/rules.js';
import { MAX_MISSES } from '../../web/games/hangman/rules.js';
import { scoreRound } from '../../web/games/npat/rules.js';
import { findPlace, lastLetter } from '../../web/games/shared/places.js';
import { ROLES } from '../../web/games/rmcs/engine.js';
import { CALLS } from '../../web/games/tambola/engine.js';
import { CELLS, INDEX, destinations } from '../../web/games/checkers/board.js';
import { jumpsFrom } from '../../web/games/marbles/engine.js';
import { scoreHand } from '../../web/games/teenpatti/rules.js';
import { bestFive, scoreFive } from '../../web/games/poker/rules.js';
import { loadDictionary } from '../../web/games/wordtiles/dictionary.js';
import { compareScores } from '../../web/games/shared/pots.js';

globalThis.matchMedia = () => ({ matches: false });
const { rentRows } = await import('../../web/games/business/deed.js');

let failed = 0;
const check = (what, ok) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };

check('snakes: 4 climbs to 14, 5 and 8 are plain', LADDERS[4] === 14 && [5, 8, 3].every(n => !LADDERS[n] && !SNAKES[n]));
check('snakes: 16 slides to 6, 14 and 18 are safe', SNAKES[16] === 6 && [14, 18].every(n => !SNAKES[n]));
check('snakes: from 96 a 2 is a snake', SNAKES[98] && !SNAKES[96]);
check('ludo: 8 is a star, 9 and 4 are not, home is 56', SAFE.has(8) && !SAFE.has(9) && !SAFE.has(4) && HOME === 56);

check('business: Ranchi costs 1200 and its rent is 120', SQUARES[3].name === 'Ranchi' && SQUARES[3].price === 1200 && rentRows(3)[0][1] === '\u20b9120');
check('business: Patna and Ranchi are the brown set', SQUARES.filter(({ g }) => g === 'brown').map(({ name }) => name).join() === 'Patna,Ranchi' && SQUARES[10].g === 'pink' && !!GROUPS.brown);
check('business: 15,000 to start, 1,500 for Start', START_CASH === 15000 && SALARY === 1500);

const packed = readFileSync(new URL('../../web/games/wordtiles/words.txt', import.meta.url));
globalThis.fetch = async () => new Response(packed);
const words = await loadDictionary();
const isWord = word => (words.WORDS || words.words).has(word);
check('wordtiles: every word is in the list', ['team', 'tear', 'teas', 'teams', 'so', 'players'].every(isWord) && !isWord('teao'));
check('wordtiles: TEAM scores 14', 2 * (2 * VALUES.t + VALUES.e + VALUES.a + VALUES.m) === 14);

const values = ids => ids.map(value => ({ value }));
const taken = (floor, value) => bestPartition(values(floor), item => item.value, value).length;
check('seep: 9 takes 4 and 5, 10 clears 7 and 3, 7 does not', taken([4, 5, 8], 9) === 2 && taken([7, 3], 10) === 2 && taken([7, 3], 7) === 1);

check('teendopaanch: the first player needs 5, then 3, the dealer 2', [quotaOf(1, 0), quotaOf(2, 0), quotaOf(0, 0)].join() === '5,3,2');
check('teendopaanch: a small trump beats the King of clubs', trickWinner([{ id: 'C13' }, { id: 'C9' }, { id: 'H8' }], 'H').id === 'H8' && legalCards(['D1', 'H8', 'S9'], 'C').length === 3);

const areas = ['abbbc', 'dbbbc', 'dbbec', 'dddee', 'dddee'].join('').split('').map(letter => 'abcde'.indexOf(letter));
check('queens: the small board has exactly one answer', solutions(areas, 5, 2).join('|') === '0,2,4,1,3');

check('hangman: seven misses', MAX_MISSES === 7);
check('rmcs: 1000, 800, 0, 500', ROLES.map(({ points }) => points).join() === '1000,800,0,500');
{
  const { KINDS } = await import('../../web/games/imposter/words.js');
  const food = KINDS.find(({ words }) => words.includes('Samosa')).words;
  check('imposter: the words to pick from are of one kind', ['Pizza', 'Jalebi', 'Dosa', 'Popcorn', 'Kheer'].every(word => food.includes(word)));
}
check('tambola: the names of 88 and 11', CALLS[88] === 'Two fat ladies' && CALLS[11] === 'Legs eleven');
check('atlas: every place counts', ['Delhi', 'India', 'Agra', 'Ankara', 'Assam', 'Dubai', 'Iraq'].every(findPlace) && lastLetter('Delhi').toLowerCase() === 'i');

const scored = scoreRound(['Mongoose', 'Monkey', 'Monkey'].map(animal => ({ animal })), ['animal'], 'M', () => false);
check('npat: 10 alone, 5 when shared', scored.map(row => row.animal).join() === '10,5,5');

const hole = (x, z) => INDEX[`${x},${z}`];
const board = CELLS.map(() => -1);
[[-3, 2], [-2, 1], [0, 0]].forEach(([x, z], k) => { board[hole(x, z)] = k; });
check('checkers: two jumps in one turn', destinations(board, hole(-3, 2)).has(hole(1, 0)) && destinations(board, hole(-3, 2)).has(hole(-1, 0)));

const holes = Array(49).fill(0);
[[1, 3], [2, 3], [3, 2]].forEach(([col, row]) => { holes[row * 7 + col] = 1; });
check('marbles: the red one jumps, the others can\u2019t', jumpsFrom({ holes }, 22).join() === '24');

const inOrder = (hands, score) => hands.every((hand, k) => !k || compareScores([score(hands[k - 1])].flat(2), [score(hand)].flat(2)) > 0);
check('teenpatti: the hands are in the right order', inOrder([['D2', 'S2', 'C2'], ['H12', 'H13', 'H1'], ['C5', 'H6', 'S7'], ['D3', 'D8', 'D11'], ['H13', 'S13', 'D5'], ['C1', 'D12', 'S9']], scoreHand));
check('poker: flush, straight, three, two pairs, pair', inOrder([['D2', 'D5', 'D9', 'D11', 'D13'], ['C5', 'H6', 'S7', 'D8', 'C9'], ['S1', 'D1', 'C1', 'H13', 'D9'], ['C11', 'D11', 'H4', 'S4', 'D9'], ['H13', 'S13', 'D8', 'C5', 'H2']], scoreFive));
const table = ['H13', 'C7', 'S2', 'D9', 'C1'];
const best = own => { const found = bestFive([...own, ...table]); return scoreFive(found.cards || found); };
check('poker: three Aces beat three Kings', inOrder([['S1', 'D1'], ['S13', 'D13']], best));

console.log(`${failed} problems`);
process.exit(failed ? 1 : 0);
