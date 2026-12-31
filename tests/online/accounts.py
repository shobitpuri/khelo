"""Accounts on real pages: signing up, scores, friends, the same games on every device, and games that go on another day.

accounts.py [part ...]
"""
import json
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import helpers
from helpers import accounts_server, watch

AUDIT = (Path(__file__).parent / "../ui/audit.js").read_text()
WORDS = "mango lassi monsoon"
SIZES = [(360, 640), (390, 844), (820, 1180), (1280, 585), (1600, 900)]
LOOKS = [("matchbox", "painted"), ("kulfi", "round"), ("slate", "clean"), ("matchbox", "easy")]
ASK = """async ([path, said]) => {
  const how = said ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) } : {};
  return (await fetch('/me' + path, how)).json();
}"""
SEEN = "document.getElementById('splash').hidden"
SHOTS = "/tmp/accounts"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail, flush=True)


def device(browser, label, size=(390, 844), look=None, touch=False):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, service_workers="block", has_touch=touch, is_mobile=touch).new_page()
    page.set_default_timeout(10000)
    watch(page, label)
    if look:
        page.add_init_script(f"localStorage.setItem('khelo-look', '{json.dumps(dict(zip(('theme', 'font'), look)))}')")
    page.goto(BASE + "/")
    page.wait_for_function(SEEN)
    return page


def ask(page, path, said=None):
    return page.evaluate(ASK, [path, said])


def sign_up(browser, name, **more):
    page = device(browser, name, **more)
    ask(page, "/join", {"name": name, "password": WORDS, "face": "tiger"})
    page.reload()
    page.wait_for_function(SEEN)
    return page


def open_part(page, part, sign):
    page.evaluate("part => { location.hash = part; }", part)
    page.wait_for_selector(sign)


def signing_up(browser):
    page = device(browser, "asha")
    page.click("#homeMe")
    page.click("text=Make an account")
    page.fill("[name=name]", "Asha")
    page.fill("[name=password]", "short")
    page.click("[type=submit]")
    page.wait_for_selector(".meproblem:not([hidden])")
    check("a short password is explained on the page", "8 characters" in page.inner_text(".meproblem"))
    page.click("[data-do=peek]")
    check("I can look at what I type", page.get_attribute("[name=password]", "type") == "text")
    page.fill("[name=password]", WORDS)
    page.keyboard.press("Enter")
    code = page.inner_text(".mecode")
    check("the recovery code shows", bool(re.fullmatch(r"[A-Z2-9]{4}(-[A-Z2-9]{4}){3}", code)), code)
    page.click("text=I have it")
    page.wait_for_selector(".meawards")
    check("then I am on my page", page.inner_text("#meTitle") == "Asha")
    page.go_back()
    check("the code never shows again", page.locator(".mecode").count() == 0)
    page.goto(BASE + "/")
    page.reload()
    page.wait_for_function(SEEN)
    check("Home knows me after opening Khelo again", "Asha" in page.get_attribute("#homeMe", "aria-label"))
    open_part(page, "me/account", "[data-do=out]")
    page.click("[data-value=friends][data-do=sees]")
    page.wait_for_selector("[data-value=friends][aria-pressed=true]")
    check("who sees me changes with a tap", ask(page, "")["me"]["sees"] == "friends")
    order = page.evaluate("[...document.querySelectorAll('.mefaces input')].map(input => input.value)")
    check("animals and characters come first, the labels of the games last", order[0] == "tiger" and order[41] == "ludo" and len(order) == 72, order[:3])
    page.check(".mefaces [value=astronaut]", force=True)
    check("a picture shows as soon as I tap it", "drawn" in page.get_attribute(".mewho .meface", "class") and page.evaluate("document.querySelector('.mewho .meface svg').innerHTML === document.querySelector('.mefaces [value=astronaut] + .melabel svg').innerHTML"))
    page.click("text=Delete my account")
    page.fill("[name=last]", "not my password")
    page.click("text=Delete for good")
    page.wait_for_selector("[data-form=delete] .meproblem:not([hidden])")
    check("deleting with a wrong password does nothing", ask(page, "")["me"]["name"] == "Asha")
    page.click("[data-do=out]")
    page.wait_for_selector("text=Make an account")
    check("logged out", ask(page, "")["me"] is None)
    page.click(".mebuttons >> text=Log in")
    page.click("text=Forgot the password?")
    page.fill("[data-form=reset] [name=name]", "asha")
    page.fill("[name=code]", code.lower())
    page.fill("[data-form=reset] [name=password]", "a new one every year")
    page.click("text=Set the new password")
    page.wait_for_selector(".mecode")
    check("the recovery code gets me back in, and I get a new one", page.inner_text(".mecode") != code)
    page.click("text=I have it")
    page.wait_for_selector(".meawards")
    page.keyboard.press("Escape")
    page.wait_for_selector("#menu:not([hidden])")
    check("Escape goes back to Home", page.locator("#me").is_hidden())
    helpers.errors[:] = [e for e in helpers.errors if "status of 40" not in e]


