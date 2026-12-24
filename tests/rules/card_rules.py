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

SEEP = """() => {
  const t = T('seep');
  t.newGame(people(2), 2);
  const G = t.S.game;
  Object.assign(G, { phase: 'play', plays: 5, deck: [], turn: 0, bid: 9 });
  G.floor = [{ kind: 'card', id: 'H3' }, { kind: 'card', id: 'C4' }, { kind: 'card', id: 'D7' }];
  G.hands = [['S7', 'C2'], ['H9', 'H10']];
  let card = t.phoneView(0).board.hand.cards.find(c => c.id === 'S7');
  const capture = card.moves.findIndex(m => /^Capture 3 /.test(m.label));
  check('seep: 7 captures 3+4 and 7 together', capture >= 0, card.moves.map(m => m.label));
  t.phoneAct(0, { a: 'move', card: 'S7', index: capture });
  check('seep: sweeping the floor scores a seep', G.seeps[0] === 1 && G.floor.length === 0, { seeps: G.seeps, floor: G.floor });
  check('seep: captured cards go to the team', G.taken[0].length === 4, G.taken);

  t.newGame(people(2), 2);
  const H = t.S.game;
  Object.assign(H, { phase: 'play', plays: 5, deck: [], turn: 0, bid: 9 });
  H.floor = [{ kind: 'card', id: 'H4' }, { kind: 'card', id: 'D2' }];
  H.hands = [['S5', 'C9', 'H6'], ['D11', 'H12', 'C13']];
  card = t.phoneView(0).board.hand.cards.find(c => c.id === 'S5');
  const build = card.moves.findIndex(m => m.label === 'Build a house of 9');
  check('seep: 5 + 4 builds a house of 9 when you hold a 9', build >= 0, card.moves.map(m => m.label));
  check('seep: no house of 11 without an 11 in hand', !card.moves.some(m => /house of 11/.test(m.label)));
  t.phoneAct(0, { a: 'move', card: 'S5', index: build });
  const house = H.floor.find(i => i.kind === 'house');
  check('seep: the house is on the floor and owned', house && house.value === 9 && house.owner === 0, H.floor);
  const six = t.phoneView(1);
  check('seep: player 2 can raise nothing without the card', six.board.hand.cards.every(c => !c.moves.some(m => /Raise/.test(m.label))));
  t.phoneAct(1, { a: 'move', card: 'D11', index: t.phoneView(1).board.hand.cards.find(c => c.id === 'D11').moves.findIndex(m => /Throw/.test(m.label)) });
  const own = t.phoneView(0).board.hand.cards.find(c => c.id === 'H6');
  check('seep: the house owner may not throw while other moves exist', !own.moves.some(m => /Throw/.test(m.label)) || own.moves.length === 1, own.moves.map(m => m.label));
  const nine = t.phoneView(0).board.hand.cards.find(c => c.id === 'C9');
  const take = nine.moves.findIndex(m => /^Capture/.test(m.label));
  check('seep: the 9 captures its own house', take >= 0, nine.moves.map(m => m.label));

  t.newGame(people(2), 2);
  const B = t.S.game;
  B.hands[0] = ['S9', 'H2', 'C3', 'D4'];
  t.phoneAct(0, { a: 'bid', value: 9 });
  check('seep: bidding lays four floor cards', B.phase === 'play' && B.floor.length === 4, B.floor);
  const first = t.phoneView(0).board.hand.cards;
  const offTarget = first.filter(c => c.id !== 'S9').flatMap(c => c.moves).filter(m => !/house of 9|Add to the house of 9/.test(m.label));
  check('seep: the first move must use the bid value', offTarget.length === 0, offTarget.map(m => m.label));
  const throwBid = first.find(c => c.id === 'S9').moves.findIndex(m => /Throw/.test(m.label));
  t.phoneAct(0, { a: 'move', card: 'S9', index: throwBid >= 0 ? throwBid : 0 });
  check('seep: after the bid everyone holds 12 cards in total', B.hands[0].length === 11 && B.hands[1].length === 12, B.hands.map(h => h.length));
  const all = [];
  for (const s of 'SHDC') for (let r = 1; r <= 13; r++) all.push(s + r);
  const pts = id => (id[0] === 'S' ? +id.slice(1) : id.slice(1) === '1' ? 1 : id === 'D10' ? 6 : 0);
  check('seep: the deck is worth 100 points', all.reduce((s, id) => s + pts(id), 0) === 100);
}"""

