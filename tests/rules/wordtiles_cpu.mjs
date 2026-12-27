/* Word Tiles: CPU players know the words people know, and leave you a chance. */
import { engine } from '../../web/games/wordtiles/engine.js';
import { LISTED, everydayWords } from '../../web/games/wordtiles/common.js';
import { WORDS } from '../../web/games/wordtiles/words.js';
import { createTools } from '../../web/engine/tools.js';

const GAMES = 12;
/* Points a turn: a casual player makes about 10 to 15. */
const FAIR = { 1: [3, 8], 2: [6, 13], 3: [12, 21] };
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail).slice(0, 400)}`}`);
}

await engine.load();
const strange = LISTED.filter(word => !WORDS.has(word));
check(`${LISTED.length} everyday words, all in the dictionary`, !strange.length, strange);
const known = everydayWords(WORDS).all;

const seats = ['a', 'b'].map(id => ({ id, name: id, cpu: true }));
const average = {};
for (const level of [1, 2, 3]) {
  let [points, turns, most, words, everyday] = [0, 0, 0, 0, 0];
  for (let game = 0; game < GAMES; game++) {
    const G = engine.setup({ players: seats, level }, createTools());
    for (let turn = 0; turn < 150 && !G.over; turn++) {
      const action = engine.think(G, G.turn);
      turns += 1;
      if (engine.act(G, G.turn, action, createTools()) !== true) check(`level ${level}: every move is allowed`, false, action);
      if (action.a !== 'play') continue;
      const { text, score } = G.log.find(({ who }) => who >= 0);
      points += score;
      most = Math.max(most, score);
      text.toLowerCase().split(', ').forEach(word => {
        words += 1;
        everyday += known.has(word);
      });
    }
    if (!G.over) check(`level ${level}: the game ends`, false);
  }
  average[level] = points / turns;
  const [least, highest] = FAIR[level];
  check(`level ${level}: ${average[level].toFixed(1)} points a turn, a fair ${least} to ${highest}`, average[level] >= least && average[level] <= highest);
  check(`level ${level}: it plays words people know`, everyday / words > 0.9, everyday / words);
  if (level < 3) check(`level ${level}: no crushing moves`, most <= 20, most);
}
check('each level is stronger than the one before', average[1] < average[2] && average[2] < average[3], average);
process.exit(failed ? 1 : 0);
