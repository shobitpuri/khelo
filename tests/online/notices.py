"""Who is online, and Khelo's own notifications: three people with accounts, each on a device of their own."""
import random
import sys
import helpers
from helpers import *

problems = 0
ASK = "async ([path, said]) => (await fetch('/me' + path, said ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) } : {})).json()"
HEARD = """const start = AudioBufferSourceNode.prototype.start;
window.heard = 0;
AudioBufferSourceNode.prototype.start = function (...args) { window.heard += 1; return start.apply(this, args); };"""
SIZES = [(390, 844), (320, 640), (844, 390), (820, 1180), (1280, 585), (1600, 900), (2560, 1440)]


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:400])


class Person:
    def __init__(self, browser, name, face, size=(390, 844)):
        self.name = f"{name} {random.randint(1000, 9999)}"
        self.page = browser.new_page(viewport={"width": size[0], "height": size[1]})
        watch(self.page, name)
        self.page.add_init_script(HEARD)
        self.open()
        self.id = self.ask("/join", {"name": self.name, "password": "mango lassi monsoon", "face": face})["me"]["id"]
        self.open()

    def open(self, where=""):
        self.page.goto(f"{helpers.BASE}/?test{where}")
        self.page.reload()
        self.page.wait_for_function("document.getElementById('splash').hidden")

    def ask(self, path, said=None):
        return self.page.evaluate(ASK, [path, said])

    def card(self, words, ms=9000):
        self.page.wait_for_function("words => document.querySelector('.notice.shown')?.textContent.includes(words)", arg=words, timeout=ms)

    def has_card(self):
        return self.page.evaluate("!!document.querySelector('.notice.shown')")

    def no_card(self):
        self.page.wait_for_function("!document.querySelector('.notice.shown')", timeout=9000)


def become_friends(asha, ravi):
    asha.open("#me/now")
    asha.page.wait_for_selector(f"[data-do=askId][data-id='{ravi.id}']")
    asha.page.click(f"[data-do=askId][data-id='{ravi.id}']")
    ravi.card("wants to be friends")


def the_cards(browser):
    asha, ravi = Person(browser, "Asha", "nani", (1280, 800)), Person(browser, "Ravi", "student")
    ravi.page.mouse.click(5, 400)
    ravi.page.wait_for_timeout(600)
    before = ravi.page.evaluate("heard")
    become_friends(asha, ravi)
    ravi.page.wait_for_timeout(700)
    check("a card has a sound", ravi.page.evaluate("heard") == before + 1, [before, ravi.page.evaluate("heard")])
    ravi.page.click(".nobtns .main")
    asha.card("is your friend now")
    check("the answer comes back, and the list changes by itself", asha.page.wait_for_selector(f"[data-do=play][data-id='{ravi.id}']") is not None)
    ravi.no_card()

    # with a hand: swiped away, and nothing else happens
    asha.no_card()
    ravi.ask("/friends", {"end": asha.id})
    become_friends(asha, ravi)
    ravi.page.wait_for_timeout(500)
    box = ravi.page.locator(".nocard .nowords").bounding_box()
    ravi.page.mouse.move(box["x"] + 20, box["y"] + 10)
    ravi.page.mouse.down()
    ravi.page.mouse.move(box["x"] + 140, box["y"] + 12, steps=6)
    ravi.page.mouse.up()
    ravi.no_card()
    check("a card can be swiped away", "#me" not in ravi.page.url, ravi.page.url)
    ravi.page.wait_for_function("document.querySelector('.menews')?.textContent === '1'")
    ravi.page.click("#homeMe")
    ravi.page.wait_for_selector(".menotices .fresh")
    check("what you missed waits behind your picture, and can still be answered", "wants to be friends" in ravi.page.inner_text(".menotices") and ravi.page.locator(".menotices .main").inner_text() == "Yes")
    ravi.page.click(".menotices .main")
    ravi.page.wait_for_selector(f"[data-do=play][data-id='{asha.id}']")
    check("answered is gone", "wants to be friends" not in ravi.page.inner_text(".mebody"))

    # a finger, unlike a mouse, sends no click after a swipe: the next card must still hear a tap
    ravi.page.evaluate("""async () => {
      const { showNotice } = await import('/app/notices.js');
      window.joined = 0;
      const card = title => showNotice({ picture: '', title, text: 'invites you', urgent: true, buttons: [{ label: 'Join', main: true, run: () => { window.joined += 1; } }] });
      card('First');
      card('Second');
      const at = (type, x) => document.querySelector('.nowords').dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 30 }));
      at('pointerdown', 60);
      at('pointermove', 180);
      at('pointerup', 180);
    }""")
    ravi.card("Second")
    ravi.page.evaluate("dispatchEvent(new PointerEvent('pointercancel'))")
    ravi.page.wait_for_timeout(700)
    check("an old swipe doesn't take the next card away", ravi.has_card())
    ravi.page.evaluate("(() => { const join = document.querySelector('.nobtns .main'); join.click(); join.click(); })()")
    check("after a swipe the next card hears a tap, and two taps count once", ravi.page.evaluate("joined") == 1, ravi.page.evaluate("joined"))
    ravi.no_card()

    # it fits everywhere
    for width, height in SIZES:
        ravi.page.set_viewport_size({"width": width, "height": height})
        ravi.page.evaluate("import('/app/notices.js').then(({ showNotice }) => showNotice({ picture: document.querySelector('.meonline').innerHTML, title: 'Venkatanarasimha', text: 'invites you to Raja Mantri Chor Sipahi', urgent: true, buttons: [{ label: 'Not now', run() {} }, { label: 'Join', main: true, run() {} }] }))")
        ravi.card("Venkata")
        ravi.page.wait_for_timeout(750)
        out = ravi.page.evaluate("(() => { const card = document.querySelector('.nocard').getBoundingClientRect(); const inside = b => b.left >= card.left && b.right <= card.right + 1 && b.top >= card.top && b.bottom <= card.bottom + 1; return [...document.querySelectorAll('.nocard button, .nowords b, .nowords small')].filter(el => !inside(el.getBoundingClientRect()) || el.scrollWidth > el.clientWidth + 1).map(el => el.textContent).concat(card.left < 0 || card.right > innerWidth || card.height > innerHeight * .5 ? ['the card'] : []); })()")
        ravi.page.screenshot(path=f"/tmp/notice-{width}.png")
        check(f"a card fits {width}x{height}", not out, out)
        ravi.page.click(".noclose")
        ravi.no_card()


