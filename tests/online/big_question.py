"""TVs are asked about big picture mode, and a TV remote is enough to answer."""
import sys
from helpers import *

LG = "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.5359.211 Safari/537.36"
PICTURES = sys.argv[1] if len(sys.argv) > 1 else ""
FOCUSED = "document.activeElement.id"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def opened(browser, path="/", size=(1920, 1080), agent=LG):
    context = browser.new_context(viewport={"width": size[0], "height": size[1]}, user_agent=agent, service_workers="block")
    page = context.new_page()
    watch(page, "tv")
    page.goto(BASE + path)
    page.wait_for_function("document.getElementById('splash').hidden", timeout=20000)
    return page


def asked(page):
    return page.locator("#askBig").is_visible()


def picture(page, name):
    if PICTURES:
        page.wait_for_timeout(400)
        page.screenshot(path=f"{PICTURES}/{name}.png")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for size in ((1920, 1080), (960, 540), (1280, 720), (3840, 2160)):
        tv = opened(browser, size=size)
        name = f"TV {size[0]}x{size[1]}"
        check(f"{name}: asks, with Yes ready to press", asked(tv) and tv.evaluate(FOCUSED) == "askYes")
        parts = [tv.locator(part).bounding_box() for part in ("#askBig svg", "#askTitle", "#askText", "#askYes", "#askNo")]
        check(f"{name}: everything fits", all(b["y"] >= 0 and b["x"] >= 0 and b["y"] + b["height"] <= size[1] and b["x"] + b["width"] <= size[0] for b in parts), parts)
        check(f"{name}: the buttons are big", parts[3]["height"] >= size[1] * 0.06, parts[3])
        picture(tv, f"ask-{size[0]}")
        tv.context.close()

    tv = opened(browser)
    tv.keyboard.press("ArrowRight")
    check("right moves to No", tv.evaluate(FOCUSED) == "askNo")
    tv.keyboard.press("ArrowRight")
    tv.keyboard.press("ArrowDown")
    check("and stays there at the edge", tv.evaluate(FOCUSED) == "askNo")
    tv.keyboard.press("ArrowLeft")
    check("left moves back to Yes", tv.evaluate(FOCUSED) == "askYes")
    tv.keyboard.press("Enter")
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)", timeout=20000)
    check("OK starts big picture mode", tv.locator("#tvLobby").is_visible() and not asked(tv))
    picture(tv, "lobby")
    tv.wait_for_function("document.getElementById('splash').hidden")
    for _ in range(4):
        tv.keyboard.press("ArrowDown")
    check("the remote reaches the way out", tv.evaluate(FOCUSED) == "tvClose", tv.evaluate(FOCUSED))
    tv.keyboard.press("Enter")
    tv.wait_for_selector("#tvConfirm:not([hidden])")
    tv.keyboard.press("ArrowRight")
    check("and answers its question", tv.evaluate(FOCUSED) == "tvConfirmNo", tv.evaluate(FOCUSED))
    tv.keyboard.press("ArrowLeft")
    tv.keyboard.press("Enter")
    tv.wait_for_selector("#menu:not([hidden])")
    check("leaving goes to the games, without asking again", not asked(tv))
    tv.reload()
    tv.wait_for_function("document.getElementById('splash').hidden")
    check("opening it again asks again", asked(tv))
    tv.keyboard.press("ArrowRight")
    tv.keyboard.press("Enter")
    check("No goes to the games, ready to play", not asked(tv) and tv.evaluate(FOCUSED) == "play")
    tv.keyboard.press("ArrowUp")
    check("the remote moves around the games too", tv.evaluate(FOCUSED).startswith("card-"), tv.evaluate(FOCUSED))
    here = tv.evaluate(FOCUSED)
    tv.keyboard.press("ArrowRight")
    beside = tv.evaluate("id => document.getElementById(id).parentElement.nextElementSibling.firstElementChild.id", here)
    check("sideways too", tv.evaluate(FOCUSED) == beside, [here, tv.evaluate(FOCUSED), beside])
    picture(tv, "home")
    tv.context.close()

    for path in ("/#ludo", "/#join", "/#big", "/?room=BCDF"):
        page = opened(browser, path)
        check(f"a link to {path} is never interrupted", not asked(page))
        page.context.close()

    for size in ((3840, 2160), (2560, 1440), (1920, 1080), (1728, 1117), (390, 844)):
        page = opened(browser, size=size, agent=None)
        check(f"a {size[0]}x{size[1]} screen is left alone", not asked(page))
        page.context.close()
sys.exit(1 if problems else 0)
