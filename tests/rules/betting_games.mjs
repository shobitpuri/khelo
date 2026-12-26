/* Teen Patti and Poker: thousands of random bets, and the rules that matter. */
import { T, check, done, people } from './bench.mjs';

const total = G => G.chips.reduce((a, b) => a + b, 0) + (G.phase === 'reveal' ? 0 : G.paid.reduce((a, b) => a + b, 0));

function randomHands(game, seats) {
  const t = T(game);
  let hands = 0, stuck = 0, wrong = 0, leaks = 0, ends = 0, allIn = 0;
  for (let match = 0; match < 12; match++) {
    const chips = [500, 1000, 5000, 10000][match % 4], stake = match % 3;
    t.newGame(people(seats), 2, { hands: 20, chips, boot: [10, 50, 100][stake], blind: [5, 25, 50][stake] });
    const G = t.game;
    for (let k = 0; k < 900 && !G.over; k++) {
      if (total(G) !== seats * chips || G.chips.some(c => c < 0 || !Number.isInteger(c))) { wrong++; break; }
      const actors = G.players.map((p, pi) => pi).filter(pi => { const v = t.view(pi); return v.buttons.length || v.ask; });
      if (!actors.length) {
        if (G.phase !== 'runout') { stuck++; break; }
        t.step();
        continue;
      }
      const pi = actors[Math.floor(Math.random() * actors.length)];
      const view = t.view(pi);
      const options = view.ask ? view.ask.buttons : view.buttons;
      if (G.phase === 'bet' && options.length && actors.length !== 1) wrong++;
      if (G.phase === 'reveal') hands++;
      if (/All in/.test(options.map(o => o.label).join())) allIn++;
      t.act(pi, options[Math.floor(Math.random() * options.length)].act);
    }
    if (G.over) ends++;
  }
  check(`${game} with ${seats}: ${hands} random hands never lose, make or split a chip`, !wrong && hands > 12, { wrong, hands });
  check(`${game} with ${seats}: nobody is ever left without a move`, !stuck, stuck);
  check(`${game} with ${seats}: every match ends`, ends === 12, ends);
  check(`${game} with ${seats}: all in comes up`, allIn > 0);
}

for (const game of ['teenpatti', 'poker']) {
  for (const seats of [2, 3, 6]) randomHands(game, seats);
}

{
  const t = T('teenpatti');
  const fresh = hands => { t.newGame(people(3), 2, { hands: 10 }); const G = t.game; Object.assign(G, { hands, turn: 0, stake: 10 }); return G; };
  const labels = pi => t.view(pi).buttons.map(b => b.label);
  const HANDS = [['S1', 'H1', 'D1'], ['S9', 'H9', 'D2'], ['S13', 'H7', 'D2']];
  t.newGame(people(2), 2, { hands: 5, chips: 5000, boot: 50 });
  check('teen patti: you choose the chips and the boot', t.game.chips.join() === '4950,4950' && labels(t.game.turn).includes('Bet 50'), t.game.chips);
  let G = fresh(HANDS);
  check('teen patti: a blind player bets one or two stakes', labels(0).includes('Bet 10') && labels(0).includes('Raise 20'), labels(0));
  check('teen patti: blind cards stay face down', t.view(0).board.hand.cards.every(c => c.back && !c.t));
  t.act(0, { a: 'look' });
  check('teen patti: seen costs double', labels(0).includes('Bet 20') && labels(0).includes('Raise 40'), labels(0));
  t.act(0, { a: 'raise' });
  check('teen patti: a seen raise sets the stake to half', G.stake === 20 && G.turn === 1, G.stake);
  check('teen patti: no show with three left', !labels(1).some(l => /Show|Side/.test(l)), labels(1));
  t.act(1, { a: 'look' });
  t.act(1, { a: 'bet' });
  t.act(2, { a: 'look' });
  check('teen patti: a side show needs everyone to have looked', labels(2).some(l => /^Side show/.test(l)), labels(2));
  t.act(2, { a: 'side' });
  check('teen patti: the player before you is asked', G.phase === 'side' && G.turn === 1 && !!t.view(1).ask);
  t.act(1, { a: 'answer', yes: true });
  check('teen patti: the weaker hand packs', G.packed.join() === 'false,false,true' && G.turn === 0, G.packed);
  check('teen patti: with two left you can ask for a show', labels(0).some(l => /^Show/.test(l)), labels(0));
  t.act(0, { a: 'show' });
  check('teen patti: the better hand takes the pot', G.phase === 'reveal' && G.won[0] > 0 && !G.won[1], G.won);

  G = fresh([['S5', 'H5', 'D2'], ['D5', 'C5', 'H2'], ['S13', 'H7', 'D2']]);
  t.act(0, { a: 'bet' });
  t.act(1, { a: 'bet' });
  t.act(2, { a: 'pack' });
  t.act(0, { a: 'look' });
  check('teen patti: seen cannot ask a blind player to show', !labels(0).some(l => /^Show/.test(l)), labels(0));
  t.act(0, { a: 'bet' });
  t.act(1, { a: 'show' });
  check('teen patti: on a tie, whoever paid for the show loses', G.won[0] > 0 && !G.won[1], G.won);
}

{
  const t = T('poker');
  const raise = (pi, total) => t.act(pi, { a: 'raise', total });
  t.newGame(people(2), 2, { hands: 5, chips: 10000, blind: 25 });
  check('poker: you choose the chips and the blinds', t.game.bets.slice().sort((a, b) => a - b).join() === '25,50' && t.game.chips.reduce((a, b) => a + b) === 19925, t.game.chips);
  t.newGame(people(3), 2, { hands: 10 });
  let G = t.game;
  const small = (G.dealer + 1) % 3, big = (G.dealer + 2) % 3;
  check('poker: the blinds are in and the dealer starts with three', G.bets[small] === 5 && G.bets[big] === 10 && G.turn === G.dealer, G.bets);
  raise(G.dealer, 15);
  check('poker: a raise smaller than the last one is refused', G.current === 10, G.current);
  t.act(G.dealer, { a: 'call' });
  t.act(small, { a: 'call' });
  check('poker: the big blind still gets a say', G.turn === big && !G.board.length && t.view(big).buttons.some(b => b.label === 'Check'));
  t.act(big, { a: 'call' });
  check('poker: then the flop, and the small blind starts', G.board.length === 3 && G.turn === small, G.board);

  Object.assign(G, { chips: [970, 970, 970] });
  G.chips[big] = 30;
  raise(small, 20);
  raise(big, 30);
  check('poker: a short all in counts', G.current === 30 && G.chips[big] === 0, G.current);
  t.act(G.dealer, { a: 'call' });
  check('poker: but does not let the first player raise again', G.turn === small && !t.view(small).buttons.some(b => /Raise|All in/.test(b.label)), t.view(small).buttons.map(b => b.label));

  t.newGame(people(2), 2, { hands: 10 });
  G = t.game;
  check('poker: with two players the dealer is the small blind and starts', G.bets[G.dealer] === 5 && G.turn === G.dealer, G.bets);
  t.act(G.dealer, { a: 'fold' });
  check('poker: folding shows nobody\'s cards', G.phase === 'reveal' && !G.shown.length && G.chips.reduce((a, b) => a + b) === 2000, G.shown);
}

done();
