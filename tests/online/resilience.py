"""Phones and big screens come and go in the middle of a game."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

problems = 0
CHIPS = "() => [...document.querySelector('.tvframe').contentDocument.querySelector('.gamehost').shadowRoot.querySelectorAll('.slot .chip')].length"


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def drop(page, column):
    page.wait_for_selector(".wcolumns.live", timeout=9000)
    page.locator(f".wcol[data-c='{column}']").click()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    ravi = open_phone(browser, code, "Ravi")
    meera = open_phone(browser, code, "Meera")
    tap(asha, "Connect 4")
    tap(asha, "Start Connect 4")
    wait_text(meera, "You're watching")
    check("a third player watches a two-player game", True)

    drop(asha, 3)
    drop(ravi, 2)
    tv.wait_for_function(f"n => ({CHIPS})() === n", arg=2, timeout=9000)
    tv.reload()
    tv.wait_for_function(f"n => {{ try {{ return ({CHIPS})() === n; }} catch (e) {{ return false; }} }}", arg=2, timeout=20000)
    check("a big screen that reloads finds its room and its game", tv.text_content("#tvCode") == code)
    drop(asha, 3)
    tv.wait_for_function(f"n => ({CHIPS})() === n", arg=3, timeout=9000)
    check("and play goes on", True)

    ravi.context.set_offline(True)
    ravi.close()
    tv.wait_for_selector("#tvOffline:not([hidden])", timeout=9000)
    check("the big screen says who is offline", "Ravi" in tv.inner_text("#tvOffline"))
    asha.locator("#phoneMain .phicon", has_text="Host").click()
    asha.locator("#phoneSheet button", has_text="Let the CPU play").click()
    tv.wait_for_function(f"n => ({CHIPS})() === n", arg=4, timeout=15000)
    check("the host lets a CPU play for them, and it does", True)

    ravi = open_phone(browser, code, "Ravi")
    wait_text(ravi, "You're watching")
    check("a new device with the same name is a new person", True)
    asha.reload()
    asha.wait_for_selector(".wcolumns.live", timeout=15000)
    check("a phone that reloads is back in its seat", "Host" in asha.inner_text("#phTop"))
    print("\n".join(e for e in errors if "ERR_INTERNET_DISCONNECTED" not in e) or "no errors")
sys.exit(1 if problems else 0)