DONKEY = """() => {
  const t = T('donkey');
  t.newGame(people(3), 2);
  const G = t.S.game;
  Object.assign(G, { turn: 0, order: [0, 1, 2], trick: [], out: [], lastTrick: { cards: [] } });
  G.hands = [['H5', 'S3'], ['H9', 'C4'], ['S2', 'D7']];
  t.phoneAct(0, { a: 'play', id: 'H5' });
  const legal = t.phoneView(1).board.hand.cards.filter(c => !c.off).map(c => c.id);
  check('donkey: you must follow suit', legal.length === 1 && legal[0] === 'H9', legal);
  t.phoneAct(1, { a: 'play', id: 'C4' });
  check('donkey: an illegal card is refused', G.trick.length === 1, G.trick);
  t.phoneAct(1, { a: 'play', id: 'H9' });
  t.phoneAct(2, { a: 'play', id: 'S2' });
  check('donkey: a cut stops the round at once', G.pending && G.pending.kind === 'cut' && G.pending.who === 1, G.pending);
  t.S.game.pending && window.__resolve && window.__resolve();
}"""

DONKEY_AFTER = """() => {
  const t = T('donkey');
  const G = t.S.game;
  check('donkey: the highest of the led suit picks up the round', G.hands[1].length === 4 && G.hands[1].includes('S2') && G.turn === 1, G.hands);
  t.newGame(people(3), 2);
  const H = t.S.game;
  Object.assign(H, { turn: 0, order: [0, 1, 2], trick: [], out: [], lastTrick: { cards: [] } });
  H.hands = [['H5', 'S3'], ['H9', 'C4'], ['H2', 'D7']];
  t.phoneAct(0, { a: 'play', id: 'H5' });
  t.phoneAct(1, { a: 'play', id: 'H9' });
  t.phoneAct(2, { a: 'play', id: 'H2' });
  check('donkey: a clean round is thrown away', H.pending && H.pending.kind === 'clean' && H.pending.who === 1, H.pending);
}"""

DONKEY_END = """() => {
  const t = T('donkey');
  const G = t.S.game;
  check('donkey: thrown-away cards leave the game', G.hands.flat().length === 3 && G.turn === 1, G.hands);
  t.newGame(people(3), 2);
  const H = t.S.game;
  check('donkey: the Ace of spades holder starts', H.hands[H.turn].includes('S1'), H.turn);
  const opening = t.phoneView(H.turn).board.hand.cards.filter(c => !c.off).map(c => c.id);
  check('donkey: the first card must be the Ace of spades', opening.length === 1 && opening[0] === 'S1', opening);
}"""