def scores(browser):
    page = sign_up(browser, "Asha")
    page.goto(BASE + "/?test#sudoku")
    page.wait_for_function("window.__khelo && document.getElementById('game-sudoku')")
    page.locator("#game-sudoku #setupForm button[type=submit]").click()
    page.wait_for_timeout(2500)
    page.evaluate("window.__khelo.ctx('sudoku').table.act({ a: 'stop' })")
    page.wait_for_selector(".notice.shown")
    check("an achievement comes down when a game ends", "First of many" in page.inner_text("#notice"), page.inner_text("#notice"))
    mine = ask(page, "/scores")
    check("a game on one screen counts once", mine["numbers"]["plays"] == 1 and mine["bests"][0]["game"] == "sudoku" and mine["history"][0]["seconds"] >= 1, mine["history"])
    page.context.set_offline(True)
    page.evaluate("location.hash = 'chess'")
    page.locator("#game-chess #setupForm button[type=submit], #game-chess #startBtn").first.click()
    page.wait_for_timeout(2500)
    page.evaluate("window.__khelo.ctx('chess').table.act({ a: 'resign' })")
    page.wait_for_timeout(1800)
    page.context.set_offline(False)
    page.evaluate("dispatchEvent(new Event('online'))")
    page.wait_for_timeout(700)
    after = ask(page, "/scores")
    check("a game without a connection counts later", after["numbers"]["plays"] == 2 and after["history"][0]["game"] == "chess" and after["history"][0]["result"] == -1, after["history"])
    page.reload()
    page.wait_for_function(SEEN)
    page.wait_for_timeout(2500)
    check("and opening a finished game again doesn't count", ask(page, "/scores")["numbers"]["plays"] == 2)
    guest = device(browser, "guest")
    check("a guest has nothing waiting to be sent", guest.evaluate("localStorage.getItem('khelo-plays')") is None)


STARTED = "id => { const saved = JSON.parse(localStorage.getItem(id)); return saved && saved.game ? saved.game.started : 0; }"


