"""The games for one, played together in a room: the same challenge for everyone, at the same time."""
import sys
from helpers import *



def inside(page, body):
    return page.evaluate(f"(() => {{ const r = document.querySelector('.gamehost.device').shadowRoot; {body} }})()")


def tap_in(page, text):
    page.locator(".gamehost.device .act:visible", has_text=text).first.click()


def stop(page):
    tap_in(page, "Stop")
    page.locator(".gamehost.device #askBtns button").first.click()


def check(name, ok, detail=""):
    global failed
    failed += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


failed = 0
SEEN = "return [...r.querySelectorAll('.mb:not(.gone)')].map(el => el.getAttribute('aria-label')).sort().join();"
POINTS = "return [...r.querySelectorAll('.seat')].map(el => el.innerText.replace(/\\s+/g, ' ')).join(' | ');"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    ravi = open_phone(browser, code, "Ravi")
    tap(asha, "Marble Solitaire")
    wait_text(asha, "House rules")
    check("the lobby offers no CPU players", "CPU players" not in asha.inner_text("#phoneMain"), asha.inner_text("#phoneMain")[:300])
    asha.locator("#phoneMain .phseg button", has_text="Easy").click()
    tap(asha, "Start Marble Solitaire")
    for page in (asha, ravi):
        page.wait_for_selector(".gamehost.device .mbboard", timeout=15000)
        page.wait_for_timeout(300)
    check("both get the same board, next to a big screen too", inside(asha, SEEN) == inside(ravi, SEEN) and inside(asha, SEEN).count("Marble") == 6, inside(asha, SEEN))
    before = inside(ravi, SEEN)
    asha.locator(".gamehost.device .mb.can").first.click()
    asha.wait_for_timeout(200)
    if inside(asha, "return r.querySelectorAll('i.to').length;"):
        asha.locator(".gamehost.device i.to").first.click(force=True)
    asha.wait_for_timeout(700)
    check("a move only changes your own board", inside(asha, SEEN).count("Marble") == 5 and inside(ravi, SEEN) == before)
    check("but everyone sees the points", "Asha" in inside(ravi, POINTS) and "10 points" in inside(ravi, POINTS), inside(ravi, POINTS))
    frame = next(f for f in tv.frames if "frame" in f.url)
    rows = frame.evaluate("document.querySelector('.gamehost').shadowRoot.querySelector('.sorows')?.innerText.replace(/\\s+/g, ' ')")
    check("the big screen shows how far everybody is", rows and "Asha" in rows and "5 marbles left" in rows and "Ravi" in rows, rows)
    stop(asha)
    asha.wait_for_selector(".gamehost.device .sorows")
    check("who stops waits and watches the others", "Ravi" in inside(asha, "return r.querySelector('.sorows').innerText;"))
    ravi.context.set_offline(True)
    ravi.wait_for_timeout(7000)
    ravi.context.set_offline(False)
    ravi.wait_for_function("document.getElementById('deviceNote').hidden", timeout=15000)
    check("a phone that was locked for a moment plays on", bool(inside(ravi, "return !!r.querySelector('.mbboard') && r.getElementById('over').hidden;")))
    left = time.time()
    ravi.close()
    asha.wait_for_function("document.querySelector('.gamehost.device').shadowRoot.getElementById('over').hidden === false", timeout=60000)
    check("it waits 20 seconds for someone who is gone, no longer", 18 < time.time() - left < 32, time.time() - left)
    check("the game doesn't wait for someone who left", "Asha wins" in inside(asha, "return r.getElementById('overTitle').textContent;"), inside(asha, "return r.getElementById('overTitle').textContent;"))
    tv.close()
    asha.close()

    host = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    watch(host, "host")
    host.goto(BASE + "/#table")
    host.fill("#phName", "Mira")
    host.click("#phTable button[type=submit]")
    tap(host, "Sudoku")
    tap(host, "Start Sudoku")
    host.wait_for_selector(".gamehost.device .sugrid", timeout=15000)
    empty = inside(host, "return [...r.querySelectorAll('[data-cell]')].findIndex(el => !el.textContent);")
    host.locator(f".gamehost.device [data-cell='{empty}']").click()
    for n in range(1, 10):
        if inside(host, f"const el = r.querySelector('[data-cell=\"{empty}\"]'); return !!el.textContent && !el.classList.contains('wrong');"):
            break
        host.locator(f".gamehost.device .sukeys [data-n='{n}']").click()
        host.wait_for_timeout(250)
    check("alone in a room: the server says which number is right", inside(host, "return r.querySelector('.sotext b').textContent;").endswith("points") and inside(host, f"return !r.querySelector('[data-cell=\"{empty}\"]').classList.contains('wrong');"))
    check("alone in a room there is a clock, not a match", inside(host, "return !!r.querySelector('.soclock') && !r.querySelector('khelo-match');"))
    browser.close()
sys.exit(1 if failed else 0)
