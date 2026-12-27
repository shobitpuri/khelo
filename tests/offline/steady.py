"""The card table keeps its size and place for a whole game."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
GAMES = sys.argv[1:] or ["clash", "bluff", "donkey", "seep", "teendopaanch", "teenpatti", "poker"]
SIZES = {"laptop": (1210, 908), "phone": (390, 844), "small phone": (360, 640), "sideways": (844, 390)}
FAST = "localStorage.setItem('khelo-cpu-speed', 'fast'); const slow = setTimeout; window.setTimeout = (run, ms, ...rest) => slow(run, Math.min(ms || 0, 90), ...rest);"
PLAY = """async game => {
  const { S, phoneView, phoneAct } = window.__khelo.ctx(game).inspect();
  const root = document.getElementById('game-' + game).shadowRoot;
  const seen = new Set();
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const until = performance.now() + 7000;
  while (performance.now() < until && !S.game.over) {
    const box = root.getElementById('center').getBoundingClientRect();
    seen.add([box.top, box.width, box.height].map(Math.round).join(' '));
    const me = S.game.players.findIndex(p => !p.cpu);
    const view = phoneView(me);
    const hand = view.board && view.board.hand;
    const cards = hand ? hand.cards.filter(c => !c.off && c.moves && c.moves.length) : [];
    const asks = view.ask ? view.ask.buttons : [];
    if (view.turn || asks.length) {
      const button = pick([...asks, ...(cards.length ? [] : (view.buttons || []).filter(b => !b.off))]);
      if (button) phoneAct(me, button.act);
      else if (cards.length) phoneAct(me, pick(pick(cards).moves).act);
      else if (view.board.multi) phoneAct(me, { ...pick(view.board.multi).act, cards: [hand.cards[0].id] });
    }
    await new Promise(done => requestAnimationFrame(() => slow(done, 60)));
  }
  return [...seen];
}"""
HOLD = """async count => {
  const { table } = window.__khelo.ctx('bluff');
  const root = document.getElementById('game-bluff').shadowRoot;
  table.pause();
  table.edit(G => {
    const all = [...G.hands.flat(), ...G.pile];
    const me = G.players.findIndex(p => !p.cpu);
    Object.assign(G, { turn: me, timer: null, claim: 7, last: null, reveal: null });
    G.hands = G.hands.map((_, i) => (i === me ? all.slice(0, count) : all.slice(count + 2 * i, count + 2 * i + 2)));
    G.pile = all.slice(count + 2 * G.hands.length);
  });
  table.pause();
  await new Promise(done => setTimeout(done, 150));
  return Math.round(root.getElementById('center').getBoundingClientRect().height);
}"""
problems = 0


def many_cards():
    global problems
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        page = browser.new_page(viewport={"width": 360, "height": 640})
        page.goto(f"{BASE}/?test#bluff")
        page.wait_for_function("window.__khelo && document.getElementById('splash').hidden && document.getElementById('game-bluff')?.shadowRoot?.querySelector('#setup .primary')")
        page.locator("#game-bluff #setup .primary").click()
        page.wait_for_timeout(400)
        few, most = page.evaluate(HOLD, 9), page.evaluate(HOLD, 40)
        browser.close()
    problems += few != most
    return "" if few == most else f"{few} {most}"


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for game in GAMES:
        for name, (width, height) in SIZES.items():
            page = browser.new_page(viewport={"width": width, "height": height})
            page.add_init_script(FAST.replace("const slow", "window.slow"))
            page.goto(f"{BASE}/?test#{game}")
            page.wait_for_function("id => window.__khelo && document.getElementById('game-' + id)?.shadowRoot?.querySelector('.primary')", arg=game)
            page.evaluate("id => document.getElementById('game-' + id).shadowRoot.querySelector('.primary').click()", game)
            page.wait_for_timeout(500)
            sizes = page.evaluate(PLAY, game)
            problems += len(sizes) > 1
            print("FAIL" if len(sizes) > 1 else "PASS", f"{game} on a {name}: the table stays put", sizes if len(sizes) > 1 else "")
            page.close()

if "bluff" in GAMES:
    print("PASS" if not many_cards() else "FAIL", "bluff: holding 40 cards doesn't squeeze the table")
sys.exit(1 if problems else 0)