def every_device(browser):
    phone = sign_up(browser, "Asha")
    phone.evaluate("location.hash = 'ludo'")
    phone.locator("#game-ludo #setupForm button[type=submit]").click()
    phone.wait_for_timeout(1200)
    phone.evaluate("location.hash = ''")
    started = phone.evaluate(STARTED, "ludo-v1")
    phone.wait_for_timeout(4600)
    laptop = device(browser, "laptop", size=(1366, 768))
    open_part(laptop, "me/in", "[data-form=in]")
    laptop.fill("[name=name]", "Asha")
    laptop.fill("[name=password]", WORDS)
    laptop.click("[type=submit]")
    laptop.wait_for_selector(".meawards")
    laptop.wait_for_function("localStorage.getItem('ludo-v1')")
    laptop.click("#meBack")
    check("my game is on my other device", laptop.evaluate(STARTED, "ludo-v1") == started and laptop.inner_text("#play") == "Continue", laptop.inner_text("#play"))
    laptop.click("#fresh")
    laptop.locator("#game-ludo #setupForm button[type=submit]").click()
    laptop.wait_for_function(f"(({STARTED})('ludo-v1')) !== {started}")
    again = laptop.evaluate(STARTED, "ludo-v1")
    laptop.wait_for_timeout(4600)
    phone.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    phone.wait_for_timeout(900)
    check("going on there shows here when I look again", phone.evaluate(STARTED, "ludo-v1") == again)
    phone.click("#play")
    phone.wait_for_selector("#game-ludo:not([hidden])")
    phone.wait_for_timeout(600)
    check("and the game that opens is the new one", phone.evaluate("import('/app/view.js').then(({ gameHere }) => gameHere().table.game.started)") == again)
    phone.evaluate("location.hash = ''")
    phone.evaluate("import('/app/look.js').then(({ changeLook }) => changeLook({ theme: 'slate' }))")
    phone.wait_for_timeout(4600)
    laptop.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    laptop.wait_for_timeout(900)
    check("the look comes along", laptop.evaluate("document.documentElement.dataset.theme") == "slate")
    open_part(laptop, "me/account", "[data-do=out]")
    laptop.click("[data-do=out]")
    laptop.wait_for_selector("text=Make an account")
    laptop.click("#meBack")
    check("after logging out nothing of mine stays", laptop.evaluate("localStorage.getItem('ludo-v1')") is None and laptop.inner_text("#play") == "Play")
    ask(laptop, "/join", {"name": "Ravi", "password": WORDS})
    laptop.reload()
    laptop.wait_for_function(SEEN)
    laptop.wait_for_timeout(700)
    check("somebody else who logs in gets none of it", laptop.evaluate("localStorage.getItem('ludo-v1')") is None)
    check("and my game is safe", any(save["name"] == "ludo-v1" and save["value"] for save in ask(phone, "/saves?since=0")["saves"]))


def guests_keep_theirs(browser):
    page = device(browser, "guest")
    page.evaluate("location.hash = 'ludo'")
    page.locator("#game-ludo #setupForm button[type=submit]").click()
    page.wait_for_timeout(1200)
    page.evaluate("location.hash = ''")
    started = page.evaluate(STARTED, "ludo-v1")
    open_part(page, "me/join", "[data-form=join]")
    page.fill("[name=name]", "Newcomer")
    page.fill("[name=password]", WORDS)
    page.click("[type=submit]")
    page.click("text=I have it")
    page.wait_for_selector(".meawards")
    page.wait_for_timeout(800)
    check("signing up keeps the game I was playing", page.evaluate(STARTED, "ludo-v1") == started)
    check("and it goes to my account", any(save["name"] == "ludo-v1" for save in ask(page, "/saves?since=0")["saves"]))


def host(page, name):
    page.evaluate("location.hash = 'table'")
    page.wait_for_selector("#phName")
    page.fill("#phName", name)
    page.locator("#phTable button").click()
    page.wait_for_selector(".phgames")
    page.wait_for_function(SEEN)
    return page.inner_text(".phinvite b")


def join(page, code, name):
    page.goto(f"{BASE}/?room={code}")
    page.wait_for_function(SEEN)
    if page.locator("#phJoin").count():
        page.fill("#phName", name)
        page.click("text=Join and play")
    page.wait_for_selector("#phScroll, #device .gamehost", state="attached")


def start(page, title):
    page.click(f".phgame:has-text('{title}')")
    page.click(f"text=Start {title}")
    page.wait_for_selector("#device:not([hidden]) .gamehost")
    page.wait_for_function(SEEN)
    page.wait_for_timeout(700)


