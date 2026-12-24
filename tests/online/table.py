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


def new_phone(browser):
    page = browser.new_context(viewport={"width": 390, "height": 664}, is_mobile=True, has_touch=True).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    return page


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

    host.locator("#phoneMain .phicon", has_text="Leave").click()
    host.locator("#phoneSheet button", has_text="Close the room").click()
    wait_text(guest, "closed", timeout=10000)
    check("closing the table tells the other phones", True)
    time.sleep(1)
    check("and stops the hidden game on the host phone", host.locator("iframe.tablehost").count() == 0)

    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
    browser.close()

sys.exit(1 if failures else 0)
