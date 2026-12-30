"""Somebody is done first, and the others play on: in a room beside a big screen, to the last place."""
import sys
import helpers
from helpers import *

problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:400])


def last_card(code, seat):
    """This seat has the turn, and one red card on a red pile."""
    edit_game(code, f"G.turn = {seat}; G.dir = 1; G.color = 'R'; G.drawn = null; G.exposed = null; G.hands[{seat}] = ['R5.900{seat}']; G.called[{seat}] = true;")


def play_it(page):
    page.wait_for_selector(".phhand button")
    page.wait_for_timeout(300)
    page.locator(".phhand button").first.click()


if __name__ == "__main__":
    helpers.BASE = editable_server()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        tv, code = open_tv(browser)
        phones = [open_phone(browser, code, name) for name in ("Asha", "Ravi", "Meera")]
        tap(phones[0], "Colour Clash")
        tap(phones[0], "Start Colour Clash")
        phones[2].wait_for_selector(".phhand button")

        last_card(code, 0)
        play_it(phones[0])
        wait_text(phones[0], "1st place")
        check("the first one has a place", "1st place" in phones[0].locator(".phme").inner_text(), phones[0].locator(".phme").inner_text())
        tv.wait_for_timeout(2500)
        tv.screenshot(path="/tmp/play-on-tv.png")
        phones[0].screenshot(path="/tmp/play-on-first.png")
        check("their phone says so", "You came 1st" in phones[0].locator(".phturn").inner_text(), phones[0].locator(".phturn").inner_text())
        check("the game goes on", phones[1].locator(".phhand button").count() > 0 and "Play again" not in phones[0].locator("body").inner_text())
        check("whoever is done has nothing to tap", phones[0].locator("#phoneMain .phbtn").count() == 0, phones[0].locator("#phoneMain").inner_text())

        last_card(code, 1)
        play_it(phones[1])
        wait_text(phones[0], "Play again")
        tv.wait_for_timeout(2500)
        tv.screenshot(path="/tmp/play-on-end.png")
        places = tv.frame_locator("iframe").locator("#podium li .who").all_inner_texts()
        check("the big screen shows all three places", [place.split()[0] for place in places] == ["Asha", "Ravi", "Meera"], places)
        browser.close()
    print(f"{problems} problems")
    sys.exit(1 if problems else 0)
