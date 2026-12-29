/* The rules of the card games and Tambola. */
import { sortByRank, sortBySuit } from '../../web/games/shared/deck.js';
import { T, check, done, people } from './bench.mjs';

{
  const bySuit = text => {
    const hand = text.split(' ');
    sortBySuit(hand, id => Number(id.slice(1)));
    return hand.join(' ');
  };
  check('a hand: black and red suits take turns', bySuit('D4 C9 H2 S5 D3 S2') === 'S2 S5 H2 C9 D3 D4', bySuit('D4 C9 H2 S5 D3 S2'));
  check('a hand: without clubs, the spades lie between the reds', bySuit('D4 S9 H2') === 'H2 S9 D4', bySuit('D4 S9 H2'));
  check('a hand: without hearts, the diamonds lie between the blacks', bySuit('C4 D9 S2') === 'S2 D9 C4', bySuit('C4 D9 S2'));
  check('a hand: only reds stay as they are', bySuit('D4 H2') === 'H2 D4', bySuit('D4 H2'));
  const same = ['D7', 'C7', 'H7', 'S7', 'D2'];
  sortByRank(same);
  check('a hand by number: the colours take turns too', same.join(' ') === 'D2 S7 H7 C7 D7', same);
}

{
  const t = T('seep');
  t.newGame(people(2), 2);
  const G = t.game;
  Object.assign(G, { phase: 'play', plays: 5, deck: [], turn: 0, bid: 9 });
  G.floor = [{ kind: 'card', id: 'H3' }, { kind: 'card', id: 'C4' }, { kind: 'card', id: 'D7' }];
  G.hands = [['S7', 'C2'], ['H9', 'H10']];
  let card = t.view(0).board.hand.cards.find(c => c.id === 'S7');
  const capture = card.moves.findIndex(m => /^Capture 3 /.test(m.label));
  check('seep: 7 captures 3+4 and 7 together', capture >= 0, card.moves.map(m => m.label));
  t.act(0, { a: 'move', card: 'S7', index: capture });
  check('seep: sweeping the floor scores a seep', G.seeps[0] === 1 && G.floor.length === 0, { seeps: G.seeps, floor: G.floor });
  check('seep: captured cards go to the team', G.taken[0].length === 4, G.taken);

  t.newGame(people(2), 2);
  const H = t.game;
  Object.assign(H, { phase: 'play', plays: 5, deck: [], turn: 0, bid: 9 });
  H.floor = [{ kind: 'card', id: 'H4' }, { kind: 'card', id: 'D2' }];
  H.hands = [['S5', 'C9', 'H6'], ['D11', 'H12', 'C13']];
  card = t.view(0).board.hand.cards.find(c => c.id === 'S5');
  const build = card.moves.findIndex(m => m.label === 'Build a house of 9');
  check('seep: 5 + 4 builds a house of 9 when you hold a 9', build >= 0, card.moves.map(m => m.label));
  check('seep: no house of 11 without an 11 in hand', !card.moves.some(m => /house of 11/.test(m.label)));
  t.act(0, { a: 'move', card: 'S5', index: build });
  const house = H.floor.find(i => i.kind === 'house');
  check('seep: the house is on the floor and owned', house && house.value === 9 && house.owner === 0, H.floor);
  const six = t.view(1);
  check('seep: player 2 can raise nothing without the card', six.board.hand.cards.every(c => !c.moves.some(m => /Raise/.test(m.label))));
  t.act(1, { a: 'move', card: 'D11', index: t.view(1).board.hand.cards.find(c => c.id === 'D11').moves.findIndex(m => /Throw/.test(m.label)) });
  const own = t.view(0).board.hand.cards.find(c => c.id === 'H6');
  check('seep: the house owner may not throw while other moves exist', !own.moves.some(m => /Throw/.test(m.label)) || own.moves.length === 1, own.moves.map(m => m.label));
  const nine = t.view(0).board.hand.cards.find(c => c.id === 'C9');
  const take = nine.moves.findIndex(m => /^Capture/.test(m.label));
  check('seep: the 9 captures its own house', take >= 0, nine.moves.map(m => m.label));

  t.newGame(people(2), 2);
  const B = t.game;
  B.hands[0] = ['S9', 'H2', 'C3', 'D4'];
  t.act(0, { a: 'bid', value: 9 });
  check('seep: bidding lays four floor cards', B.phase === 'play' && B.floor.length === 4, B.floor);
  const first = t.view(0).board.hand.cards;
  const offTarget = first.filter(c => c.id !== 'S9').flatMap(c => c.moves).filter(m => !/house of 9|Add to the house of 9/.test(m.label));
  check('seep: the first move must use the bid value', offTarget.length === 0, offTarget.map(m => m.label));
  const throwBid = first.find(c => c.id === 'S9').moves.findIndex(m => /Throw/.test(m.label));
  t.act(0, { a: 'move', card: 'S9', index: throwBid >= 0 ? throwBid : 0 });
  check('seep: after the bid everyone holds 12 cards in total', B.hands[0].length === 11 && B.hands[1].length === 12, B.hands.map(h => h.length));
  const all = [];
  for (const s of 'SHDC') for (let r = 1; r <= 13; r++) all.push(s + r);
  const pts = id => (id[0] === 'S' ? +id.slice(1) : id.slice(1) === '1' ? 1 : id === 'D10' ? 6 : 0);
  check('seep: the deck is worth 100 points', all.reduce((s, id) => s + pts(id), 0) === 100);
}