def another_day(browser):
    asha, ravi = sign_up(browser, "Asha"), sign_up(browser, "Ravi", size=(1366, 768))
    dada = device(browser, "dada")
    code = host(asha, "Asha")
    join(ravi, code, "Ravi")
    join(dada, code, "Dada")
    asha.wait_for_selector(".phwho li >> nth=2")
    start(asha, "Ludo")
    asha.locator("#device #newBtn").click()
    asha.click("text=Go on another day")
    asha.wait_for_selector(".phgames")
    check("the host hears that it is kept", "Kept" in asha.inner_text("#phoneToast"))
    check("a guest too", "another day" in dada.inner_text("#phoneToast"), dada.inner_text("#phoneToast"))
    asha.wait_for_selector("#phoneMain h2:has-text('From another day')")
    check("the host can go on right from the lobby", asha.locator(".phmini").count() == 1)
    ravi.goto(BASE + "/")
    ravi.wait_for_function(SEEN)
    ravi.wait_for_selector(".menews")
    ravi.click("#together")
    ravi.click("#homeKept")
    ravi.click("[data-do=goOn]")
    ravi.wait_for_selector(".phseats")
    ravi.wait_for_function(SEEN)
    check("on another day it asks nothing: my room is open and shows who is missing", ravi.locator(".phseats .off").count() == 2 and "Ludo" in ravi.inner_text(".phcard h1"), ravi.inner_text(".phseats"))
    new = ravi.inner_text(".phinvite b")
    grandpa = device(browser, "grandpa", size=(820, 1180))
    join(grandpa, new, "Grandpa")
    grandpa.click(".phmini")
    ravi.wait_for_function("document.querySelectorAll('.phseats .off').length === 1")
    check("a guest with another name says which seat was theirs", "Asha" in ravi.inner_text(".phseats .off"))
    ravi.click(".phbtn.go")
    for page in (ravi, grandpa):
        page.wait_for_selector("#device:not([hidden]) .gamehost")
    ravi.wait_for_timeout(800)
    tags = ravi.locator("#device .gamehost").evaluate("host => host.shadowRoot.textContent")
    check("the CPU has the empty seat", "CPU" in tags)
    join(asha, new, "Asha")
    asha.click("#deviceBack")
    asha.wait_for_function("document.getElementById('deviceNote').hidden")
    check("who comes late takes the seat back", True)


def big_screen(browser):
    """The same with a big screen: the host picks a kept game in its lobby."""
    asha = sign_up(browser, "Asha")
    ravi = sign_up(browser, "Ravi")
    code = host(asha, "Asha")
    join(ravi, code, "Ravi")
    asha.wait_for_selector(".phwho li >> nth=1")
    start(asha, "Connect 4")
    asha.locator("#device #newBtn").click()
    asha.click("text=Go on another day")
    asha.wait_for_selector(".phgames")
    tv = device(browser, "tv", size=(1600, 900))
    tv.evaluate("location.hash = 'big'")
    tv.wait_for_function("document.getElementById('tvCode').textContent.length === 4")
    room = tv.inner_text("#tvCode")
    for page, name in ((asha, "Asha"), (ravi, "Ravi")):
        join(page, room, name)
    asha.wait_for_selector("#phoneMain h2:has-text('From another day')")
    asha.click(".phmini")
    asha.wait_for_selector(".phseats .phwho, .phseats li")
    tv.wait_for_function("/another day/.test(document.getElementById('tvStatus').textContent)")
    check("the big screen says what goes on", "Connect 4" in tv.inner_text("#tvGameCard"))
    check("everybody has their seat", asha.locator(".phseats .off").count() == 0, asha.inner_text(".phseats"))
    asha.click(".phbtn.go")
    tv.wait_for_selector("#tvGame iframe, #tvGame .gamehost")
    ravi.wait_for_function("document.getElementById('phoneMain').classList.contains('inplay')")
    check("and the game goes on there, with remotes", True)


