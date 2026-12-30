"""When a game ends in a room, the host is one tap from the lobby, and CPU players only come when asked."""
import sys
from helpers import *

GAMES = ["Ludo", "Snakes & Ladders", "Business", "Chess", "Party Chess", "Word Tiles", "Chinese Checkers", "Connect 4", "Colour Clash", "Bluff", "Bhabhi", "Tambola", "Seep", "Teen Do Paanch", "Teen Patti", "Poker", "Name Place Animal Thing", "Tic Tac Toe", "Raja Mantri Chor Sipahi", "Dots and Boxes", "Hangman", "Atlas", "Mahjong Tiles", "Solitaire", "Marble Solitaire", "Sudoku", "Queens", "Crossword"]
SIZES = [(390, 844), (360, 640), (844, 390), (1280, 720)]
RESULTS = """async players => {
  const { showResults } = await import('/games/shared/results.js');
  const root = document.querySelector('.gamehost.device').shadowRoot;
  showResults(root, { title: 'Asha wins!', colour: '#e03a3e', rows: Array.from({ length: players }, (_, i) => ({ name: 'Player ' + i, colour: '#e03a3e', note: '12 points' })) });
  root.getElementById('over').hidden = false;
  const labels = [...root.querySelectorAll('#over button')].filter(b => b.checkVisibility()).map(b => b.textContent.trim());
  const box = root.getElementById('changePlayers').getBoundingClientRect();
  const strip = document.getElementById('deviceReacts').getBoundingClientRect();
  return { labels, seen: box.width > 0 && box.top >= 0 && box.bottom <= strip.top + 1 && box.right <= innerWidth };
}"""
PRESS_LOBBY = "() => document.querySelector('.gamehost.device').shadowRoot.getElementById('changePlayers').click()"
IN_LOBBY = "You're the host"
NO_CPUS = ("Mahjong Tiles", "Solitaire", "Marble Solitaire", "Sudoku", "Queens", "Crossword")
ALONE = ("Hangman", *NO_CPUS)
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def host_a_room(browser):
    host = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    watch(host, "host")
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, IN_LOBBY, timeout=20000)
    return host


def add_and_remove_a_cpu(host, title):
    cpus = host.text_content(".phstep output")
    check(f"{title}: no CPU player is added for you", cpus == "0", cpus)
    host.click("button[aria-label='One more CPU player']")
    host.wait_for_timeout(250)
    added = host.text_content(".phstep output")
    host.click("button[aria-label='One less CPU player']")
    host.wait_for_timeout(250)
    check(f"{title}: + adds one CPU player and − takes one away", [added, host.text_content(".phstep output")] == ["1", "0"], added)


def every_game(browser, titles):
    host = host_a_room(browser)
    for title in titles:
        tap(host, title)
        host.locator("#phoneMain button", has_text="Start " + title).wait_for()
        host.wait_for_timeout(300)
        if title in NO_CPUS:
            check(f"{title}: no CPU players to add", host.locator(".phstep").count() == 0)
        else:
            add_and_remove_a_cpu(host, title)
        why = host.locator(".pherr")
        alone = title in ALONE
        check(f"{title}: one player can start" if alone else f"{title}: and it says why, right by the button", why.count() == 0 if alone else "Add a CPU player or wait for a friend" in why.inner_text() and why.bounding_box()["y"] < 844 - 120, why.all_inner_texts())
        start = host.locator("#phoneMain button", has_text="Start " + title).bounding_box()
        strip = host.locator(".phreacts").bounding_box()
        check(f"{title}: the emoji row never covers Start", start["y"] + start["height"] <= strip["y"], [start, strip])
        tap(host, "Start " + title)
        host.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
        host.wait_for_function("document.getElementById('splash').hidden")
        for width, height in SIZES:
            host.set_viewport_size({"width": width, "height": height})
            host.wait_for_timeout(150)
            shown = host.evaluate(RESULTS, 4)
            fine = shown["seen"] and "Back to the lobby" in shown["labels"] and "Play again" in shown["labels"] and "All games" not in shown["labels"]
            if not fine:
                check(f"{title} at {width}x{height}: Back to the lobby is there to tap", False, shown)
        host.set_viewport_size({"width": 390, "height": 844})
        host.evaluate(PRESS_LOBBY)
        wait_text(host, IN_LOBBY)
        check(f"{title}: it goes to the lobby, with no question asked", host.locator(".gamehost.device").count() == 0 and host.locator("#phoneSheet").is_hidden())
        fewer = host.locator("button[aria-label='One less CPU player']:not([disabled])")
        while fewer.count():
            fewer.click()
            host.wait_for_timeout(200)


def play_to_the_end(host, name):
    tap(host, "Connect 4")
    tap(host, "Start Connect 4")
    host.wait_for_timeout(2500)
    host.evaluate(CPUS)
    button = host.locator("button:visible", has_text="Back to the lobby")
    button.wait_for(timeout=90000)
    host.wait_for_timeout(1500)
    button.click()
    wait_text(host, IN_LOBBY)
    check(f"{name}: a finished game leads back to the lobby", host.locator(".gamehost.device").count() == 0)


def big_screen(browser):
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, IN_LOBBY)
    play_to_the_end(asha, "with a big screen")


def finished(browser):
    host = host_a_room(browser)
    play_to_the_end(host, "without a big screen")
    guest = open_phone(browser, host.text_content(".phinvite b"), "Ravi")
    host.wait_for_timeout(500)
    tap(host, "Ludo")
    host.wait_for_timeout(400)
    fewer = host.locator("button[aria-label='One less CPU player']:not([disabled])")
    while fewer.count():
        fewer.click()
        host.wait_for_timeout(200)
    tap(host, "Start Ludo")
    guest.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
    labels = guest.evaluate(RESULTS, 2)["labels"]
    check("a guest waits for the host, and can leave", labels == ["Leave the room"] or labels == ["See the board", "Leave the room"], labels)
    guest.context.close()
    host.wait_for_selector("#deviceReacts")
    host.wait_for_timeout(4000)
    host.evaluate(RESULTS, 2)
    host.evaluate("() => document.querySelector('.gamehost.device').shadowRoot.getElementById('rematch').click()")
    host.wait_for_timeout(1500)
    check("Play again without enough players goes to the lobby, not nowhere", host.locator("text=" + IN_LOBBY).is_visible())
    host.context.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    parts = sys.argv[1:] or ["finished", "big", "0", "1", "2"]
    for part in parts:
        if part == "finished":
            finished(browser)
        elif part == "big":
            big_screen(browser)
        else:
            every_game(browser, GAMES[int(part)::3])
sys.exit(1 if problems else 0)