{
  const t = T('donkey');
  t.newGame(people(3), 2);
  const G = t.game;
  Object.assign(G, { turn: 0, order: [0, 1, 2], trick: [], out: [], lastTrick: { cards: [] } });
  G.hands = [['H5', 'S3'], ['H9', 'C4'], ['S2', 'D7']];
  t.act(0, { a: 'play', id: 'H5' });
  const legal = t.view(1).board.hand.cards.filter(c => !c.off).map(c => c.id);
  check('donkey: you must follow suit', legal.length === 1 && legal[0] === 'H9', legal);
  t.act(1, { a: 'play', id: 'C4' });
  check('donkey: an illegal card is refused', G.trick.length === 1, G.trick);
  t.act(1, { a: 'play', id: 'H9' });
  t.act(2, { a: 'play', id: 'S2' });
  check('donkey: a cut stops the round at once', G.pending && G.pending.kind === 'cut' && G.pending.who === 1, G.pending);
  t.step();
  check('donkey: the highest of the led suit picks up the round', G.hands[1].length === 4 && G.hands[1].includes('S2') && G.turn === 1, G.hands);
  t.newGame(people(3), 2);
  const H = t.game;
  Object.assign(H, { turn: 0, order: [0, 1, 2], trick: [], out: [], lastTrick: { cards: [] } });
  H.hands = [['H5', 'S3'], ['H9', 'C4'], ['H2', 'D7']];
  t.act(0, { a: 'play', id: 'H5' });
  t.act(1, { a: 'play', id: 'H9' });
  t.act(2, { a: 'play', id: 'H2' });
  check('donkey: a clean round is thrown away', H.pending && H.pending.kind === 'clean' && H.pending.who === 1, H.pending);
  t.step();
  check('donkey: thrown-away cards leave the game', H.hands.flat().length === 3 && H.turn === 1, H.hands);
  t.newGame(people(3), 2);
  const J = t.game;
  check('donkey: the Ace of spades holder starts', J.hands[J.turn].includes('S1'), J.turn);
  const opening = t.view(J.turn).board.hand.cards.filter(c => !c.off).map(c => c.id);
  check('donkey: the first card must be the Ace of spades', opening.length === 1 && opening[0] === 'S1', opening);
}

{
  const t = T('teendopaanch');
  const usable = pi => t.view(pi).board.hand.cards.find(c => !c.off).id;
  t.newGame(people(3), 2);
  const G = t.game;
  const first = (G.dealer + 1) % 3;
  check('3-2-5: five cards each before trump is picked', G.phase === 'trump' && G.turn === first && G.hands.every(h => h.length === 5) && G.stock.length === 15, G.hands);
  t.act((first + 1) % 3, { a: 'trump', suit: 'S' });
  check('3-2-5: nobody else can pick trump', G.phase === 'trump');
  t.act(first, { a: 'trump', suit: 'S' });
  check('3-2-5: then ten each, and no debts in the first deal', G.trump === 'S' && G.phase === 'play' && G.hands.every(h => h.length === 10), G.phase);

  Object.assign(G, { dealer: 2, turn: 0, trick: [], won: [0, 0, 0] });
  G.hands = [['H1', 'D8'], ['H8', 'S1'], ['S7', 'C9']];
  t.act(0, { a: 'play', id: 'H1' });
  t.act(1, { a: 'play', id: 'S1' });
  check('3-2-5: you must follow suit', G.trick.length === 1, G.trick);
  t.act(1, { a: 'play', id: 'H8' });
  t.act(2, { a: 'play', id: 'S7' });
  check('3-2-5: the lowest trump beats an ace', G.won.join() === '0,0,1' && G.pending, G.won);
  t.step();
  check('3-2-5: the winner leads next', G.turn === 2 && !G.trick.length, G.turn);
  t.act(2, { a: 'play', id: 'C9' });
  t.act(0, { a: 'play', id: 'D8' });
  t.act(1, { a: 'play', id: 'S1' });
  G.won = [7, 1, 2];
  t.step();
  check('3-2-5: the deal ends with points and debts', G.phase === 'tally' && G.points.join() === '7,1,2' && G.extra.join() === '2,-2,0', { points: G.points, extra: G.extra });

  t.act(1, { a: 'next' });
  check('3-2-5: the deal moves on', G.deal === 2 && G.dealer === 0 && G.turn === 1, G.dealer);
  t.act(1, { a: 'trump', suit: 'H' });
  check('3-2-5: two extra tricks take two cards', G.phase === 'take' && G.debts.length === 2 && G.turn === 0, G.debts);
  const offered = t.view(0).board.hand.cards;
  check('3-2-5: the cards are offered face down', offered.length === 10 && offered.every(c => c.back && !c.t), offered[0]);
  t.act(0, { a: 'take', k: 3 });
  const taken = G.taken;
  check('3-2-5: the card moves over', G.phase === 'give' && G.hands[0].length === 11 && G.hands[1].length === 9 && G.hands[0].includes(taken));
  t.act(0, { a: 'give', id: taken });
  check('3-2-5: never the same card back', G.phase === 'give');
  t.act(0, { a: 'give', id: usable(0) });
  check('3-2-5: then the second card is owed', G.phase === 'take' && G.debts.length === 1 && G.hands.every(h => h.length === 10), G.hands.map(h => h.length));
  t.act(0, { a: 'take', k: 0 });
  t.act(0, { a: 'give', id: usable(0) });
  check('3-2-5: debts paid, whoever needs five leads', G.phase === 'play' && G.turn === 1 && G.hands.every(h => h.length === 10), G.phase);
}