def back_room(browser):
    """The owner's page for people: finding them, a code that works, and every window at every size."""
    names = ["Venkatanarasimha", "Wilhelmina Wood.", "Asha", "Ravi"]
    phones = {name: sign_up(browser, name) for name in names}
    fill(phones["Asha"])
    lost = device(browser, "lost")
    ask(lost, "/help", {"name": "Venkatanarasimha"})
    owner = browser.new_context(viewport={"width": 1366, "height": 768}, permissions=["clipboard-read", "clipboard-write"]).new_page()
    owner.set_default_timeout(10000)
    watch(owner, "owner")
    owner.goto(BASE + "/back-room/people")
    owner.fill("[name=password]", "only for testing")
    owner.keyboard.press("Enter")
    owner.wait_for_selector("#list [data-open]")
    check("signing in leads to the page I wanted", owner.url.endswith("/back-room/people"))
    check("who can't get in comes first, with a number", owner.inner_text("#asking") == "1" and "Venkatanarasimha" in owner.inner_text("#askersList"))
    for width, height in ((360, 740), (390, 844), (820, 1180), (1366, 768), (2560, 1440)):
        size = f"{width}x{height}"
        owner.set_viewport_size({"width": width, "height": height})
        audit(owner, f"{size} the list")
        owner.screenshot(path=f"{SHOTS}/people-{size}.png")
        owner.click("#askersList [data-open]")
        owner.wait_for_selector("#person[open] dl")
        audit(owner, f"{size} a person")
        owner.screenshot(path=f"{SHOTS}/person-{size}.png")
        owner.click("#person [data-do=delete]")
        audit(owner, f"{size} deleting asks first")
        owner.click("#ask [data-do=no]")
        owner.click("#person [data-do=close]")
    owner.set_viewport_size({"width": 1366, "height": 768})
    owner.click("#askersList [data-open]")
    owner.click("[data-do=code]")
    code = owner.inner_text("#ask output")
    audit(owner, "the code")
    owner.screenshot(path=f"{SHOTS}/code.png")
    owner.click("[data-do=copy]")
    message = owner.evaluate("navigator.clipboard.readText()")
    check("the message to pass on has all they need", code in message and "Venkatanarasimha" in message and "/#me/forgot" in message, message)
    owner.click("#ask [data-do=no]")
    lost.goto(BASE + "/#me/forgot")
    lost.reload()
    lost.wait_for_selector("[data-form=reset]")
    lost.fill("[data-form=reset] [name=name]", "Venkatanarasimha")
    lost.fill("[name=code]", code)
    lost.fill("[data-form=reset] [name=password]", "seven green parrots")
    lost.click("text=Set the new password")
    lost.wait_for_selector(".mecode")
    check("and the code works", ask(lost, "")["me"]["name"] == "Venkatanarasimha")
    owner.reload()
    owner.wait_for_selector("#list [data-open]")
    check("then nobody waits any more", owner.locator("#askers").is_hidden() and owner.locator("#asking").is_hidden())
    owner.fill("#find", "rav")
    owner.wait_for_selector("#list li:only-child [data-open]")
    owner.click("#list [data-open]")
    owner.click("#person [data-do=block]")
    owner.click("#ask .danger")
    owner.wait_for_selector("#person .tag.bad")
    check("blocking shows at once", ask(phones["Ravi"], "")["me"] is None and owner.locator("#ask").is_hidden())
    owner.click("#person [data-do=unblock]")
    owner.wait_for_selector("#person [data-do=block]")
    owner.click("#person [data-do=delete]")
    owner.fill("#ask input", "somebody")
    owner.click("#ask .danger")
    owner.wait_for_selector("#ask .problem:not([hidden])")
    check("a wrong name deletes nobody", owner.locator("#person[open]").count() == 1)
    owner.fill("#ask input", "Ravi")
    owner.click("#ask .danger")
    owner.wait_for_selector("dialog[open]", state="detached")
    owner.wait_for_selector("#list .none")
    check("the right one does", "deleted an account" in owner.inner_text("#log"))
    owner.fill("#find", "")
    owner.click("#add")
    owner.fill("#ask input", "Nani")
    owner.keyboard.press("Enter")
    owner.wait_for_selector("#ask output")
    check("a new account comes with a code", "Nani" in owner.inner_text("#askTitle"))
    owner.click("#ask [data-do=no]")
    owner.wait_for_selector("#list b:has-text('Nani')")
    owner.click("nav a:has-text('Numbers')")
    owner.wait_for_selector("#numbers .card")
    audit(owner, "the numbers, with the way to people")


def fill(page):
    """Enough play for full pages."""
    plays = [{"key": f"p{i}", "game": game, "seconds": 500 + 90 * i, "players": 1 if points else 4, "place": 1, "result": 1, **({"variant": kind, "points": points} if points else {})}
             for i, (game, kind, points) in enumerate([("sudoku", "Easy", 190), ("sudoku", "Hard", 220), ("queens", "8", 150), ("mahjong", "Surprise", 288), ("npat", "", 0), ("rmcs", "", 0), ("ludo", "", 0)])]
    ask(page, "/plays", {"plays": plays})


