"""Checks every game's setup screen follows the same pattern, and that kit setups carry names and colours into the game.

Saves a phone screenshot of each setup to /tmp/setup_<game>.png.
"""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
CLASSIC = ["ludo", "snakes", "business", "chess", "partychess", "checkers", "connect4", "wordtiles"]
KIT = ["clash", "bluff", "donkey", "tambola", "seep", "npat", "tictactoe", "rmcs", "dots", "hangman", "atlas"]
HOTSEAT = {"tictactoe", "dots", "hangman", "atlas"}

checks = []


def check(name, ok, detail=""):
    checks.append((name, bool(ok), detail))


def root_eval(page, game, body):
    return page.evaluate(f"(() => {{ const root = document.getElementById('game-{game}').shadowRoot; {body} }})()")


def open_setup(browser, game):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
    page.goto(f"{BASE}/#{game}")
    page.wait_for_function(f"document.getElementById('game-{game}')?.shadowRoot?.getElementById('setup')?.hidden === false")
    page.wait_for_timeout(300)
    return page


def shared_pattern(page, game):
    facts = root_eval(page, game, """
      const form = root.getElementById('setup');
      return {
        dots: !!form.querySelector('.quad'),
        title: form.querySelector('h2').textContent,
        start: form.querySelector('button[type=submit]').textContent.trim(),
        back: !!form.querySelector('.backlink'),
        rows: form.querySelectorAll('.prow, .side-row, .srow').length || form.querySelectorAll('[data-kind=cpu]').length
      };""")
    check(f"{game}: setup has the colour dots, title, back link and Start game", facts["dots"] and facts["title"] == "New game" and facts["back"] and facts["start"] == "Start game", facts)
    check(f"{game}: every seat can be set to Person or CPU", facts["rows"] >= 2, facts)


def kit_flow(page, game):
    counts = root_eval(page, game, "return [...root.querySelectorAll('#countSeg [data-n]')].map(b => +b.dataset.n);")
    if counts:
        target = counts[-1] if len(counts) < 3 else counts[1]
        root_eval(page, game, f"root.querySelector('#countSeg [data-n=\"{target}\"]').click();")
        rows = root_eval(page, game, "return root.querySelectorAll('#rows .prow').length;")
        check(f"{game}: the player tabs set the number of seats", rows == target, {"tabs": counts, "rows": rows})
    page.fill(f"#game-{game} #pname0", "Shobit")
    root_eval(page, game, "root.querySelector('.swatch[data-i=\"0\"][data-c=\"3\"]').click();")
    if game in HOTSEAT:
        root_eval(page, game, "root.querySelector('[data-kind=human][data-i=\"1\"]').click();")
        page.fill(f"#game-{game} #pname1", "Asha")
    else:
        locked = root_eval(page, game, "return root.querySelector('[data-kind=human][data-i=\"1\"]').disabled;")
        check(f"{game}: hands are secret, so other seats stay computer players", locked)
    root_eval(page, game, "root.querySelector('[data-kind=cpu][data-i=\"0\"]').click();")
    if game not in HOTSEAT:
        still = root_eval(page, game, "return root.querySelector('[data-kind=human][data-i=\"0\"]').getAttribute('aria-pressed');")
        check(f"{game}: seat 1 stays a person", still == "true", still)
    root_eval(page, game, "root.getElementById('setupForm').requestSubmit();")
    page.wait_for_timeout(400)
    game_state = page.evaluate(f"JSON.parse(localStorage.getItem('{game}-v1'))")
    players = game_state["game"]["players"]
    first = players[0]
    check(f"{game}: the typed name and chosen colour reach the game", first["name"] == "Shobit" and first["color"] == "#2563e0", first)
    if game in HOTSEAT:
        check(f"{game}: a second person can share the screen", players[1]["name"] == "Asha" and not players[1]["cpu"], players[1])


def last_person(browser):
    page = open_setup(browser, "dots")
    root_eval(page, "dots", "root.querySelector('[data-kind=cpu][data-i=\"0\"]').click();")
    pressed = root_eval(page, "dots", "return root.querySelector('[data-kind=human][data-i=\"0\"]').getAttribute('aria-pressed');")
    check("dots: the last person cannot be switched to CPU", pressed == "true", pressed)
    page.wait_for_timeout(500)
    on_top = root_eval(page, "dots", """
      const toast = root.querySelector('.toast');
      const box = toast.getBoundingClientRect();
      const hit = root.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return toast.classList.contains('show') && (hit === toast || toast.contains(hit));
    """)
    check("dots: the message about it shows on top of the setup card", on_top)
    page.close()


def cpu_speed(browser):
    page = open_setup(browser, "connect4")
    relaxed = root_eval(page, "connect4", "return root.querySelector('#paceField [data-pace=slow]').getAttribute('aria-pressed');")
    check("CPU speed starts on Relaxed", relaxed == "true", relaxed)
    hidden = root_eval(page, "connect4", "return root.getElementById('paceField').hidden;")
    check("CPU speed hides when nobody is a CPU", hidden)
    root_eval(page, "connect4", "root.querySelector('[data-kind=cpu][data-p=\"1\"]').click();")
    shown = root_eval(page, "connect4", "return !root.getElementById('paceField').hidden;")
    check("CPU speed shows once a CPU plays", shown)
    root_eval(page, "connect4", "root.querySelector('#paceField [data-pace=fast]').click();")
    page.reload()
    page.wait_for_function("document.getElementById('game-connect4')?.shadowRoot?.getElementById('paceField')")
    quick = root_eval(page, "connect4", "return root.querySelector('#paceField [data-pace=fast]').getAttribute('aria-pressed');")
    check("choosing Quick is remembered", quick == "true", quick)
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    errors = []
    for game in CLASSIC + KIT:
        page = open_setup(browser, game)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.screenshot(path=f"/tmp/setup_{game}.png", full_page=True)
        shared_pattern(page, game)
        if game in KIT:
            kit_flow(page, game)
        page.close()
    last_person(browser)
    cpu_speed(browser)
    failed = 0
    for name, ok, detail in checks:
        print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
        failed += 0 if ok else 1
    print(f"{len(checks) - failed}/{len(checks)} passed; page errors: {'; '.join(errors) or 'none'}")
    sys.exit(1 if failed or errors else 0)