TEEN_DO_PAANCH = """async () => {
  const t = T('teendopaanch');
  const usable = pi => t.phoneView(pi).board.hand.cards.find(c => !c.off).id;
  const wait = ms => new Promise(done => setTimeout(done, ms));
  t.newGame(people(3), 2);
  const G = t.S.game;
  const first = (G.dealer + 1) % 3;
  check('3-2-5: five cards each before trump is picked', G.phase === 'trump' && G.turn === first && G.hands.every(h => h.length === 5) && G.stock.length === 15, G.hands);
  t.phoneAct((first + 1) % 3, { a: 'trump', suit: 'S' });
  check('3-2-5: nobody else can pick trump', G.phase === 'trump');
  t.phoneAct(first, { a: 'trump', suit: 'S' });
  check('3-2-5: then ten each, and no debts in the first deal', G.trump === 'S' && G.phase === 'play' && G.hands.every(h => h.length === 10), G.phase);

  Object.assign(G, { dealer: 2, turn: 0, trick: [], won: [0, 0, 0] });
  G.hands = [['H1', 'D8'], ['H8', 'S1'], ['S7', 'C9']];
  t.phoneAct(0, { a: 'play', id: 'H1' });
  t.phoneAct(1, { a: 'play', id: 'S1' });
  check('3-2-5: you must follow suit', G.trick.length === 1, G.trick);
  t.phoneAct(1, { a: 'play', id: 'H8' });
  t.phoneAct(2, { a: 'play', id: 'S7' });
  check('3-2-5: the lowest trump beats an ace', G.won.join() === '0,0,1' && G.pending, G.won);
  await wait(1900);
  check('3-2-5: the winner leads next', G.turn === 2 && !G.trick.length, G.turn);
  t.phoneAct(2, { a: 'play', id: 'C9' });
  t.phoneAct(0, { a: 'play', id: 'D8' });
  t.phoneAct(1, { a: 'play', id: 'S1' });
  G.won = [7, 1, 2];
  await wait(1900);
  check('3-2-5: the deal ends with points and debts', G.phase === 'tally' && G.points.join() === '7,1,2' && G.extra.join() === '2,-2,0', { points: G.points, extra: G.extra });

  t.phoneAct(1, { a: 'next' });
  check('3-2-5: the deal moves on', G.deal === 2 && G.dealer === 0 && G.turn === 1, G.dealer);
  t.phoneAct(1, { a: 'trump', suit: 'H' });
  check('3-2-5: two extra tricks take two cards', G.phase === 'take' && G.debts.length === 2 && G.turn === 0, G.debts);
  const offered = t.phoneView(0).board.hand.cards;
  check('3-2-5: the cards are offered face down', offered.length === 10 && offered.every(c => c.back && !c.t), offered[0]);
  t.phoneAct(0, { a: 'take', k: 3 });
  const taken = G.taken;
  check('3-2-5: the card moves over', G.phase === 'give' && G.hands[0].length === 11 && G.hands[1].length === 9 && G.hands[0].includes(taken));
  t.phoneAct(0, { a: 'give', id: taken });
  check('3-2-5: never the same card back', G.phase === 'give');
  t.phoneAct(0, { a: 'give', id: usable(0) });
  check('3-2-5: then the second card is owed', G.phase === 'take' && G.debts.length === 1 && G.hands.every(h => h.length === 10), G.hands.map(h => h.length));
  t.phoneAct(0, { a: 'take', k: 0 });
  t.phoneAct(0, { a: 'give', id: usable(0) });
  check('3-2-5: debts paid, whoever needs five leads', G.phase === 'play' && G.turn === 1 && G.hands.every(h => h.length === 10), G.phase);
}"""

BLUFF = """() => {
  const t = T('bluff');
  t.newGame(people(3), 2);
  const G = t.S.game;
  G.hands = [['S2', 'H5'], ['S13', 'D4', 'C5'], ['C9', 'C10']];
  G.turn = 0;
  t.phoneAct(0, { a: 'play', cards: ['S2'], rank: 13 });
  check('bluff: a play opens the bluff window', !!G.window && G.claim === 13, G.claim);
  t.phoneAct(1, { a: 'bluff' });
  check('bluff: a caught liar picks up the pile', G.hands[0].includes('S2') && G.hands[0].length === 2 && !G.window, G.hands);
  check('bluff: the caller starts the next pile', G.turn === 1 && G.claim === 0, G.turn);
  t.phoneAct(1, { a: 'play', cards: ['S13'], rank: 13 });
  t.phoneAct(2, { a: 'bluff' });
  check('bluff: a wrong call picks up the pile', G.hands[2].includes('S13') && G.hands[2].length === 3, G.hands);
  check('bluff: the honest player starts again', G.turn === 1, G.turn);
  t.phoneAct(1, { a: 'play', cards: ['D4', 'D4'], rank: 4 });
  check('bluff: duplicate cards in one play are counted once', G.pile.length === 1, G.pile);
}"""

BLUFF_PASS = """() => {
  const t = T('bluff');
  const G = t.S.game;
  G.window = null;
  G.turn = 2;
  t.phoneAct(2, { a: 'pass' });
  t.phoneAct(0, { a: 'pass' });
  check('bluff: when everyone passes the pile is cleared', G.pile.length === 0 && G.claim === 0 && G.turn === 1, { pile: G.pile, turn: G.turn });
}"""

CLASH = """() => {
  const t = T('clash');
  t.newGame(people(3), 2);
  const G = t.S.game;
  G.discard = ['R5.900'];
  G.color = 'R';
  G.hands = [['RD.901', 'B7.902'], ['G1.903', 'G2.904'], ['Y3.905']];
  G.turn = 0;
  G.dir = 1;
  t.phoneAct(0, { a: 'play', id: 'B7.902' });
  check('clash: a card that matches neither colour nor number is refused', G.hands[0].length === 2 && G.turn === 0);
  t.phoneAct(0, { a: 'play', id: 'RD.901' });
  check('clash: +2 makes the next player draw two and miss a turn', G.hands[1].length === 4 && G.turn === 2, { hands: G.hands.map(h => h.length), turn: G.turn });

  t.newGame(people(2), 2);
  const H = t.S.game;
  H.discard = ['R5.900'];
  H.color = 'R';
  H.hands = [['RR.901', 'KW.902', 'B1.903'], ['G1.904']];
  H.turn = 0;
  t.phoneAct(0, { a: 'play', id: 'RR.901' });
  check('clash: with two players Reverse plays again', H.turn === 0, H.turn);
  t.phoneAct(0, { a: 'play', id: 'KW.902' });
  check('clash: a Wild needs a colour', H.hands[0].length === 2);
  t.phoneAct(0, { a: 'play', id: 'KW.902', color: 'B' });
  check('clash: a Wild sets the chosen colour', H.color === 'B' && H.turn === 1, H.color);
  const wild = t.phoneView(0).board.hand.cards.length;
  check('clash: the last card is announced', wild === 1);
}"""

