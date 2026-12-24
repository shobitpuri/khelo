"""The big screen and every joining device wear the matchbox look, at any size."""
import sys
from helpers import *

TV_SIZES = [(1280, 720), (1600, 900), (1920, 1080), (2560, 1440), (3840, 2160)]
FONTS = """() => [...new Set([...document.querySelectorAll('#online *')]
  .filter(el => el.checkVisibility() && el.textContent.trim())
  .map(el => getComputedStyle(el).fontFamily.split(',')[0].replaceAll('"', '')))].sort()"""
OUTSIDE = """() => [...document.querySelectorAll('#tvLobby :is(h1,p,li,b,button,svg)')]
  .filter(el => el.checkVisibility())
  .filter(el => { const r = el.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; })
  .map(el => el.tagName + ' ' + el.textContent.slice(0, 30))"""
problems = []


def check(ok, text):
    print("ok  " if ok else "FAIL", text)
    if not ok:
        problems.append(text)


def check_lobby(tv, when):
    for width, height in TV_SIZES:
        tv.set_viewport_size({"width": width, "height": height})
        tv.wait_for_timeout(150)
        outside = tv.evaluate(OUTSIDE)
        check(not outside, f"{when}: the lobby fits {width}x{height} {outside[:3]}")
    fonts = tv.evaluate(FONTS)
    check(set(fonts) <= {"Mukta", "Shrikhand"}, f"{when}: only the two label fonts {fonts}")


def games_offered(phone):
    return phone.locator(".phgame > span").all_inner_texts()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    check(tv.locator(".tvall li").count() == 22, "the empty lobby shows all 22 games")
    host = open_phone(browser, code, "Asha")
    wait_text(host, "You're the host")
    others = [open_phone(browser, code, name) for name in ("Ravi", "Meenakshi", "Bittu", "Chachu", "Pinky")]
    check_lobby(tv, "no game")

    check(len(games_offered(host)) == 22, "the host sees every game")
    host.locator(".phfilter button", has_text="5+").click()
    shown = games_offered(host)
    check("Colour Clash" in shown and "Chess" not in shown, f"5+ leaves out two-player games {shown}")
    host.locator(".phfilter button", has_text="3").click()
    shown = games_offered(host)
    check("Party Chess" in shown and "Seep" not in shown, "3 leaves out games for 2 or 4")
    host.locator(".phfilter button", has_text="All").click()

    tap(host, "Name Place Animal Thing")
    tv.wait_for_selector(".tvgamecard .m-label")
    check_lobby(tv, "longest name")
    look = "document.getElementById('online').className"
    check(tv.evaluate(look) == host.evaluate(look) == others[0].evaluate(look), "every screen wears the game's colour")
    browser.close()

sys.exit(1 if problems else 0)
