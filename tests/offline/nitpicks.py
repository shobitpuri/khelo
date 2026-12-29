"""Small things the owner noticed. Each one stays fixed."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SOUNDS = (Path(__file__).parents[2] / "web/games/shared/sounds.js").read_text(encoding="utf-8")
STARTS = "    source.start();"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def open_game(browser, game, script="", **size):
    page = browser.new_context(viewport={"width": 1210, "height": 908, **size}, service_workers="block").new_page()
    assert STARTS in SOUNDS
    page.route("**/sounds.js", lambda route: route.fulfill(content_type="text/javascript", body=SOUNDS.replace(STARTS, "    (window.heard ||= []).push(asked);" + STARTS)))
    page.add_init_script("window.heard = [];" + script)
    page.goto(f"{BASE}/?test#{game}")
    page.wait_for_function("id => window.__khelo && document.getElementById('game-' + id)?.shadowRoot?.querySelector('.primary')", arg=game)
    page.wait_for_function("document.getElementById('splash').hidden")
    return page


def start(page, game):
    page.locator(f"#game-{game} #setup .primary").click()
    page.wait_for_timeout(700)


def snake_is_heard_once(browser):
    page = open_game(browser, "snakes", "crypto.getRandomValues = list => list.fill(0);")
    check("drama dice are off unless you ask", not page.locator("#game-snakes #rDrama").evaluate("box => box.checked"))
    start(page, "snakes")
    page.evaluate("() => { const key = 'snakes-v1', saved = JSON.parse(localStorage.getItem(key)); saved.game.pos[saved.game.players[0].color] = 97; localStorage.setItem(key, JSON.stringify(saved)); }")
    page.reload()
    page.wait_for_function("document.getElementById('game-snakes')?.shadowRoot?.getElementById('die') && document.getElementById('splash').hidden")
    page.mouse.click(1180, 890)
    page.wait_for_timeout(500)
    page.locator("#game-snakes #die").click(force=True)
    page.wait_for_timeout(4200)
    heard = [name for name in page.evaluate("heard") if name in ("good", "bad", "big")]
    check("a snake is heard once, with the bad sound", heard[:1] == ["bad"] and heard.count("bad") == 1 and "big" not in heard, heard)
    page.close()


def six_to_start(browser):
    old = "if (!localStorage.getItem('snakes-v1')) localStorage.setItem('snakes-v1', JSON.stringify({ setup: { count: 2, players: ['red', 'green', 'yellow', 'blue'].map((color, i) => ({ name: '', color, cpu: i > 0 })) }, rules: { drama: true, sixToStart: false, bounce: false, threeSixes: true }, game: null }));"
    seen = lambda page: page.locator("#game-snakes #rStart").evaluate("box => box.checked")
    page = open_game(browser, "snakes")
    check("snakes: a 6 to start is on by default", seen(page))
    page.close()
    page = open_game(browser, "snakes", old)
    drama = page.locator("#game-snakes #rDrama").evaluate("box => box.checked")
    check("snakes: also for someone who played before, with their other choices kept", seen(page) and drama)
    page.locator("#game-snakes #rStart").evaluate("box => box.click()")
    page.reload()
    page.wait_for_function("document.getElementById('game-snakes')?.shadowRoot?.getElementById('rStart') && document.getElementById('splash').hidden")
    check("snakes: switched off, it stays off", not seen(page))
    page.close()


def timers_tick(browser):
    page = open_game(browser, "atlas")
    start(page, "atlas")
    page.wait_for_timeout(4300)
    ticks = page.evaluate("heard.filter(name => name === 'tick').length")
    check("a burning match ticks once a second", 3 <= ticks <= 5, ticks)
    page.evaluate("location.hash = ''")
    page.wait_for_timeout(300)
    page.evaluate("heard = []")
    page.wait_for_timeout(2300)
    check("and stops when you leave the game", not page.evaluate("heard.length"), page.evaluate("heard"))
    page.close()


def boards_turn(browser):
    for game, board in (("chess", "cboard"), ("partychess", "pboard")):
        page = open_game(browser, game)
        start(page, game)
        page.locator(f"#game-{game} #flipBtn").click()
        page.wait_for_timeout(120)
        turning = page.locator(f"#game-{game} #{board}").evaluate("el => el.getAnimations().length")
        page.wait_for_timeout(900)
        still = page.locator(f"#game-{game} #{board}").evaluate("el => el.getAnimations().length")
        check(f"{game}: the board turns, then rests", turning == 1 and still == 0, [turning, still])
        page.close()


def pencil_lines(browser):
    page = open_game(browser, "dots")
    start(page, "dots")
    running = "() => document.getElementById('game-dots').shadowRoot.getElementById('center').getAnimations({ subtree: true }).filter(a => a.playState === 'running' && a.effect.getTiming().iterations !== 1 || a.animationName === 'pencil' && a.playState === 'running').length"
    page.evaluate("() => { const t = __khelo.ctx('dots').inspect(); t.S.game.players[1].cpu = false; heard = []; t.phoneAct(0, { a: 'line', d: 'h', i: 0 }); }")
    page.wait_for_timeout(100)
    drawing = page.evaluate(running)
    page.wait_for_timeout(600)
    check("dots: a line is drawn, then never pulses", drawing == 1 and page.evaluate(running) == 0, drawing)
    check("dots: and sounds like a pencil", page.evaluate("heard.join()") == "pencil", page.evaluate("heard"))
    page.close()


CARDS = """async () => {
  const { cardHtml } = await import('/games/shared/cards.js');
  const css = await (await fetch('/games/shared/cards.css')).text();
  const box = document.body.appendChild(document.createElement('div'));
  const touching = [];
  for (const width of [30, 46, 60, 84, 150]) {
    for (const t of ['A', '2', '7', '10', 'J', 'Q', 'K']) {
      box.innerHTML = `<style>${css}</style><div style="--cw:${width}px">${cardHtml({ t, s: '\u2663', c: '#1b1b1b', bg: '#fff' })}</div>`;
      const ink = el => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect(); };
      const corner = [...box.querySelectorAll('.ix:not(.ix2) > *')].map(ink);
      const hat = box.querySelector('.pip svg');
      const middle = [hat ? hat.getBoundingClientRect() : ink(box.querySelector('.pip'))];
      const gap = width * 0.02;
      if (corner.some(a => middle.some(b => a.right + gap > b.left && a.bottom > b.top + gap && a.left < b.right && a.top < b.bottom))) touching.push(`${t} at ${width}px`);
    }
  }
  box.remove();
  return touching;
}"""


def cards_keep_clear(browser):
    page = browser.new_page()
    page.goto(BASE)
    page.wait_for_function("document.getElementById('splash').hidden")
    touching = page.evaluate(CARDS)
    check("cards: the corner never touches the middle", not touching, touching)
    page.close()


def cards_pile_up(browser):
    page = open_game(browser, "clash")
    start(page, "clash")
    page.evaluate("() => { const t = __khelo.ctx('clash').inspect(), G = t.S.game; G.discard.push(...G.deck.splice(0, 6)); t.render(); }")
    page.wait_for_timeout(700)
    pile = page.locator("#game-clash .top .crdpile > span")
    check("clash: played cards lie on each other", pile.count() == 5, pile.count())
    page.close()


def boxes_start_empty(browser):
    for game in ("npat", "atlas", "hangman"):
        page = open_game(browser, game)
        start(page, game)
        boxes = page.locator(f"#game-{game} input.winput")
        boxes.first.wait_for()
        for box in boxes.all():
            box.fill("Mango")
        page.wait_for_timeout(500)
        page.locator(f"#game-{game} #newBtn").click()
        page.locator(f"#game-{game} #askBtns button").first.click()
        start(page, game)
        boxes.first.wait_for()
        left = [box.input_value() for box in boxes.all()]
        check(f"{game}: a new game starts with empty boxes", not any(left), left)
        page.close()


def bars_match_home(browser):
    page = open_game(browser, "chess", width=390, height=844)
    start(page, "chess")
    page.goto("about:blank")
    page.goto(f"{BASE}/")
    page.wait_for_function("document.getElementById('splash').hidden")
    page.wait_for_timeout(600)
    colours = page.evaluate("() => [document.querySelector('meta[name=theme-color]').content, getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.getElementById('menu')).backgroundColor]")
    check("opening the app on a blue game: the phone's bars are blue too", colours == ["rgb(29, 26, 81)"] * 3, colours)
    page.close()



LOWEST = '''() => {
  const all = root => [...root.querySelectorAll('*')].flatMap(el => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const buttons = all(document).filter(el => el.matches('button, a[href]') && el.checkVisibility({ visibilityProperty: true }) && !el.closest('.home-strip, .s-tray'));
  return Math.round(Math.max(...buttons.map(el => el.getBoundingClientRect().bottom)));
}'''


FILLS_THE_SCREEN = """() => {
  const all = root => [...root.querySelectorAll('*')].flatMap(el => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  return all(document).filter(el => el.checkVisibility() && /auto|scroll/.test(getComputedStyle(el).overflowY)).filter(el => {
    const box = el.getBoundingClientRect();
    return box.top <= 0 && box.left <= 0 && box.width >= innerWidth && box.height >= innerHeight;
  }).map(el => el.id || el.className);
}"""


def nothing_moves_the_browser_bars(browser):
    """Chrome on phones takes a scrolling box as big as the screen for the page, and slides its bars away."""
    page = browser.new_context(viewport={"width": 412, "height": 730}, has_touch=True, is_mobile=True).new_page()

    def clear(name):
        page.wait_for_timeout(500)
        found = page.evaluate(FILLS_THE_SCREEN)
        check(f"{name}: nothing that scrolls fills the whole screen", not found, found)

    for name, path in (("Home", "/"), ("Settings", "/#settings"), ("Join", "/#join"), ("Ludo, setup", "/#ludo"), ("Hosting", "/#table")):
        page.goto("about:blank")
        page.goto(BASE + path)
        page.wait_for_function("document.getElementById('splash').hidden")
        clear(name)
    page.fill("#phName", "Mira")
    page.click("#phTable button[type=submit]")
    page.wait_for_selector(".phreacts")
    clear("The lobby")
    page.locator(".phgame", has_text="Tippy Tippy Top").scroll_into_view_if_needed()
    bar = page.evaluate("(() => { const bar = document.querySelector('.phreacts'); const { bottom } = bar.getBoundingClientRect(); return [innerHeight - bottom, getComputedStyle(bar).position]; })()")
    check("The lobby: the emojis are a row at the bottom, not laid over the list", 0 <= bar[0] <= 1 and bar[1] == "static", bar)
    page.close()


def above_the_browser_bar(browser):
    """Everything follows the height that can be seen, and Home itself never scrolls."""
    height, bar = 803, 72
    page = browser.new_context(viewport={"width": 412, "height": height}, has_touch=True, is_mobile=True).new_page()
    page.add_init_script(f"Object.defineProperty(VisualViewport.prototype, 'height', {{ get: () => {height - bar} }})")

    def clear(name):
        page.wait_for_timeout(700)
        lowest = page.evaluate(LOWEST)
        check(f"{name}: every button is above the browser's bar", 0 < lowest <= height - bar, lowest)

    def show(path):
        page.goto("about:blank")
        page.goto(BASE + path)
        page.wait_for_function("document.getElementById('splash').hidden")

    show("/")
    clear("Home")
    behind = page.evaluate("document.body.getBoundingClientRect().bottom")
    ends = page.evaluate("document.getElementById('menu').getBoundingClientRect().bottom")
    check("Home fills what can be seen, and no more", ends == behind == height - bar, [ends, behind])
    page.tap("#layout")
    clear("Home as a list")
    page.tap("#together")
    clear("Play together")
    show("/#join")
    clear("Join")
    show("/#settings")
    page.wait_for_timeout(300)
    tall = page.evaluate("document.getElementById('settings').getBoundingClientRect().bottom")
    check("Settings ends above the browser's bar", 0 < tall <= height - bar, tall)
    for game in ("ludo", "poker", "mahjong"):
        show(f"/#{game}")
        page.wait_for_selector(f"#game-{game} #setup .primary")
        clear(f"{game}, setup")
        start(page, game)
        clear(f"{game}, in play")
    show("/#table")
    page.fill("#phName", "Mira")
    clear("Opening a room")
    page.click("#phTable button[type=submit]")
    page.locator(".ol button:visible", has_text="Sudoku").first.click()
    page.wait_for_timeout(500)
    page.evaluate("document.getElementById('phScroll').scrollTo(0, 99999)")
    clear("The lobby, scrolled to its end")
    page.locator(".ol button:visible", has_text="Start Sudoku").first.click()
    page.wait_for_selector(".gamehost.device .sugrid", timeout=15000)
    clear("In a room")
    page.close()
    whole = browser.new_context(viewport={"width": 412, "height": 730}, has_touch=True, is_mobile=True).new_page()
    whole.add_init_script("Object.defineProperty(navigator, 'brave', { value: {} })")
    whole.goto(BASE + "/")
    whole.wait_for_function("document.getElementById('splash').hidden")
    whole.wait_for_timeout(300)
    ends = whole.evaluate("document.getElementById('menu').getBoundingClientRect().bottom")
    check("no empty strip under Home when nothing is covered, in Brave too", ends == 730, ends)
    whole.close()





# Discs under and in the four, so that they lie on something. The first player has the even moves.
FILLED = """four => {
  const height = Math.max(...four.map(([, r]) => r)) + 1;
  const moves = [];
  for (let r = 0; r < height; r++) for (let c = 0; c < 7; c++) moves.push(c);
  return moves;
}"""
STRUCK = """async ({ line, moves }) => {
  const { table } = window.__khelo.ctx('connect4');
  const root = document.getElementById('game-connect4').shadowRoot;
  table.pause();
  table.edit(G => { G.moves = moves; G.result = { winner: 0, line }; });
  await new Promise(done => setTimeout(done, 1100));
  const middles = [...root.querySelectorAll('.chip.win')].map(el => el.getBoundingClientRect()).map(r => [r.left + r.width / 2, r.top + r.height / 2]);
  const wood = root.querySelector('.strike .wood');
  const at = wood.getScreenCTM();
  const [ax, ay, bx, by] = ['x1', 'y1', 'x2', 'y2'].map((side, k) => wood[side].baseVal.value * (k % 2 ? at.d : at.a) + (k % 2 ? at.f : at.e));
  const long = Math.hypot(bx - ax, by - ay);
  const missed = middles.filter(([x, y]) => {
    const along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long;
    const aside = Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long;
    return along < 0 || along > long || aside > 6;
  });
  return { discs: middles.length, missed: missed.length };
}"""


def winning_line(browser):
    """The four that win, whichever of them was dropped last."""
    for width, height in ((390, 844), (1366, 768)):
        page = open_game(browser, "connect4", width=width, height=height)
        start(page, "connect4")
        for name, (dc, dr), (c, r) in (("across", (1, 0), (2, 1)), ("down", (0, 1), (3, 1)), ("rising", (1, 1), (2, 1)), ("falling", (1, -1), (2, 4))):
            four = [[c + dc * k, r + dr * k] for k in range(4)]
            for last in range(4):
                line = [four[last], *four[last + 1:], *reversed(four[:last])]
                moves = page.evaluate(FILLED, four)
                seen = page.evaluate(STRUCK, {"line": line, "moves": moves})
                check(f"Connect 4 {name}, disc {last + 1} dropped last, {width} wide: the match crosses all four", seen == {"discs": 4, "missed": 0}, seen)
        page.close()



STAMPED = """async seat => {
  const { table } = window.__khelo.ctx('teendopaanch');
  const root = document.getElementById('game-teendopaanch').shadowRoot;
  table.pause();
  table.edit(G => { G.moment = { n: ((G.moment && G.moment.n) || 0) + 1, pi: seat, text: 'Out of reach!', sound: 'good' }; });
  table.pause();
  const all = [];
  for (const start = performance.now(); performance.now() - start < 760;) {
    await new Promise(requestAnimationFrame);
    const stamp = root.querySelector('.seat .stamped');
    if (!stamp || performance.now() - start < 380) continue;
    const [box, own] = [stamp.getBoundingClientRect(), stamp.parentElement.getBoundingClientRect()];
    all.push({ left: box.left, right: innerWidth - box.right, off: Math.abs((box.left + box.right) - (own.left + own.right)) / 2 });
  }
  return { frames: all.length, left: Math.min(...all.map(a => a.left)), right: Math.min(...all.map(a => a.right)), off: Math.max(...all.map(a => a.off)) };
}"""


def stamps_can_be_read(browser):
    for width, height in ((360, 640), (390, 844), (1366, 768)):
        page = open_game(browser, "teendopaanch", width=width, height=height)
        start(page, "teendopaanch")
        for seat in range(3):
            seen = page.evaluate(STAMPED, seat)
            room = width / 3 if width < 600 else 0
            check(f"a stamp on player {seat + 1} at {width} wide is on the screen, on its player", seen["frames"] > 3 and seen["left"] >= 0 and seen["right"] >= 0 and seen["off"] <= max(4, room / 2), seen)
            page.wait_for_timeout(900)
        page.close()


ENDINGS = """async () => {
  const { showResults } = await import('/games/shared/results.js');
  const root = document.getElementById('game-tictactoe').shadowRoot;
  const rows = [['Shobit', 'Early Five, Top Line, Middle Line, Full House'], ['Anjii', 'Bottom Line'], ['Bartholomew the 3rd', '1240 points'], ['Jo', 'Early Five, Top Line, Middle Line, Bottom Line, Four Corners, Full House'], ['Maximiliana', '']];
  showResults(root, { title: 'Shobit wins!', text: 'Shobit got Full House.', colour: 'var(--p-red)', rows: rows.map(([name, note]) => ({ name, note, colour: 'var(--p-red)' })) });
  root.getElementById('setup').hidden = true;
  root.getElementById('over').hidden = false;
  await new Promise(done => setTimeout(done, 700));
  const lines = el => { const range = document.createRange(); range.selectNodeContents(el); return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size; };
  return [...root.querySelectorAll('.podium li')].map(li => {
    const [row, name, note] = [li, li.querySelector('b'), li.querySelector('small')].map(el => el.getBoundingClientRect());
    return { name: li.querySelector('b').textContent, lines: lines(li.querySelector('b')), out: name.right > row.right + 1 || note.right > row.right + 1 || note.bottom > row.bottom + 1, over: note.width > 0 && name.right > note.left + 1 && name.bottom > note.top + 1 && note.bottom > name.top + 1 };
  });
}"""


def results_keep_names(browser):
    for width, height in ((320, 568), (360, 640), (412, 915), (844, 390), (1366, 768)):
        for font in ("painted", "round", "easy"):
            context = browser.new_context(viewport={"width": width, "height": height}, service_workers="block")
            context.add_init_script(f"localStorage.setItem('khelo-look', JSON.stringify({{ theme: 'matchbox', font: '{font}' }}))")
            page = context.new_page()
            page.goto(f"{BASE}/?test#tictactoe")
            page.wait_for_function("window.__khelo && document.getElementById('splash').hidden && document.getElementById('game-tictactoe')?.shadowRoot?.querySelector('#setup .primary')")
            rows = page.evaluate(ENDINGS)
            bad = [row for row in rows if row["out"] or row["over"] or row["lines"] > (2 if " " in row["name"] else 1)]
            check(f"results at {width}x{height}, {font}: every name reads as a name", not bad and len(rows) == 5, bad)
            page.screenshot(path=f"/tmp/khelo-results-{width}-{font}.png")
            context.close()


SPILLED = """id => {
  const match = document.getElementById('game-' + id).shadowRoot.querySelector('khelo-match');
  const canvas = match.querySelector('canvas');
  let frame = match.parentElement;
  while (!parseFloat(getComputedStyle(frame).borderTopWidth)) frame = frame.parentElement;
  const [box, drawn] = [frame.getBoundingClientRect(), canvas.getBoundingClientRect()];
  const ratio = canvas.width / drawn.width;
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let outside = 0, burning = 0;
  for (let y = 0; y < canvas.height; y += 2) for (let x = 0; x < canvas.width; x += 2) {
    if (data[(y * canvas.width + x) * 4 + 3] < 8) continue;
    burning++;
    const [px, py] = [drawn.left + x / ratio, drawn.top + y / ratio];
    if (py < box.top + 1 || px < box.left + 1 || px > box.right - 1 || py > box.bottom - 1) outside++;
  }
  return { outside, burning, flame: Math.round(match.flame) };
}"""


def flames_stay_inside(browser):
    for game, width, height in (("mahjong", 390, 844), ("mahjong", 1366, 768), ("sudoku", 390, 844), ("sudoku", 844, 390), ("marbles", 360, 640), ("atlas", 390, 844), ("npat", 844, 390)):
        page = browser.new_context(viewport={"width": width, "height": height}).new_page()
        page.goto(f"{BASE}/?test#{game}")
        page.wait_for_function("id => window.__khelo && document.getElementById('splash').hidden && document.getElementById('game-' + id)?.shadowRoot?.querySelector('#setup .primary')", arg=game)
        if game == "mahjong":
            page.locator("#game-mahjong #options summary").click()
            page.locator("#game-mahjong [data-rule='minutes'][data-value='10']").click()
        elif game in ("sudoku", "marbles"):
            page.locator(f"#game-{game} #countBox [data-n='2']").click()
        start(page, game)
        if game in ("sudoku", "marbles"):
            page.locator(f"#game-{game} .act", has_text="Start").click()
        page.wait_for_timeout(500)
        most = [page.evaluate(SPILLED, game) for _ in range(6)]
        check(f"{game} at {width}x{height}: the match burns inside its frame", all(not now["outside"] and now["burning"] > 200 and now["flame"] >= 22 for now in most), most[:2])
        page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    only = sys.argv[1:]
    for job in (snake_is_heard_once, six_to_start, timers_tick, boards_turn, pencil_lines, cards_keep_clear, cards_pile_up, boxes_start_empty, bars_match_home, above_the_browser_bar, nothing_moves_the_browser_bars, flames_stay_inside, results_keep_names, winning_line, stamps_can_be_read):
        if not only or job.__name__ in only:
            job(browser)

sys.exit(1 if problems else 0)
