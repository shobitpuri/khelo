"""Zindagi on one screen, in a room, and with a big screen: the cars drive, the camera follows, and every mode shows the same."""
import sys
from helpers import *

GAME = "document.getElementById('game-zindagi').shadowRoot"
DEVICE = "document.querySelector('.gamehost.device').shadowRoot"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:500])


def open_alone(browser, width, height, touch=True):
    page = browser.new_context(viewport={"width": width, "height": height}, is_mobile=touch, has_touch=touch, service_workers="block").new_page()
    page.on("pageerror", lambda e: check("no page errors", False, e))
    page.goto(BASE + "/?test#zindagi")
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")
    return page


def state(page, work):
    return page.evaluate(f"(() => {{ const G = __khelo.ctx('zindagi').table.game; return {work}; }})()")


def begin(page):
    page.locator("#game-zindagi #setup .primary").click()
    page.locator("#game-zindagi .woffer", has_text="Work").click()
    page.locator("#game-zindagi .woffer", has_text="payday").first.click()
    page.wait_for_selector("#game-zindagi .wspin.live")


SHOWN = """root => {
  const map = root.querySelector('.zmap').getBoundingClientRect();
  const car = root.querySelector('.zcar.on').getBoundingClientRect();
  return car.left >= map.left - 1 && car.right <= map.right + 1 && car.top >= map.top - 1 && car.bottom <= map.bottom + 1;
}"""


def alone(browser):
    page = open_alone(browser, 390, 844)
    begin(page)
    box = page.locator("#game-zindagi .center").bounding_box()
    check("you have a job, and a number", state(page, "!!G.career[0] && G.number[0] > 0"))
    check("your car is in sight", page.evaluate(f"({SHOWN})({GAME})"))
    page.locator("#game-zindagi .wspin").click()
    page.wait_for_selector("#game-zindagi .turning")
    page.wait_for_function(f"{GAME} && __khelo.ctx('zindagi').table.game.pos[0] > 0")
    drove = state(page, "[G.pos[0], G.wheel.n]")
    page.wait_for_function("!__khelo.ctx('zindagi').table.busy()")
    check("the wheel stops at the number the car drives", state(page, "G.wheel.spins") >= 1 and drove[1] in range(1, 11), drove)
    check("the table keeps its size", page.locator("#game-zindagi .center").bounding_box() == box)
    page.locator("#game-zindagi .zlook").click()
    whole = page.evaluate(f"(() => {{ const map = {GAME}.querySelector('.zmap').getBoundingClientRect(); const board = {GAME}.querySelector('.zboard').getBoundingClientRect(); return [board.width <= map.width + 1, board.height <= map.height + 1]; }})()")
    check("a tap shows the whole road", all(whole), whole)
    page.locator("#game-zindagi .zlook").click()
    check("another tap follows the cars again", page.evaluate(f"{GAME}.querySelector('.zboard').getBoundingClientRect().width") > 900)
    page.evaluate("__khelo.ctx('zindagi').table.edit(G => { G.turn = 0; G.phase = 'bet'; G.bets = [[], [], [], []]; })")
    page.locator("#game-zindagi [data-bet='3']").click()
    page.locator("#game-zindagi [data-bet='3'][aria-pressed=true]").wait_for()
    page.locator("#game-zindagi [data-bet='3']").click()
    page.locator("#game-zindagi [data-bet='4']").click()
    page.locator("#game-zindagi [data-bet='9']").click()
    page.wait_for_function("__khelo.ctx('zindagi').table.game.bets.length && __khelo.ctx('zindagi').table.game.bets[0].length")
    check("two numbers for the lucky wheel, and you can change your mind", state(page, "G.bets[0]") == [4, 9], state(page, "G.bets"))
    page.wait_for_selector("#game-zindagi .znote.more", state="attached", timeout=30000)
    check("somebody wins the jackpot", True)
    page.close()


