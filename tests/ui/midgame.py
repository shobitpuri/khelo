"""Plays every game into its middle and measures each new situation at many sizes, laptops at 125% and 150% included.

A computer player makes the moves, sped up. Whenever the screen offers something it has not offered before, the game
stops and tests/ui/audit.js looks at it at every size. Pictures of what is wrong land in /tmp/midgame/.

Usage: midgame.py [game ...]   SIZES=1536x730,1280x585 limits the sizes, SEED=2 plays another game
"""
import json
import os
import re
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
OUT = Path("/tmp/midgame")
HERE = Path(__file__).parent
AUDIT = (HERE / "audit.js").read_text(encoding="utf-8")
MARK = re.search(r'MARK = """(.*?)"""', (HERE / "layout_audit.py").read_text(encoding="utf-8"), re.S)[1]
GAMES = re.findall(r"(\w+): \{ title", (HERE / "../../web/app/registry.js").read_text(encoding="utf-8"))
LAPTOPS = ["1536x730", "1280x585", "1366x625", "1280x530", "1440x780", "1920x950"]
OTHERS = ["1024x700", "820x1180", "390x844", "390x664", "360x640", "844x390"]
SIZES = [tuple(map(int, size.split("x"))) for size in (os.environ.get("SIZES") or ",".join(LAPTOPS + OTHERS)).split(",")]
SITUATIONS = int(os.environ.get("SITUATIONS", 14))
SECONDS = int(os.environ.get("SECONDS", 150))
LOOK = os.environ.get("KHELO_LOOK", "")

# Time runs faster while nobody looks.
CLOCK = """(() => {
  const real = Date.now.bind(Date), wait = window.setTimeout.bind(window);
  let rate = 1, at = real(), shown = at;
  const now = () => shown + (real() - at) * rate;
  Date.now = () => Math.round(now());
  window.setTimeout = (run, ms, ...rest) => wait(run, (ms || 0) / rate, ...rest);
  window.__rate = next => { shown = now(); at = real(); rate = next; };
})();"""

