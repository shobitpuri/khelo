"""Phone-only play: one phone hosts the table, others join, every phone shows what it needs."""
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

failures = []


def check(name, ok, detail=""):
    if not ok:
        failures.append(name)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))


def fits(page):
    bottom, room, scrolled = page.evaluate("""(() => {
      const o = document.getElementById('online');
      o.scrollTop = 500;
      const reserve = parseFloat(getComputedStyle(document.getElementById('phoneMain')).paddingBottom);
      return [document.getElementById('phFit').getBoundingClientRect().bottom, innerHeight - reserve, o.scrollTop];
    })()""")
    return bottom <= room + 1 and scrolled == 0


def new_phone(browser):
    page = browser.new_context(viewport={"width": 390, "height": 664}, is_mobile=True, has_touch=True).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    return page


def start(host, title):
    tap(host, title)
    time.sleep(0.8)
    tap(host, "Start " + title)
    time.sleep(3)


def back_to_lobby(host):
    host.click("text=👑 Host")
    host.locator("#phoneSheet button", has_text="Back to the lobby").click()
    host.locator("#phoneSheet button", has_text="End game").click()
    wait_text(host, "You're the host")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    host = new_phone(browser)
    host.goto(BASE + "/#table")
    host.wait_for_selector("#phTable")
    tip = "#phoneMain .info .tip"
    host.tap("#phoneMain .info")
    shown = host.is_visible(tip)
    host.tap("#phName")
    check("the ⓘ explains on tap and closes on the next tap", shown and not host.is_visible(tip))
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    code = host.text_content(".phinvite b")
    check("the host phone opens a room and shows its code", len(code) == 4, code)
    check("the game runs hidden on the host phone", host.locator("iframe.tablehost").count() == 1)

    guest = new_phone(browser)
    guest.goto(BASE + f"/?room={code}")
    guest.wait_for_selector("#phName")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    wait_text(guest, "You're in")
    check("a second phone joins with the code and sees the invite too", guest.locator(".phinvite").count() == 1)

    start(host, "Colour Clash")
    check("card games show everyone's seats on each phone", guest.locator(".phseats span").count() == 2)
    check("the card table is on the phone", guest.locator(".phtable .crd").count() == 1)
    check("card game phones fit and stay put", fits(host) and fits(guest))
    back_to_lobby(host)

    start(host, "Ludo")
    check("Ludo shows the board on each phone", guest.evaluate("!document.getElementById('phMirror').hidden && !!document.querySelector('#phMirror .gamehost')"))
    check("and the dice and tokens to play with", guest.locator(".wdice").count() == 1 and guest.locator(".wtoken").count() == 4)
    check("Ludo phones fit and stay put", fits(host) and fits(guest))
    roller = next(page for page in (host, guest) if page.locator(".wdice.live").count())
    roller.locator(".wdice.live").click()
    roller.wait_for_selector(".wdie.tumble", timeout=5000)
    check("rolling from a phone works with no TV", True)

    host.locator("#phoneMain .phicon", has_text="Leave").click()
    host.locator("#phoneSheet button", has_text="Close the room").click()
    wait_text(guest, "closed", timeout=10000)
    check("closing the table tells the other phones", True)
    time.sleep(1)
    check("and stops the hidden game on the host phone", host.locator("iframe.tablehost").count() == 0)

    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
    browser.close()

sys.exit(1 if failures else 0)
