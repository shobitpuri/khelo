"""Teen Patti and Poker: thousands of random bets, and the rules that matter."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SETUP = """
window.T = id => window.__khelo.ctx(id).inspect();
window.people = n => Array.from({ length: n }, (_, k) => ({ id: 'p' + k, name: 'P' + k, cpu: false }));
window.checks = [];
window.check = (name, ok, detail) => checks.push([name, !!ok, detail === undefined ? '' : JSON.stringify(detail)]);
window.total = G => G.chips.reduce((a, b) => a + b, 0) + (G.phase === 'reveal' ? 0 : G.paid.reduce((a, b) => a + b, 0));
0;
"""
RANDOM = """([game, seats]) => {
  const t = T(game);
  let hands = 0, stuck = 0, wrong = 0, leaks = 0, ends = 0, allIn = 0;
  for (let match = 0; match < 12; match++) {
    const chips = [500, 1000, 5000, 10000][match % 4], stake = match % 3;
    t.newGame(people(seats), 2, { hands: 20, chips, boot: [10, 50, 100][stake], blind: [5, 25, 50][stake] });
    const G = t.S.game;
    for (let k = 0; k < 900 && !G.over; k++) {
      if (total(G) !== seats * chips || G.chips.some(c => c < 0 || !Number.isInteger(c))) { wrong++; break; }
      const actors = G.players.map((p, pi) => pi).filter(pi => { const v = t.phoneView(pi); return v.buttons.length || v.ask; });
      if (!actors.length) {
        if (G.phase !== 'runout') { stuck++; break; }
        t.step();
        continue;
      }
      const pi = actors[Math.floor(Math.random() * actors.length)];
      const view = t.phoneView(pi);
      const options = view.ask ? view.ask.buttons : view.buttons;
      if (G.phase === 'bet' && options.length && actors.length !== 1) wrong++;
      if (G.phase === 'reveal') hands++;
      if (/All in/.test(options.map(o => o.label).join())) allIn++;
      t.phoneAct(pi, options[Math.floor(Math.random() * options.length)].act);
    }
    if (G.over) ends++;
  }
  check(`${game} with ${seats}: ${hands} random hands never lose, make or split a chip`, !wrong && hands > 12, { wrong, hands });
  check(`${game} with ${seats}: nobody is ever left without a move`, !stuck, stuck);
  check(`${game} with ${seats}: every match ends`, ends === 12, ends);
  check(`${game} with ${seats}: all in comes up`, allIn > 0);
}"""
TEEN_PATTI = """() => {
  const t = T('teenpatti');
  const fresh = hands => { t.newGame(people(3), 2, { hands: 10 }); const G = t.S.game; Object.assign(G, { hands, turn: 0, stake: 10 }); return G; };
  const labels = pi => t.phoneView(pi).buttons.map(b => b.label);
  const HANDS = [['S1', 'H1', 'D1'], ['S9', 'H9', 'D2'], ['S13', 'H7', 'D2']];
  t.newGame(people(2), 2, { hands: 5, chips: 5000, boot: 50 });
  check('teen patti: you choose the chips and the boot', t.S.game.chips.join() === '4950,4950' && labels(t.S.game.turn).includes('Bet 50'), t.S.game.chips);
  let G = fresh(HANDS);
  check('teen patti: a blind player bets one or two stakes', labels(0).includes('Bet 10') && labels(0).includes('Raise 20'), labels(0));
  check('teen patti: blind cards stay face down', t.phoneView(0).board.hand.cards.every(c => c.back && !c.t));
  t.phoneAct(0, { a: 'look' });
  check('teen patti: seen costs double', labels(0).includes('Bet 20') && labels(0).includes('Raise 40'), labels(0));
  t.phoneAct(0, { a: 'raise' });
  check('teen patti: a seen raise sets the stake to half', G.stake === 20 && G.turn === 1, G.stake);
  check('teen patti: no show with three left', !labels(1).some(l => /Show|Side/.test(l)), labels(1));
  t.phoneAct(1, { a: 'look' });
  t.phoneAct(1, { a: 'bet' });
  t.phoneAct(2, { a: 'look' });
  check('teen patti: a side show needs everyone to have looked', labels(2).some(l => /^Side show/.test(l)), labels(2));
  t.phoneAct(2, { a: 'side' });
  check('teen patti: the player before you is asked', G.phase === 'side' && G.turn === 1 && !!t.phoneView(1).ask);
  t.phoneAct(1, { a: 'answer', yes: true });
  check('teen patti: the weaker hand packs', G.packed.join() === 'false,false,true' && G.turn === 0, G.packed);
  check('teen patti: with two left you can ask for a show', labels(0).some(l => /^Show/.test(l)), labels(0));
  t.phoneAct(0, { a: 'show' });
  check('teen patti: the better hand takes the pot', G.phase === 'reveal' && G.won[0] > 0 && !G.won[1], G.won);

  G = fresh([['S5', 'H5', 'D2'], ['D5', 'C5', 'H2'], ['S13', 'H7', 'D2']]);
  t.phoneAct(0, { a: 'bet' });
  t.phoneAct(1, { a: 'bet' });
  t.phoneAct(2, { a: 'pack' });
  t.phoneAct(0, { a: 'look' });
  check('teen patti: seen cannot ask a blind player to show', !labels(0).some(l => /^Show/.test(l)), labels(0));
  t.phoneAct(0, { a: 'bet' });
  t.phoneAct(1, { a: 'show' });
  check('teen patti: on a tie, whoever paid for the show loses', G.won[0] > 0 && !G.won[1], G.won);
}"""
POKER = """() => {
  const t = T('poker');
  const raise = (pi, total) => t.phoneAct(pi, { a: 'raise', total });
  t.newGame(people(2), 2, { hands: 5, chips: 10000, blind: 25 });
  check('poker: you choose the chips and the blinds', t.S.game.bets.slice().sort((a, b) => a - b).join() === '25,50' && t.S.game.chips.reduce((a, b) => a + b) === 19925, t.S.game.chips);
  t.newGame(people(3), 2, { hands: 10 });
  let G = t.S.game;
  const small = (G.dealer + 1) % 3, big = (G.dealer + 2) % 3;
  check('poker: the blinds are in and the dealer starts with three', G.bets[small] === 5 && G.bets[big] === 10 && G.turn === G.dealer, G.bets);
  raise(G.dealer, 15);
  check('poker: a raise smaller than the last one is refused', G.current === 10, G.current);
  t.phoneAct(G.dealer, { a: 'call' });
  t.phoneAct(small, { a: 'call' });
  check('poker: the big blind still gets a say', G.turn === big && !G.board.length && t.phoneView(big).buttons.some(b => b.label === 'Check'));
  t.phoneAct(big, { a: 'call' });
  check('poker: then the flop, and the small blind starts', G.board.length === 3 && G.turn === small, G.board);

  Object.assign(G, { chips: [970, 970, 970] });
  G.chips[big] = 30;
  raise(small, 20);
  raise(big, 30);
  check('poker: a short all in counts', G.current === 30 && G.chips[big] === 0, G.current);
  t.phoneAct(G.dealer, { a: 'call' });
  check('poker: but does not let the first player raise again', G.turn === small && !t.phoneView(small).buttons.some(b => /Raise|All in/.test(b.label)), t.phoneView(small).buttons.map(b => b.label));

  t.newGame(people(2), 2, { hands: 10 });
  G = t.S.game;
  check('poker: with two players the dealer is the small blind and starts', G.bets[G.dealer] === 5 && G.turn === G.dealer, G.bets);
  t.phoneAct(G.dealer, { a: 'fold' });
  check('poker: folding shows nobody\\'s cards', G.phase === 'reveal' && !G.shown.length && G.chips.reduce((a, b) => a + b) === 2000, G.shown);
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?test")
    page.wait_for_function("!!window.__khelo")
    page.evaluate(SETUP)
    for game in ("teenpatti", "poker"):
        for seats in (2, 3, 6):
            page.evaluate(RANDOM, [game, seats])
    page.evaluate(TEEN_PATTI)
    page.evaluate(POKER)
    failed = 0
    for name, ok, detail in page.evaluate("checks"):
        failed += not ok
        print("PASS" if ok else "FAIL", name, "" if ok else detail)
    if errors:
        print("FAIL page errors", errors[:3])
    sys.exit(1 if failed or errors else 0)
