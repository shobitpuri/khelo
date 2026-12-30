"""Setup, rules and results look and behave the same in all 22 games."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
TITLES = {
    "ludo": "Ludo", "snakes": "Snakes & Ladders", "business": "Business", "chess": "Chess", "partychess": "Party Chess", "wordtiles": "Word Tiles",
    "checkers": "Chinese Checkers", "connect4": "Connect 4", "clash": "Colour Clash", "bluff": "Bluff", "donkey": "Bhabhi", "teendopaanch": "Teen Do Paanch", "teenpatti": "Teen Patti", "poker": "Poker", "tambola": "Tambola",
    "seep": "Seep", "npat": "Name Place Animal Thing", "tictactoe": "Tic Tac Toe", "rmcs": "Raja Mantri Chor Sipahi", "dots": "Dots and Boxes",
    "hangman": "Hangman", "atlas": "Atlas", "mahjong": "Mahjong Tiles", "solitaire": "Solitaire", "marbles": "Marble Solitaire", "sudoku": "Sudoku", "queens": "Queens", "crossword": "Crossword", "tippy": "Tippy Tippy Top", "zindagi": "Zindagi", "imposter": "Imposter"}
SIZES = [(360, 640), (390, 844), (844, 390), (768, 1024), (1440, 900), (2560, 1440)]
PLAIN_COLOURS = {"chess", "connect4"}
SECRET = {"clash", "bluff", "donkey", "tambola", "seep", "teendopaanch", "teenpatti", "poker", "npat", "rmcs"}
PEOPLE = ("imposter",)
ALONE = ("mahjong", "solitaire", "marbles", "sudoku", "queens", "crossword", "tippy")
COLOURS = ["#e03a3e", "#1e9e57", "#f5b800", "#2563e0", "#8b45c7", "#f0781e", "#0b7285", "#d6467f", "#5c940d", "#8d5a3b", "#3fa7dd", "#495057"]
failures = []

HELPERS = """
  const root = document.getElementById('game-' + id).shadowRoot;
  const $ = s => root.querySelector(s);
  const seen = el => {
    const r = el.getBoundingClientRect();
    if (!r.width || r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) return false;
    const hit = root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (el === hit || el.contains(hit));
  };
  const light = c => { const [r, g, b] = c.match(/[\\d.]+/g).map(Number).map(v => v / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return r * .2126 + g * .7152 + b * .0722; };
  const ratio = (a, b) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return +((hi + .05) / (lo + .05)).toFixed(2); };
