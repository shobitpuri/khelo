"""Khelo is updated in the middle of a game: every page takes the new version by itself, and the game goes on."""
import socket
import helpers
from helpers import *

problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail, flush=True)


def free_port():
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        return free.getsockname()[1]


def updating_server():
    port = free_port()
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
    server = subprocess.Popen(["node", "tests/server/updating.mjs", str(port), str(free_port())], cwd=root, stdin=subprocess.PIPE)
    atexit.register(server.kill)
    helpers.BASE = f"http://127.0.0.1:{port}"
    helpers.wait_for_server(helpers.BASE)
    return server


SEEN = "async () => { const { phone } = await import('/online/phone.js'); return phone.state && phone.state.game ? phone.state.game.view.moves : null }"
UPDATED = "getComputedStyle(document.documentElement).getPropertyValue('--updated')"


def drop(page, column):
    page.evaluate("""async c => {
      const { phone } = await import('/online/phone.js');
      const { game } = phone.state;
      phone.link.tell({ c: 'act', act: { a: 'drop', c }, at: game.view.at, mine: 0, round: game.round });
    }""", column)
    page.wait_for_timeout(500)


with sync_playwright() as p:
    server = updating_server()
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha, ravi = (open_phone(browser, code, name) for name in ("Asha", "Ravi"))
    wait_text(asha, "You're the host")
    tap(asha, "Connect 4")
    tap(asha, "Start Connect 4")
    ravi.wait_for_function("document.querySelector('.phgame, #phFit')")
    ravi.wait_for_timeout(800)
    drop(asha, 3)
    drop(ravi, 4)
    check("two moves are played before the update", ravi.evaluate(SEEN) == [3, 4], ravi.evaluate(SEEN))
    server.stdin.write(b"update\n")
    server.stdin.flush()
    for name, page in (("a player", asha), ("the other player", ravi), ("the big screen", tv)):
        try:
            page.wait_for_function(f"{UPDATED}.trim() === 'yes'", timeout=20000)
            check(f"{name} has the new version, without anyone touching it", True)
        except Exception as error:
            check(f"{name} has the new version, without anyone touching it", False, str(error)[:200])
    asha.wait_for_timeout(1500)
    check("the game is where it was", asha.evaluate(SEEN) == [3, 4] and ravi.evaluate(SEEN) == [3, 4], [asha.evaluate(SEEN), ravi.evaluate(SEEN)])
    drop(asha, 5)
    check("and goes on", ravi.evaluate(SEEN) == [3, 4, 5], ravi.evaluate(SEEN))
    check("the big screen shows the game again", tv.locator("#tvHud").is_visible() and tv.text_content("#tvMiniCode") == code)

sys.exit(1 if problems else 0)
