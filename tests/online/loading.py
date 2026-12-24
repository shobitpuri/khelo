import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

failures = []


def check(name, ok):
    if not ok:
        failures.append(name)
    print(("PASS " if ok else "FAIL ") + name)


WATCH = """(rule) => {
  window.__gaps = [];
  const covered = () => {
    const splash = document.getElementById('splash');
    return splash && !splash.hidden && !splash.classList.contains('done');
  };
  const check = new Function('return (' + rule + ')()');
  window.__watch = setInterval(() => {
    if (!covered() && !check()) window.__gaps.push(Math.round(performance.now()));
  }, 30);
}"""

TV_READY = """() => {
  const tv = document.getElementById('tv');
  if (tv.hidden) return true;
  return document.getElementById('tvCode').textContent.length === 4 && !!document.querySelector('#tvQr svg');
}"""

PHONE_READY = """() => {
  const main = document.getElementById('phoneMain');
  return !main || !/Connecting|Joining/.test(main.textContent);
}"""

GAME_READY = """() => {
  const host = document.getElementById('game-business');
  return document.getElementById('menu').hidden === false || !!(host && host.shadowRoot);
}"""


def slow(page):
    cdp = page.context.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 1_500_000, "uploadThroughput": 500_000})


def gaps(page):
    found = page.evaluate("window.__gaps.length")
    page.evaluate("clearInterval(window.__watch)")
    return found


def splash_gone(page):
    page.wait_for_function("!document.getElementById('splash') || document.getElementById('splash').hidden", timeout=20000)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))

    tv = browser.new_context(viewport={"width": 1280, "height": 720}).new_page()
    slow(tv)
    tv.goto(BASE + "/")
    splash_gone(tv)
    tv.evaluate(WATCH, TV_READY)
    tv.click("#together")
    tv.click('text="Big picture mode"')
    tv.wait_for_function("document.getElementById('tvCode').textContent.length === 4", timeout=20000)
    splash_gone(tv)
    check("big picture: the loading screen stays up until the QR code is drawn", gaps(tv) == 0)
    code = tv.text_content("#tvCode")

    phone = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
    slow(phone)
    phone.goto(BASE + f"/?room={code}")
    splash_gone(phone)
    phone.fill("#phName", "Asha")
    phone.evaluate(WATCH, PHONE_READY)
    phone.click("text=Join and play")
    wait_text(phone, "You're the host")
    splash_gone(phone)
    check("phone: the loading screen stays up until the lobby arrives", gaps(phone) == 0)

    menu = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
    slow(menu)
    menu.goto(BASE + "/")
    splash_gone(menu)
    menu.evaluate(WATCH, GAME_READY)
    menu.click("#card-business")
    menu.click("#play")
    menu.wait_for_function("!!(document.getElementById('game-business') || {}).shadowRoot", timeout=20000)
    splash_gone(menu)
    check("menu: the loading screen covers a game's first download", gaps(menu) == 0)

    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
    browser.close()

sys.exit(1 if failures else 0)