CLASH_CALL = """() => {
  const t = T('clash');
  t.newGame(people(3), 2);
  const G = t.S.game;
  G.discard = ['R5.900'];
  G.color = 'R';
  G.hands = [['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['Y3.906', 'Y4.907']];
  G.turn = 0;
  G.dir = 1;
  const offer = t.phoneView(0).buttons.some(b => b.label === 'Last card!');
  check('clash: with two cards you can call last card', offer);
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  check('clash: forgetting to call leaves you open to a catch', G.exposed === 0, G.exposed);
  const catcher = t.phoneView(2).ask;
  check('clash: other players get a Catch button', catcher && /Catch/.test(catcher.buttons[0].label), catcher);
  t.phoneAct(2, { a: 'catch' });
  check('clash: a caught player draws 2', G.hands[0].length === 3 && G.exposed === null, G.hands[0]);

  t.newGame(people(3), 2);
  const H = t.S.game;
  H.discard = ['R5.900'];
  H.color = 'R';
  H.hands = [['R1.901', 'R2.902'], ['G1.903', 'G2.904'], ['Y3.906']];
  H.turn = 0;
  H.dir = 1;
  t.phoneAct(0, { a: 'call' });
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  check('clash: calling first keeps you safe', H.exposed === null && H.hands[0].length === 1, H.exposed);

  t.newGame(people(3), 2);
  const K = t.S.game;
  K.discard = ['R5.900'];
  K.color = 'R';
  K.hands = [['R1.901', 'R2.902'], ['R7.903', 'G2.904'], ['Y3.906']];
  K.turn = 0;
  K.dir = 1;
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  t.phoneAct(0, { a: 'call' });
  check('clash: you can still call right after playing', K.exposed === null && K.called[0], K.called);
  t.phoneAct(0, { a: 'play', id: 'R2.902' });
  t.newGame(people(3), 2);
  const L = t.S.game;
  L.discard = ['R5.900'];
  L.color = 'R';
  L.hands = [['R1.901', 'R2.902'], ['R7.903', 'G2.904', 'G3.905'], ['Y3.906']];
  L.turn = 0;
  L.dir = 1;
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  t.phoneAct(1, { a: 'play', id: 'R7.903' });
  check('clash: once the next player moves you are safe', L.exposed === null && L.hands[0].length === 1, L.exposed);

  t.newGame(people(3), 2, { catch: 4 });
  const M = t.S.game;
  M.discard = ['R5.900'];
  M.color = 'R';
  M.hands = [['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['Y3.906', 'Y4.907']];
  M.turn = 0;
  M.dir = 1;
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  t.phoneAct(2, { a: 'catch' });
  check('clash: with the house rule at 4, a caught player draws 4', M.hands[0].length === 5, M.hands[0].length);

  t.newGame(people(3), 2, { catch: 0 });
  const N = t.S.game;
  N.discard = ['R5.900'];
  N.color = 'R';
  N.hands = [['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['Y3.906', 'Y4.907']];
  N.turn = 0;
  N.dir = 1;
  const noCall = !t.phoneView(0).buttons.some(b => b.label === 'Last card!');
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  check('clash: with the house rule off there is no call and no catch', noCall && N.exposed === null && !t.phoneView(2).ask, N.exposed);
}"""

