import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

failures = []


def check(name, ok, detail=""):
    if not ok:
        failures.append(name)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))


def screen(page):
    return page.evaluate("""() => ({
      menu: !document.getElementById('menu').hidden,
      tv: !document.getElementById('tv').hidden,
      splash: !document.getElementById('splash').hidden,
      hash: location.hash
    })""")


def open_menu(page):
    page.goto(BASE + "/")
    page.wait_for_function("document.getElementById('splash').hidden")


def open_big_picture(page):
    page.click("#together")
    page.click('text="Big picture mode"')


def settle(page):
    page.wait_for_timeout(1200)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_context(viewport={"width": 1280, "height": 800}).new_page()

    open_menu(page)
    open_big_picture(page)
    page.wait_for_function("document.getElementById('tvCode').textContent.length === 4")
    page.go_back()
    settle(page)
    shown = screen(page)
    check("back from big picture shows the menu", shown["menu"] and not shown["tv"] and not shown["splash"], shown)

    page.go_forward()
    page.wait_for_function("document.getElementById('tvCode').textContent.length === 4")
    check("forward again reopens big picture", screen(page)["tv"])
    page.go_back()
    settle(page)
    shown = screen(page)
    check("back again shows the menu", shown["menu"] and not shown["tv"], shown)

    open_big_picture(page)
    page.go_back()
    settle(page)
    shown = screen(page)
    check("back while big picture is still loading shows the menu", shown["menu"] and not shown["tv"] and not shown["splash"], shown)

    page.click("text=Join a game")
    page.wait_for_selector("#phName")
    page.go_back()
    settle(page)
    shown = screen(page)
    check("back from the join page shows the menu", shown["menu"] and not shown["splash"], shown)

    page.click("#card-ludo")
    page.click("#play")
    page.wait_for_selector("#game-ludo")
    page.go_back()
    settle(page)
    open_big_picture(page)
    page.wait_for_function("document.getElementById('tvCode').textContent.length === 4")
    page.go_back()
    settle(page)
    shown = screen(page)
    check("menu, Ludo, menu, big picture, back: the menu", shown["menu"] and not shown["tv"], shown)

    page.click("#card-ludo")
    page.click("#play")
    page.wait_for_selector("#game-ludo")
    page.evaluate("location.hash = 'big'")
    page.wait_for_function("document.getElementById('tvCode').textContent.length === 4")
    page.go_back()
    settle(page)
    ludo = page.evaluate("!document.getElementById('game-ludo').hidden && document.getElementById('menu').hidden")
    check("Ludo, big picture, back: Ludo again", ludo and not screen(page)["tv"], screen(page))

    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
    browser.close()

sys.exit(1 if failures else 0)