def audit(page, label):
    page.wait_for_timeout(350)
    # Each password has its own fold, and its own spoken name.
    issues = [i for i in page.evaluate(AUDIT) if not (i["kind"] == "same-label-twice" and "Show" in i["el"])]
    check(f"{label} is laid out well", not issues, [f"{i['kind']} {i['el']} {i['other'] or ''} {i['detail']}" for i in issues][:6])


def layout(browser, part, parts):
    """Every account page at every size, in every look."""
    long = sign_up(browser, "Venkatanarasimha")
    fill(long)
    other = sign_up(browser, "Wilhelmina Wood.")
    ask(other, "/friends", {"ask": "Venkatanarasimha"})
    third = sign_up(browser, "Ravi")
    ask(long, "/friends", {"ask": "Ravi"})
    ask(third, "/friends", {"agree": ask(third, "/friends")["asking"][0]["id"]})
    code = host(long, "Venkatanarasimha")
    join(third, code, "Ravi")
    long.wait_for_selector(".phwho li >> nth=1")
    start(long, "Zindagi")
    long.locator("#device #newBtn").click()
    long.click("text=Go on another day")
    long.wait_for_selector(".phgames")
    cookies = long.context.cookies()
    combos = [(size, look) for size in SIZES for look in LOOKS][part::parts]
    for size, look in combos:
        label = f"{size[0]}x{size[1]} {look[0]} {look[1]}"
        page = device(browser, label, size=size, look=look, touch=size[0] < 900)
        audit(page, f"{label} Home for a guest")
        tops = page.evaluate("[...document.querySelectorAll('.home-top :is(.soundbtn, .home-join)')].map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)].join(); })")
        check(f"{label} the four buttons on Home are equally tall", len(tops) == 4 and len(set(tops)) == 1, tops)
        corner = page.evaluate("(() => { const boxes = [...document.querySelectorAll('.home-top > *, .home-kinds > *')].filter(el => el.getClientRects().length).map(el => [el.id, el.getBoundingClientRect()]); const [, mine] = boxes.find(([id]) => id === 'homeMe'); return boxes.filter(([id, box]) => id !== 'homeMe' && (box.right > mine.left || box.top < mine.top - 40)).map(([id]) => id || 'something'); })()") if size[0] > size[1] else page.evaluate("[...document.querySelectorAll('.home-top > *')].at(-1).id === 'homeMe' ? [] : ['not last']")
        check(f"{label} my picture is in the top right corner", corner == [], corner)
        for where, sign in (("me", ".megets"), ("me/join", "[data-form=join]"), ("me/in", "[data-form=in]"), ("me/forgot", "[data-form=help]")):
            open_part(page, where, sign)
            audit(page, f"{label} {where}")
        page.context.add_cookies(cookies)
        page.evaluate("location.hash = ''")
        page.reload()
        page.wait_for_function(SEEN)
        page.wait_for_selector(".menews")
        page.wait_for_function("!document.querySelector('.notice.shown')")
        audit(page, f"{label} Home")
        page.click("#together")
        page.wait_for_timeout(450)
        audit(page, f"{label} Home, together")
        for where, sign in (("me", ".meawards"), ("me/games", ".megames"), ("me/now", ".menotices li"), ("me/boards", ".mepanel select"), ("me/friends", "[data-do=agree]"), ("me/account", "[data-do=out]")):
            open_part(page, where, sign)
            page.evaluate("document.querySelectorAll('#me details').forEach(one => { one.open = true; })")
            audit(page, f"{label} {where}")
        open_part(page, "settings", "[data-notice=note]")
        audit(page, f"{label} settings")
        page.close()


PARTS = {"signing_up": signing_up, "scores": scores, "every_device": every_device, "guests_keep_theirs": guests_keep_theirs, "another_day": another_day, "big_screen": big_screen, "back_room": back_room}

if __name__ == "__main__":
    BASE = accounts_server()
    os.makedirs(SHOTS, exist_ok=True)
    wanted = sys.argv[1:] or list(PARTS)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        for name in wanted:
            if name.startswith("layout"):
                layout(browser, *(int(v) for v in name.split(":")[1].split("/")))
            else:
                PARTS[name](browser)
        browser.close()
    print(problems, "problems")
    sys.exit(1 if problems else 0)