{
  const t = T('bluff');
  t.newGame(people(3), 2);
  const G = t.game;
  G.hands = [['S2', 'H5'], ['S13', 'D4', 'C5'], ['C9', 'C10']];
  G.turn = 0;
  t.act(0, { a: 'play', cards: ['S2'], rank: 13 });
  check('bluff: a play opens the bluff window', !!G.timer && G.claim === 13, G.claim);
  t.act(1, { a: 'bluff' });
  check('bluff: a caught liar picks up the pile', G.hands[0].includes('S2') && G.hands[0].length === 2 && !G.timer, G.hands);
  check('bluff: the caller starts the next pile', G.turn === 1 && G.claim === 0, G.turn);
  t.act(1, { a: 'play', cards: ['S13'], rank: 13 });
  t.act(2, { a: 'bluff' });
  check('bluff: a wrong call picks up the pile', G.hands[2].includes('S13') && G.hands[2].length === 3, G.hands);
  check('bluff: the honest player starts again', G.turn === 1, G.turn);
  t.act(1, { a: 'play', cards: ['D4', 'D4'], rank: 4 });
  check('bluff: duplicate cards in one play are counted once', G.pile.length === 1, G.pile);
  G.timer = null;
  G.turn = 2;
  t.act(2, { a: 'pass' });
  t.act(0, { a: 'pass' });
  check('bluff: when everyone passes the pile is cleared', G.pile.length === 0 && G.claim === 0 && G.turn === 1, { pile: G.pile, turn: G.turn });
}

{
  const t = T('bluff');
  t.newGame(people(3), 2, { window: 12 });
  const G = t.game;
  G.hands = [['S7', 'H7', 'D6'], ['S13'], ['C9']];
  G.turn = 0;
  t.act(0, { a: 'play', cards: ['S7', 'H7'], rank: 7 });
  check('bluff: claims read naturally', /says two 7s/.test(G.msg), G.msg);
  check('bluff: the call window follows the house rule', G.timer.until - Date.now() > 10000, G.timer.until - Date.now());
}

{
  const t = T('tambola');
  t.newGame(people(2), 2);
  let bad = 0;
  for (let k = 0; k < 300; k++) {
    t.newGame(people(2), 2);
    const tk = t.game.tickets[0];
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
  const H = t.game;
  const top = H.tickets[0].slice(0, 9).filter(Boolean);
  t.act(0, { a: 'mark', n: top[0] });
  check('tambola: you cannot mark a number before it is called', !H.marked[0].includes(top[0]));
  t.act(0, { a: 'claim', prize: 'top' });
  check('tambola: an early claim is a bogey and wins nothing', H.won.top === undefined && /Bogey/.test(H.msg), H.msg);
  H.called = top.slice();
  top.forEach(n => t.act(0, { a: 'mark', n }));
  t.act(0, { a: 'claim', prize: 'top' });
  check('tambola: a complete line wins Top Line', H.won.top === 0 && H.points[0] === 1, H.won);
  t.act(1, { a: 'claim', prize: 'top' });
  check('tambola: a prize is only won once', H.won.top === 0 && H.points[1] === 0);
  t.act(0, { a: 'claim', prize: 'early' });
  check('tambola: five marked numbers win Early Five', H.won.early === 0, H.won);
}

done();