SETUP = """async id => {
  const { engineOf } = await import('/app/loader.js');
  const ctx = __khelo.ctx(id);
  const root = document.getElementById('game-' + id).shadowRoot;
  const seen = new Set();
  const visible = el => el.checkVisibility() && el.getBoundingClientRect().width > 1;
  window.__mid = {
    state() {
      const { table } = ctx;
      const G = table.game;
      if (!G) return { over: false, still: false };
      const over = engineOf(id).turnOf(G) < 0;
      const seat = engineOf(id).turnOf(G);
      const mine = !over && !!G.players[seat] && !G.players[seat].cpu;
      const words = [...root.querySelectorAll('.gamebody button, .prompt, .ask h3, .overlay:not([hidden]) h2')].filter(el => visible(el) && !el.disabled && !el.closest('.hand, .bar, .cell')).map(el => (el.textContent || '').replace(/[0-9₹,.♠♥♦♣\\ufe0e]+/g, '').trim().slice(0, 14));
      const cards = root.querySelectorAll('.hand button').length;
      const most = Math.max(window.__most || 0, cards);
      const more = cards > (window.__most || 0) + 2;
      if (more) window.__most = most;
      const sign = [G.phase || '', [...new Set(words)].sort().join('|'), more ? cards : ''].join('~');
      if (!table.busy() && mine && G.at !== window.__at) window.__turns = (window.__turns || 0) + 1;
      window.__at = G.at;
      const due = (window.__turns || 0) >= 9;
      return { over, still: !table.busy(), mine, fresh: due || !seen.has(sign), sign, cards };
    },
    saw(sign) { seen.add(sign); window.__turns = 0; },
    move() {
      const { table } = ctx;
      const G = table.game;
      const engine = engineOf(id);
      const seat = engine.turnOf(G);
      if (seat < 0 || !G.players[seat] || table.busy()) return;
      const whole = table.whole;
      const thought = () => {
        try {
          return engine.think(whole, seat);
        } catch (error) {
          return null;
        }
      };
      if (window.__solve && window.__solve[id]) window.__solve[id](table, whole);
      else if (!G.players[seat].cpu) {
        const action = thought();
        if (action && table.act(action) !== false) return;
        const offers = (JSON.stringify(engine.remote(table.game, seat, false)).match(/"act":\\{[^{}]*\\}/g) || []).map(text => JSON.parse(text.slice(6))).filter(({ a }) => !['resign', 'draw', 'stop'].includes(a));
        offers.sort(() => Math.random() - 0.5).some(offer => table.act(offer) !== false);
      }
    }
  };
  const any = list => list[Math.floor(Math.random() * list.length)];
  const go = table => { if (table.game.phase === 'ready') { table.act({ a: 'go' }); return true; } return false; };
  window.__solve = {
    async mahjong(table, G) { if (go(table)) return; const { pairsIn } = await import('/games/mahjong/rules.js'); const pairs = pairsIn(G.boards[G.turn].tiles); table.act(pairs.length ? { a: 'pair', i: any(pairs)[0], j: 0, ...(([i, j]) => ({ i, j }))(any(pairs)) } : { a: 'mix' }); },
    solitaire(table) { if (go(table)) return; const spots = ['waste', ...Array.from({ length: 7 }, (_, k) => 'pile' + k)]; for (const from of spots) for (const to of ['home', ...spots.slice(1)]) for (const count of [1, 2, 3, 5]) if (table.act({ a: 'move', from, to, count }) === true) return; table.act({ a: 'draw' }); },
    async marbles(table, G) { if (go(table)) return; const { jumpsFrom } = await import('/games/marbles/engine.js'); const board = G.boards[G.turn]; const jumps = board.holes.flatMap((_, from) => jumpsFrom(board, from).map(to => ({ from, to }))); if (jumps.length) table.act({ a: 'jump', ...any(jumps) }); },
    sudoku(table, G) { if (go(table)) return; const board = G.boards[G.turn]; const i = board.cells.findIndex((n, k) => !n); if (i >= 0) table.act({ a: 'put', i, n: board.answer[i] }); },
    queens(table, G) { if (go(table)) return; const board = G.boards[G.turn]; const i = board.answer.find(k => board.marks[k] !== 2); if (i !== undefined) table.act({ a: 'set', i, mark: 2 }); },
    crossword(table, G) { if (go(table)) return; const board = G.boards[G.turn]; const i = board.used.findIndex((used, k) => used && board.letters[k] !== board.answer[k]); if (i >= 0) table.act({ a: 'put', i, letter: board.answer[i] }); },
    tippy(table) { const seat = table.seat(); const offers = JSON.stringify(engineOf(id).remote(table.game, seat, false)).match(/"act":\\{[^{}]*\\}/g) || []; const acts = offers.map(text => JSON.parse(text.slice(6))).filter(({ a }) => a !== 'stop'); if (acts.length) table.act(any(acts)); },
    imposter(table, G) { const seat = table.seat(); const cells = G.phase === 'vote' ? { a: 'vote', target: G.round % 2 ? G.imposters[0] : any([0, 1, 2, 3]) } : G.phase === 'guess' ? { a: 'guess', k: any([0, 1, 2]) } : { a: { look: 'seen', talk: 'ready' }[G.phase] || 'next' }; table.act(cells); },
    npat(table, G) { const seat = table.seat(); for (const cat of ['name', 'place', 'animal', 'thing']) table.act({ a: 'answer', cat, value: G.letter + 'abcdefghijkl' }); if (table.act({ a: 'stop' }) !== true) table.act({ a: 'ready' }); },
    tambola(table, G) { const seat = table.seat(); G.tickets[seat].filter(n => n && G.called.includes(n) && !G.marked[seat].includes(n)).forEach(n => table.act({ a: 'mark', n })); }
  };
}"""

