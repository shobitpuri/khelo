"""Tippy Tippy Top in a room: with a big screen and phones as remotes, and without one."""
import sys
from helpers import *

failed = 0


def check(name, ok, detail=""):
    global failed
    failed += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def paper(page, body):
    return page.evaluate(f"(() => {{ const r = document.querySelector('.gamehost').shadowRoot; {body} }})()")


SAID = "return r.querySelector('.tpsay').textContent;"
POSE = "return [...r.querySelectorAll('.tpface.number')].map(el => el.getAttribute('transform')).join();"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    ravi = open_phone(browser, code, "Ravi")
    tap(asha, "Tippy Tippy Top")
    wait_text(asha, "House rules")
    asha.locator("#phoneMain .phseg button", has_text="Dares").click()
    asha.locator("#phoneMain .phseg button", has_text="1").first.click()
    tap(asha, "Start Tippy")
    asha.wait_for_selector("#phoneMain .wcell:not([disabled])", timeout=15000)
    check("the phone shows four colours, the other one waits", asha.locator("#phoneMain .wcell").count() == 4 and ravi.locator("#phoneMain .wcell").count() == 0)
    frame = next(f for f in tv.frames if "frame" in f.url)
    frame.wait_for_selector(".gamehost .tpface", state="attached", timeout=15000)
    name = asha.locator("#phoneMain .wcell").first.inner_text()
    asha.locator("#phoneMain .wcell").first.click()
    frame.wait_for_function("name => document.querySelector('.gamehost').shadowRoot.querySelector('.tpsay').textContent === name", arg=name.upper(), timeout=8000)
    check("the big screen spells the colour", paper(frame, SAID) == name.upper())
    for _ in range(2):
        asha.wait_for_function("[...document.querySelectorAll('#phoneMain .wcell:not([disabled])')].some(el => /^[1-8]$/.test(el.textContent))", timeout=12000)
        asha.wait_for_timeout(250)
        asha.locator("#phoneMain .wcell").first.click()
        asha.wait_for_timeout(600)
    wait_text(asha, "Did it", timeout=12000)
    frame.wait_for_selector(".tpchit:not([hidden])", timeout=8000)
    text = paper(frame, "return r.querySelector('.tpchit p').textContent;")
    check("everyone reads the dare on the big screen", len(text) > 8, text)
    asha.wait_for_timeout(900)
    tv.screenshot(path="/tmp/khelo-tippy-tv.png")
    asha.screenshot(path="/tmp/khelo-tippy-phone.png")
    tap(asha, "Did it")
    ravi.wait_for_selector("#phoneMain .wcell:not([disabled])", timeout=12000)
    check("then it is the next player", asha.locator("#phoneMain .wcell").count() == 0)
    for page in (tv, asha, ravi):
        page.close()

    host = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    watch(host, "host")
    host.goto(BASE + "/#table")
    host.fill("#phName", "Mira")
    host.click("#phTable button[type=submit]")
    host.wait_for_selector("#phoneMain")
    wait_text(host, "Tippy Tippy Top")
    code = host.evaluate("document.body.innerText.match(/\\b[B-DF-HJ-NP-TV-Z]{4}\\b/)[0]")
    guest = open_phone(browser, code, "Kabir")
    tap(host, "Tippy Tippy Top")
    tap(host, "Start Tippy")
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device .tpface.colour", timeout=15000, state="attached")
    host.wait_for_function("document.querySelector('.gamehost').shadowRoot.querySelector('.tpface.can')")
    check("without a big screen everyone has the paper, and only one can pick", paper(guest, "return r.querySelectorAll('.tpface.can').length;") == 0 and paper(host, "return r.querySelectorAll('.tpface.can').length;") == 8)
    host.wait_for_timeout(2500)
    paper(host, "r.querySelector('.tpface.can').dispatchEvent(new MouseEvent('click', { bubbles: true }));")
    host.wait_for_function("document.querySelector('.gamehost').shadowRoot.querySelector('.tpface.number.can')", timeout=9000)
    for _ in range(20):
        guest.wait_for_timeout(400)
        if paper(host, POSE) == paper(guest, POSE):
            break
    check("both papers end up the same", paper(host, SAID) == paper(guest, SAID) and paper(host, POSE) == paper(guest, POSE), [paper(host, SAID), paper(guest, SAID), paper(host, POSE)[:260], paper(guest, POSE)[:260]])
    browser.close()
sys.exit(1 if failed else 0)