def while_playing(browser):
    asha, ravi = Person(browser, "Asha", "nani"), Person(browser, "Ravi", "student")
    asha.ask("/friends", {"ask": ravi.name})
    ravi.ask("/friends", {"agree": asha.id})
    ravi.open("#snakes")
    ravi.page.locator("#game-snakes #setupForm button[type=submit]").click()
    ravi.page.wait_for_timeout(3500)
    if ravi.has_card():
        ravi.page.click(".noclose")
        ravi.no_card()
    asha.open("#me/now")
    asha.page.wait_for_function("document.querySelector('.mebody').textContent.includes('Playing Snakes')", timeout=9000)
    check("friends see what you play", True)
    ravi.ask("/friends", {"end": asha.id})
    asha.ask("/friends", {"ask": ravi.name})
    ravi.page.wait_for_timeout(2500)
    check("a question waits until the game is over", not ravi.has_card())
    ravi.page.locator("#game-snakes #homeBtn").click()
    ravi.card("wants to be friends")
    check("then it comes", True)
    ravi.page.click(".nobtns .main")
    ravi.no_card()

    ravi.page.evaluate("location.hash = '#snakes'")
    ravi.page.wait_for_timeout(800)
    asha.page.wait_for_selector(f"[data-do=play][data-id='{ravi.id}']").click()
    ravi.card("invites you")
    check("an invitation doesn't wait", True)
    asha.page.wait_for_selector(".phfriends")
    check("the friend is marked as invited", "Invited" in asha.page.inner_text(".phfriends"))
    ravi.page.click(".nobtns .main")
    asha.page.wait_for_selector(".phwho li >> nth=1")
    check("Join goes straight into the room", ravi.name in asha.page.inner_text(".phwho"), asha.page.inner_text(".phwho"))


def settings(browser):
    asha, ravi = Person(browser, "Asha", "nani"), Person(browser, "Ravi", "student")
    guest = browser.new_page()
    guest.goto(helpers.BASE + "/#settings")
    guest.wait_for_function("document.getElementById('splash').hidden")
    check("guests have no notifications to set", guest.locator("#setNotices").is_hidden())
    fresh = browser.new_context().new_page()
    fresh.goto(helpers.BASE + "/healthz")
    fresh.evaluate(ASK, ["/join", {"name": f"Meera {random.randint(1000, 9999)}", "password": "mango lassi monsoon", "face": "nani"}])
    fresh.goto(helpers.BASE + "/#settings")
    check("Settings opened first still has them, once I am known", fresh.wait_for_function("!document.getElementById('setNotices').hidden", timeout=9000) is not None)
    fresh.context.close()
    ravi.open("#settings")
    ravi.page.wait_for_selector("[data-notice=note]")
    before = ravi.page.evaluate("heard")
    ravi.page.click("[data-notice=note][data-value=knock]")
    ravi.page.wait_for_timeout(900)
    check("a sound can be heard before it is chosen", ravi.page.evaluate("heard") == before + 1 and ravi.page.get_attribute("[data-notice=note][data-value=knock]", "aria-pressed") == "true")
    ravi.page.click("[data-notice=on][data-value=false]")
    check("switched off, the rest is gone too", ravi.page.locator("[data-notice=note]").count() == 0)
    asha.ask("/friends", {"ask": ravi.name})
    ravi.page.wait_for_timeout(1800)
    check("off is off", not ravi.has_card())
    ravi.open()
    ravi.page.wait_for_selector(".menews")
    check("but nothing is lost", ravi.page.inner_text(".menews") == "1")


if __name__ == "__main__":
    helpers.BASE = accounts_server()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        for part in sys.argv[1:] or ["the_cards", "while_playing", "settings"]:
            {"the_cards": the_cards, "while_playing": while_playing, "settings": settings}[part](browser)
        browser.close()
    if [error for error in errors if "net::" not in error]:
        problems += 1
    print(f"{problems} problems")
    sys.exit(1 if problems else 0)