PICK = """id => {
  const root = document.getElementById('game-' + id).shadowRoot;
  const cards = [...root.querySelectorAll('.hand button:not(.dim)')];
  cards.slice(0, 2).forEach(card => { if (!root.querySelector('.hand .sel')) card.click(); });
}"""

found = {}


def look(page, game, sign, names):
    for w, h in SIZES:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(140)
        issues = page.evaluate(AUDIT)
        for issue in issues:
            words = re.sub(r'"[^"]*"', "", issue["el"])
            key = (game, f"{w}x{h}", issue["kind"], words, re.sub(r'"[^"]*"', "", issue["other"]))
            if key in found:
                continue
            found[key] = (names, issue)
        if any(found.get((game, f"{w}x{h}", i["kind"], re.sub(r'"[^"]*"', "", i["el"]), re.sub(r'"[^"]*"', "", i["other"])), ("",))[0] == names for i in issues):
            page.evaluate(MARK, issues)
            page.screenshot(path=str(OUT / f"{game}-{w}x{h}-{names}.png"))
            page.evaluate("document.querySelectorAll('[data-audit]').forEach(mark => mark.remove())")


def play(browser, game):
    page = browser.new_context(viewport={"width": 1536, "height": 730}, service_workers="block").new_page()
    page.on("pageerror", lambda e: found.setdefault((game, "", "page-error", str(e)[:80], ""), ("", {"el": str(e)[:200], "other": "", "detail": ""})))
    page.add_init_script(CLOCK)
    if LOOK:
        page.add_init_script(f"localStorage.setItem('khelo-look', {json.dumps(LOOK)})")
    page.goto(f"{BASE}/?test#{game}")
    page.wait_for_function(f"document.getElementById('splash').hidden && window.__khelo && document.getElementById('game-{game}').shadowRoot.getElementById('setup').hidden === false")
    page.evaluate(f"document.getElementById('game-{game}').shadowRoot.querySelector('#setup form').requestSubmit()")
    page.evaluate(SETUP, game)
    page.evaluate("window.__midGame = true")
    until = time.time() + SECONDS
    looked = 0
    stuck = 0
    page.evaluate("__rate(14)")
    while time.time() < until and looked < SITUATIONS:
        now = page.evaluate("__mid.state()")
        if now["over"]:
            page.evaluate("__rate(1)")
            page.wait_for_timeout(1700)
            look(page, game, "over", f"{looked:02d}-over")
            looked += 1
            break
        if now["still"] and now.get("mine") and now["fresh"]:
            page.evaluate("__rate(1)")
            page.wait_for_timeout(120)
            page.evaluate("sign => __mid.saw(sign)", now["sign"])
            look(page, game, now["sign"], f"{looked:02d}")
            looked += 1
            if now["cards"] and looked % 3 == 1:
                page.evaluate(PICK, game)
                page.wait_for_timeout(120)
                look(page, game, now["sign"], f"{looked:02d}-picked")
            page.evaluate("__rate(14)")
        page.evaluate("__mid.move()")
        page.wait_for_timeout(35)
    page.close()
    print(f"{game}: {looked} situations at {len(SIZES)} sizes")


OUT.mkdir(exist_ok=True)
chosen = sys.argv[1:] or GAMES
for game in chosen:
    for old in OUT.glob(f"{game}-*.png"):
        old.unlink(missing_ok=True)
with sync_playwright() as p:
    chrome = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for game in chosen:
        play(chrome, game)
    chrome.close()
grouped = {}
for (game, size, kind, el, other), (names, issue) in found.items():
    grouped.setdefault((game, kind, el, other), []).append((size, names, issue))
for (game, kind, el, other), items in sorted(grouped.items()):
    size, names, issue = items[0]
    against = f" vs {issue['other']}" if issue["other"] else ""
    print(f"BAD {game}: {kind} {issue['el']}{against} — {issue['detail']} [{', '.join(size for size, _, _ in items)}] {names}")
print(f"{len(grouped)} problems")
sys.exit(1 if grouped else 0)