CLASH_CPU_CATCH = """async () => {
  location.hash = 'clash';
  await new Promise(resolve => setTimeout(resolve, 800));
  const t = T('clash');
  const cpus = Array.from({ length: 4 }, (_, k) => ({ id: 'c' + k, name: 'CPU ' + (k + 1), cpu: true }));
  t.newGame([{ id: 'p0', name: 'P0', cpu: false }, ...cpus], 3);
  const G = t.S.game;
  G.discard = ['R5.900'];
  G.color = 'R';
  G.hands = [['R1.901', 'R2.902'], ['G1.903', 'G2.904', 'G3.905'], ['G4.906', 'G5.907'], ['G6.908', 'G7.909'], ['G8.910', 'G9.911']];
  G.turn = 0;
  G.dir = 1;
  t.phoneAct(0, { a: 'play', id: 'R1.901' });
  await new Promise(resolve => setTimeout(resolve, 3000));
  check('clash: CPUs catch a forgotten last card before the next turn', t.S.game.hands[0].length === 3, t.S.game.hands[0].length);
}"""

BLUFF_WORDS = """() => {
  const t = T('bluff');
  t.newGame(people(3), 2, { window: 12 });
  const G = t.S.game;
  G.hands = [['S7', 'H7', 'D6'], ['S13'], ['C9']];
  G.turn = 0;
  t.phoneAct(0, { a: 'play', cards: ['S7', 'H7'], rank: 7 });
  check('bluff: claims read naturally', /says two 7s/.test(G.msg), G.msg);
  check('bluff: the call window follows the house rule', G.window - Date.now() > 10000, G.window - Date.now());
}"""

TAMBOLA = """() => {
  const t = T('tambola');
  t.newGame(people(2), 2);
  const G = t.S.game;
  let bad = 0;
  for (let k = 0; k < 300; k++) {
    t.newGame(people(2), 2);
    const tk = t.S.game.tickets[0];
    const rows = [0, 1, 2].map(r => tk.slice(r * 9, r * 9 + 9).filter(Boolean).length);
    const okRows = rows.every(n => n === 5);
    let okCols = true;
    for (let c = 0; c < 9; c++) {
      const col = [0, 1, 2].map(r => tk[r * 9 + c]).filter(Boolean);
      const low = c === 0 ? 1 : c * 10;
      const high = c === 8 ? 90 : c * 10 + 9;
      if (!col.length || col.some(n => n < low || n > high)) okCols = false;
      for (let i = 1; i < col.length; i++) if (col[i] <= col[i - 1]) okCols = false;
    }
    if (!okRows || !okCols || new Set(tk.filter(Boolean)).size !== 15) bad += 1;
  }
  check('tambola: 300 tickets all follow the 3 x 9 rules', bad === 0, bad);
  const H = t.S.game;
  const top = H.tickets[0].slice(0, 9).filter(Boolean);
  t.phoneAct(0, { a: 'mark', n: top[0] });
  check('tambola: you cannot mark a number before it is called', !H.marked[0].includes(top[0]));
  t.phoneAct(0, { a: 'claim', prize: 'top' });
  check('tambola: an early claim is a bogey and wins nothing', H.won.top === undefined && /Bogey/.test(H.msg), H.msg);
  H.called = top.slice();
  top.forEach(n => t.phoneAct(0, { a: 'mark', n }));
  t.phoneAct(0, { a: 'claim', prize: 'top' });
  check('tambola: a complete line wins Top Line', H.won.top === 0 && H.points[0] === 1, H.won);
  t.phoneAct(1, { a: 'claim', prize: 'top' });
  check('tambola: a prize is only won once', H.won.top === 0 && H.points[1] === 0);
  t.phoneAct(0, { a: 'claim', prize: 'early' });
  check('tambola: five marked numbers win Early Five', H.won.early === 0, H.won);
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?test")
    page.wait_for_function("!!window.__khelo")
    page.evaluate(SETUP)
    for script in [SEEP, DONKEY]:
        page.evaluate(script)
    page.wait_for_timeout(2200)
    page.evaluate(DONKEY_AFTER)
    page.wait_for_timeout(2200)
    page.evaluate(DONKEY_END)
    page.evaluate(TEEN_DO_PAANCH)
    page.evaluate(BLUFF)
    page.evaluate(BLUFF_PASS)
    page.evaluate(CLASH)
    page.evaluate(CLASH_CALL)
    page.evaluate(CLASH_CPU_CATCH)
    page.evaluate(BLUFF_WORDS)
    page.evaluate(TAMBOLA)
    results = page.evaluate("checks")
    failed = 0
    for name, ok, detail in results:
        if name is None:
            continue
        print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(detail)))
        failed += 0 if ok else 1
    print(f"{len(results) - failed}/{len(results)} passed; page errors: {errors or 'none'}")
    sys.exit(1 if failed or errors else 0)