def goes_on(browser):
    page = open_alone(browser, 1440, 900, touch=False)
    begin(page)
    check("a big window shows the whole road", page.evaluate(f"(() => {{ const map = {GAME}.querySelector('.zmap').getBoundingClientRect(); return {GAME}.querySelector('.zboard').getBoundingClientRect().width <= map.width + 1; }})()"))
    page.evaluate("__khelo.ctx('zindagi').table.edit(G => { G.players.forEach(player => { player.cpu = false; }); G.pos = [20, 40, 60, 80]; G.kids = [2, 0, 1, 0]; G.married[0] = true; G.cash[0] = 730000; })")
    page.wait_for_timeout(300)
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo && __khelo.ctx('zindagi').table.game")
    check("it goes on after closing", state(page, "[G.pos.join(), G.cash[0], G.kids[0]]") == ["20,40,60,80", 730000, 2])
    page.evaluate("""__khelo.ctx('zindagi').table.edit(G => { G.retired = [1, 2, 3]; G.turn = 0; G.phase = 'spin'; G.why = 'drive'; G.pos[0] = 125; G.career = ['chai', 'dj', 'coach', 'auto']; G.houses[0] = ['goa']; })""")
    page.locator("#game-zindagi .wspin").click()
    page.wait_for_selector("#game-zindagi .zcard.ledger:not([hidden])", timeout=20000)
    page.wait_for_selector("#game-zindagi #over:not([hidden])", timeout=40000)
    rows = page.locator("#game-zindagi #podium li").all_inner_texts()
    check("the end: everything is counted, and everyone has a place", len(rows) == 4 and all("₹" in row for row in rows), rows)
    page.close()


def big(browser):
    tv, code = open_tv(browser)
    tv.set_viewport_size({"width": 1600, "height": 900})
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    ravi = open_phone(browser, code, "Ravi")
    wait_text(ravi, "You're in")
    tap(asha, "Zindagi")
    tap(asha, "Start Zindagi")
    asha.locator(".woffer", has_text="Work").click()
    asha.locator(".woffer", has_text="payday").first.click()
    asha.wait_for_selector(".wspin.live")
    check("only the one whose turn it is can spin", ravi.locator(".wspin.live").count() == 0 and ravi.locator(".wspin").count() == 1)
    asha.locator(".wspin").click()
    for page in (asha, ravi):
        page.wait_for_selector(".wwheel .turning", timeout=5000)
    check("the wheel turns on every remote", True)
    frame = next(f for f in tv.frames if "frame" in f.url)
    frame.wait_for_function("[...document.querySelectorAll('.gamehost')].find(host => !host.hidden)?.shadowRoot.querySelector('.zwheel .turning')", timeout=5000)
    check("and on the big screen", True)
    clear = frame.evaluate("""(() => {
      const root = [...document.querySelectorAll('.gamehost')].find(host => !host.hidden).shadowRoot;
      const wheel = root.querySelector('.zwheel svg').getBoundingClientRect();
      return [...root.querySelectorAll('.seat, .zmap')].every(el => { const box = el.getBoundingClientRect(); return box.right <= wheel.left || box.left >= wheel.right || box.bottom <= wheel.top || box.top >= wheel.bottom; });
    })()""")
    check("the wheel covers nobody and no road", clear)
    ravi.wait_for_selector(".woffer", timeout=60000)
    check("then it is the other one's turn", ravi.locator(".woffer").count() == 2)
    check("no page errors", not errors, errors)


def own(browser):
    host = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    watch(host, "host")
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    code = host.text_content(".phinvite b")
    guest = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
    watch(guest, "guest")
    guest.goto(f"{BASE}/?room={code}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    wait_text(guest, "You're in")
    tap(host, "Zindagi")
    tap(host, "Start Zindagi")
    host.locator(".gamehost.device .woffer", has_text="Work").click()
    host.locator(".gamehost.device .woffer", has_text="payday").first.click()
    host.locator(".gamehost.device .wspin.live").click()
    guest.wait_for_function(f"{DEVICE}.querySelector('.turning')", timeout=6000)
    check("without a big screen everyone sees the wheel turn", True)
    guest.wait_for_function(f"{DEVICE}.querySelectorAll('.woffer').length === 2", timeout=60000)
    places = f"[...{DEVICE}.querySelectorAll('.zcar')].length"
    check("and the same cars", host.evaluate(places) == guest.evaluate(places) == 2)
    check("no page errors", not errors, errors)


SECTIONS = {"alone": alone, "goes_on": goes_on, "big": big, "own": own}

with sync_playwright() as p:
    chrome = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for name in sys.argv[1:] or SECTIONS:
        SECTIONS[name](chrome)
    chrome.close()
sys.exit(1 if problems else 0)