"""


def check(name, ok, detail=""):
    if not ok:
        failures.append(name)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"), flush=True)


def ask(page, game, body):
    return page.evaluate(f"id => {{ {HELPERS} {body} }}", game)


def open_setup(browser, game, width=390, height=844, saved=""):
    phone = min(width, height) < 600
    page = browser.new_context(viewport={"width": width, "height": height}, is_mobile=phone, has_touch=phone).new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: check(f"{game}: no page errors", False, e))
    if saved:
        page.add_init_script(f"if (!sessionStorage.seeded) {{ sessionStorage.seeded = 1; {saved} }}")
    page.goto(f"{BASE}/#{game}")
    page.wait_for_function(f"document.getElementById('splash').hidden && document.getElementById('game-{game}')?.shadowRoot?.getElementById('setup')?.hidden === false")
    page.wait_for_timeout(450)
    return page


def looks(browser, game):
    page = open_setup(browser, game)
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(60)
        state = ask(page, game, """
          const rows = [...root.querySelectorAll('#setupForm .prow')];
          const wide = [...root.querySelectorAll('#setup *')].filter(e => e.checkVisibility() && !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName);
          return { start: seen($('#setupForm [type=submit]')), title: seen($('#setup h2')) && $('#setup h2').textContent, back: seen($('#setup [data-home]')), tallest: Math.max(...rows.map(r => r.offsetHeight)), rows: rows.length, wide: wide.slice(0, 3) };""")
        ok = state["start"] and state["title"] == TITLES[game] and state["back"] and state["rows"] >= (1 if game in ALONE else 2) and state["tallest"] <= max(72, height * 0.09) and not state["wide"]
        check(f"{game}: setup is one screen with Start in view at {width}x{height}", ok, state)
    page.close()


def players(browser, game):
    page = open_setup(browser, game)
    first = ask(page, game, "return [...root.querySelectorAll('#setupForm .prow')].map(r => ({ cpu: r.querySelector('[data-kind=cpu]') ? r.querySelector('[data-kind=cpu]').getAttribute('aria-pressed') === 'true' : true, hint: r.querySelector('input').placeholder }));")
    if game in PEOPLE:
        check(f"{game}: it starts with people only", not any(seat["cpu"] for seat in first), first)
    else:
        check(f"{game}: it starts as you against CPUs", not first[0]["cpu"] and all(seat["cpu"] for seat in first[1:]), first)
    names = [seat["hint"] for seat in first[1:]]
    check(f"{game}: CPUs have different family names", game in PEOPLE or len(set(names)) == len(names) and not any("CPU" in name or name.startswith("Player") for name in names), names)
    if game not in PLAIN_COLOURS:
        page.locator(f"#game-{game} .prow .pchip").first.click()
        opened = ask(page, game, "return [...root.querySelectorAll('.prow .sw')].filter(s => s.checkVisibility()).length;")
        other = ":not([aria-pressed=true])" if game in ALONE else ".taken"
        page.locator(f"#game-{game} .prow .swatch{other}").first.click()
        after = ask(page, game, "return { open: [...root.querySelectorAll('.prow .sw')].filter(s => s.checkVisibility()).length, focus: root.activeElement && root.activeElement.className };")
        check(f"{game}: the chip opens the colours, and choosing one closes them", opened == 1 and after["open"] == 0 and "pchip" in (after["focus"] or ""), (opened, after))
    page.locator(f"#game-{game} #setupForm input[maxlength]").first.fill("Shobit")
    page.locator(f"#game-{game} #setupForm [type=submit]").click()
    page.wait_for_timeout(250)
    if game == "wordtiles":
        page.wait_for_timeout(300)
    page.reload()
    page.wait_for_function(f"document.getElementById('splash').hidden && !!document.getElementById('game-{game}')?.shadowRoot?.getElementById('newBtn')")
    page.locator(f"#game-{game} #newBtn").click()
    confirm = page.locator(f"#game-{game} .overlay:not([hidden]) button", has_text="New game")
    if confirm.count():
        confirm.first.click()
    name = page.locator(f"#game-{game} #setupForm input[maxlength]").first.input_value()
    check(f"{game}: the last line-up is remembered", name == "Shobit", name)
    page.close()


def rules(browser, game):
    page = open_setup(browser, game, 360, 640)
    state = ask(page, game, """
      root.querySelectorAll('.overlay').forEach(o => { o.hidden = o.id !== 'rules'; });
      const about = $('#rules .about');
      return { title: $('#rules h2').textContent, about: about && about.textContent.length, close: seen($('#closeRules')), scrolls: [...root.querySelectorAll('#rules, #rules *')].some(e => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) };""")
    check(f"{game}: rules start with what the game is, and Got it is in view", state["title"] == TITLES[game] and (state["about"] or 0) > 30 and state["close"], state)
    page.close()


def results(browser, game):
    page = open_setup(browser, game, 360, 640)
    weak = []
    for colour in COLOURS:
        state = page.evaluate(f"""async ([id, colour]) => {{ {HELPERS}
          root.querySelectorAll('.overlay').forEach(o => {{ o.hidden = true; }});
          const {{ showResults }} = await import('/games/shared/results.js');
          const rows = [colour, '#1e9e57', '#f5b800', '#2563e0'].map(c => ({{ name: 'Bartholomew Khan', colour: c, note: '12 points' }}));
          showResults(root, {{ title: 'Bartholomew Khan wins!', colour, rows }});
          $('#over').hidden = false;
          await new Promise(done => setTimeout(done, 30));
          const title = $('#overTitle');
          const label = title.closest('.m-label');
          return {{ contrast: label ? ratio(getComputedStyle(title).color, getComputedStyle(label).backgroundColor) : 0, colour: label && getComputedStyle(label).backgroundColor, buttons: [...root.querySelectorAll('#over button')].filter(b => b.checkVisibility()).map(b => [b.textContent.trim(), seen(b)]), stamps: root.querySelectorAll('#over .m-stamp').length, places: root.querySelectorAll('#podium li').length }};
        }}""", [game, colour])
        if state["contrast"] < 3:
            weak.append((colour, state["contrast"]))
    check(f"{game}: the winner's name is readable on every colour", not weak, weak or state)
    labels = [name for name, _ in state["buttons"]]
    check(f"{game}: results offer Rematch, Change players and All games, all in view", all(b in labels for b in ("Rematch", "Change players", "All games")) and all(ok for _, ok in state["buttons"]), state["buttons"])
    check(f"{game}: every place is stamped", state["stamps"] == state["places"] == 4, state)
    page.close()


def many(browser, game):
    """Twelve players on a small phone, and a setup saved in 2.6.0."""
    page = open_setup(browser, "tambola", 360, 640)
    page.locator("#game-tambola #countSeg [data-n='12']").click()
    last = page.locator("#game-tambola .prow").nth(11)
    last.scroll_into_view_if_needed()
    check("tambola: with 12 players every row can be reached and Start stays put", last.is_visible() and ask(page, "tambola", "return seen($('#setupForm [type=submit]')) && root.querySelectorAll('.prow').length === 12;"))
    page.close()
    old = '{"setup":{"count":3,"players":[{"name":"Asha","color":"blue","cpu":false},{"name":"Ravi","color":"green","cpu":false},{"name":"","color":"yellow","cpu":true},{"name":"","color":"red","cpu":false}]},"rules":{},"sound":true,"game":null}'
    page = open_setup(browser, "ludo", saved=f"localStorage.setItem('ludo-v1', '{old}');")
    seats = ask(page, "ludo", "return [...root.querySelectorAll('.prow')].map(r => [r.querySelector('input').value, r.querySelector('[data-kind=cpu]').getAttribute('aria-pressed'), getComputedStyle(r).getPropertyValue('--c').trim()]);")
    check("ludo: a line-up saved in 2.6.0 opens as it was left", seats[0] == ["Asha", "false", "#2563e0"] and seats[1][:2] == ["Ravi", "false"] and seats[2][1] == "true" and len(seats) == 3, seats)
    page.close()


SECTIONS = {"looks": looks, "players": players, "rules": rules, "results": results, "many": many}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    section = sys.argv[1] if len(sys.argv) > 1 else ""
    games = sys.argv[2:] or list(TITLES)
    for name in [section] if section else SECTIONS:
        for game in games if name != "many" else ["tambola"]:
            SECTIONS[name](browser, game)
    browser.close()
print("failures:", len(failures) or "none")
sys.exit(1 if failures else 0)
