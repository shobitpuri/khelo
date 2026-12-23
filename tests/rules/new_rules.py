"""Rule checks for the six newer games, run against the real modules in the browser."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")

SETUP = """
window.T = id => window.__khelo.ctx(id).inspect();
window.people = n => Array.from({ length: n }, (_, k) => ({ id: 'p' + k, name: 'P' + k, cpu: false }));
window.checks = [];
window.check = (name, ok, detail) => checks.push([name, !!ok, detail === undefined ? '' : JSON.stringify(detail)]);
"""

PURE = """async () => {
  const ttt = await import('/games/tictactoe/rules.js');
  let lost = 0;
  for (let game = 0; game < 200; game++) {
    const cells = Array(9).fill(-1);
    let turn = game % 2;
    while (!ttt.winningLine(cells) && !ttt.isFull(cells)) {
      const open = ttt.openSquares(cells);
      const square = turn === 0 ? ttt.bestSquares(cells, 0)[0] : open[Math.floor(Math.random() * open.length)];
      cells[square] = turn;
      turn = 1 - turn;
    }
    const line = ttt.winningLine(cells);
    if (line && cells[line[0]] === 1) lost++;
  }
  check('tic tac toe: perfect play never loses to random moves in 200 games', lost === 0, { lost });

  const dots = await import('/games/dots/rules.js');
  const b = dots.newBoard(2, 2);
  dots.drawLine(b, 'h', 0, 0);
  dots.drawLine(b, 'h', 2, 1);
  dots.drawLine(b, 'v', 0, 0);
  const done = dots.drawLine(b, 'v', 1, 1);
  check('dots: the fourth side closes the box for whoever drew it', done.length === 1 && b.boxes[0] === 1, b.boxes);
  const hard = dots.newBoard(3, 3);
  ['h', 'v'].forEach(d => hard[d].forEach((owner, i) => { hard[d][i] = -1; }));
  const choice = dots.chooseLine(hard, 3, list => list[0]);
  const work = dots.copyBoard(hard);
  dots.drawLine(work, choice.d, choice.i, 0);
  check('dots: hard computer opens with a safe line', !dots.openLines(work).some(l => dots.drawLine(dots.copyBoard(work), l.d, l.i, 1).length), choice);

  const places = await import('/games/shared/places.js');
  check('atlas: aliases find the real place', places.findPlace('bombay') === 'Mumbai' && places.findPlace('U.S.A.') === 'United States', [places.findPlace('bombay'), places.findPlace('U.S.A.')]);
  check('atlas: every letter but X has places to name', [...'abcdefghijklmnopqrstuvwyz'].every(l => places.placesStartingWith(l).length > 0));
  check('atlas: last letter skips spaces and punctuation', places.lastLetter('Sri Lanka') === 'a' && places.lastLetter('Guinea-Bissau') === 'u');

  const npat = await import('/games/npat/rules.js');
  const scores = npat.scoreRound([{ name: 'Meera', place: 'Mumbai' }, { name: 'meera', place: 'Mysuru' }, { name: 'Raj', place: 'M' }], ['name', 'place'], 'M', () => false);
  check('npat: shared answers score 5, unique 10, wrong letter or too short 0', scores[0].name === 5 && scores[1].name === 5 && scores[0].place === 10 && scores[1].place === 10 && scores[2].name === 0 && scores[2].place === 0, scores);
  const struck = npat.scoreRound([{ name: 'Meera' }, { name: 'Meera' }], ['name'], 'M', pi => pi === 1);
  check('npat: striking one of two shared answers makes the other unique', struck[0].name === 10 && struck[1].name === 0, struck);

  const hang = await import('/games/hangman/rules.js');
  check('hangman: the pattern shows found letters and keeps spaces', hang.pattern('ICE CREAM', { e: 'hit', c: 'hit' }) === '_CE C_E__', hang.pattern('ICE CREAM', { e: 'hit', c: 'hit' }));
  check('hangman: solving ignores case and spaces', hang.sameAnswer('ice  cream', 'ICE CREAM'));
}"""

GAMES = """() => {
  const ttt = T('tictactoe');
  ttt.newGame(people(2), 2, { target: 1 });
  [0, 3, 1, 4, 2].forEach((i, k) => ttt.phoneAct(k % 2, { a: 'play', i }));
  check('tic tac toe: a line of three ends a first-to-one match', ttt.S.game.over && ttt.S.game.wins[0] === 1, ttt.S.game.wins);
  ttt.newGame(people(2), 2, { target: 3 });
  ttt.phoneAct(1, { a: 'play', i: 0 });
  check('tic tac toe: you cannot play out of turn', ttt.S.game.cells[0] === -1);

  const dots = T('dots');
  dots.newGame(people(2), 2, { size: 3 });
  const D = dots.S.game;
  dots.phoneAct(0, { a: 'line', d: 'h', i: 0 });
  dots.phoneAct(1, { a: 'line', d: 'h', i: 3 });
  dots.phoneAct(0, { a: 'line', d: 'v', i: 0 });
  dots.phoneAct(1, { a: 'line', d: 'v', i: 1 });
  check('dots: closing a box scores it and keeps the turn', D.scores[1] === 1 && D.turn === 1, { scores: D.scores, turn: D.turn });

  const hang = T('hangman');
  hang.newGame(people(2), 2, { rounds: 3 });
  const H = hang.S.game;
  Object.assign(H, { word: 'MANGO', category: 'Fruits', guessed: {}, misses: 0, turn: 0 });
  hang.phoneAct(0, { a: 'guess', letter: 'a' });
  check('hangman: a right letter scores 10 a time and keeps the turn', H.scores[0] === 10 && H.turn === 0, H.scores);
  hang.phoneAct(0, { a: 'guess', letter: 'z' });
  check('hangman: a wrong letter passes the turn and adds to the drawing', H.turn === 1 && H.misses === 1, { turn: H.turn, misses: H.misses });
  hang.phoneAct(1, { a: 'solve', text: 'mango' });
  check('hangman: solving scores 5 per hidden letter plus 20', H.scores[1] === 40 && H.phase === 'break', H.scores);

  const atlas = T('atlas');
  atlas.newGame(people(3), 2, { time: 25, lives: 1 });
  const A = atlas.S.game;
  A.letter = 'd';
  atlas.phoneAct(0, { a: 'say', text: 'Delhi' });
  check('atlas: a good place passes the turn with its last letter', A.turn === 1 && A.letter === 'i' && A.points[0] === 1, { turn: A.turn, letter: A.letter });
  atlas.phoneAct(1, { a: 'say', text: 'Paris' });
  check('atlas: a place with the wrong first letter is refused', A.turn === 1 && A.chain.length === 1);
  atlas.phoneAct(1, { a: 'pass' });
  check('atlas: giving up with one life puts you out', A.lives[1] === 0 && A.turn === 2, A.lives);
  atlas.phoneAct(2, { a: 'pass' });
  check('atlas: the last player in wins', A.over && atlas.S.game.podium[0].pi === 0);

  const rmcs = T('rmcs');
  rmcs.newGame(people(4), 2, { rounds: 5 });
  const R = rmcs.S.game;
  R.roles = [0, 1, 2, 3];
  R.phase = 'guess';
  R.turn = 1;
  rmcs.phoneAct(1, { a: 'accuse', target: 3 });
  check('rmcs: a wrong pick swaps the Mantri and Chor points', R.totals.join() === '1000,0,800,500', R.totals);
  Object.assign(R, { phase: 'guess', turn: 1 });
  rmcs.phoneAct(1, { a: 'accuse', target: 2 });
  check('rmcs: catching the Chor keeps the 800', R.totals.join() === '2000,800,800,1000', R.totals);
  rmcs.phoneAct(0, { a: 'accuse', target: 2 });
  check('rmcs: only the Mantri can accuse', R.history.length === 2);

  const npat = T('npat');
  npat.newGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 2, { rounds: 3, time: 60, food: 0 });
  const N = npat.S.game;
  N.letter = 'M';
  ['name', 'place', 'animal', 'thing'].forEach(cat => npat.phoneAct(0, { a: 'answer', cat, value: 'M' + cat }));
  npat.phoneAct(1, { a: 'stop' });
  check('npat: you cannot call stop with empty boxes', N.phase === 'write');
  npat.phoneAct(0, { a: 'stop' });
  check('npat: stop gives everyone a few more seconds', N.phase === 'stopping' && N.stopper === 0);
}"""

NPAT_REVIEW = """() => {
  const npat = T('npat');
  const N = npat.S.game;
  N.deadline = Date.now() - 1;
  npat.render();
}"""

NPAT_AFTER = """() => {
  const npat = T('npat');
  const N = npat.S.game;
  check('npat: pens go down when time runs out', N.phase === 'review', N.phase);
  npat.phoneAct(1, { a: 'challenge', target: 0, cat: 'thing' });
  check('npat: one of two other players is not a majority', N.scores[0].thing === 10, N.scores[0]);
  npat.phoneAct(2, { a: 'challenge', target: 0, cat: 'thing' });
  check('npat: when both other players challenge, the answer scores 0', N.scores[0].thing === 0, N.scores[0]);
}"""

HOTSEAT = """() => {
  const ttt = T('tictactoe');
  ttt.newGame(people(2), 2, { target: 3 });
  ttt.render();
  const panel = document.getElementById('game-tictactoe').shadowRoot.getElementById('panel');
  check('hotseat: the panel stays out of the way when the board is the controller', panel.hidden);
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?test")
    page.wait_for_function("!!window.__khelo")
    page.evaluate(SETUP)
    page.evaluate(PURE)
    page.evaluate(GAMES)
    page.evaluate(HOTSEAT)
    page.evaluate("window.__khelo.ctx('npat')")
    page.evaluate("document.getElementById('game-npat').hidden = false; location.hash = 'npat'")
    page.wait_for_timeout(400)
    page.evaluate(NPAT_REVIEW)
    page.wait_for_timeout(600)
    page.evaluate(NPAT_AFTER)
    results = [row for row in page.evaluate("checks") if row[0] is not None]
    failed = 0
    for name, ok, detail in results:
        print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
        failed += 0 if ok else 1
    print(f"{len(results) - failed}/{len(results)} passed; page errors: {'; '.join(errors) or 'none'}")
    sys.exit(1 if failed or errors else 0)
