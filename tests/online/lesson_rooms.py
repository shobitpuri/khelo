"""The lesson behind the ? while you wait in the lobby, and on a phone that is a remote."""
import sys
from helpers import *

problems = 0
PLACE = "document.querySelector('#phoneSheet .lesson')"


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:500])


def is_open(page):
    return page.evaluate(f"!document.getElementById('phoneSheet').hidden && !!{PLACE}?.dataset.scene")


def wait_open(page):
    page.wait_for_function(f"!document.getElementById('phoneSheet').hidden && !!{PLACE}?.dataset.scene", timeout=8000)
    page.wait_for_timeout(400)


def fits(page):
    return page.evaluate(f"""() => {{
      const box = el => el.getBoundingClientRect();
      const card = document.querySelector('#phoneSheet .phcard');
      const root = {PLACE}.shadowRoot;
      const [outer, stage, bar, buttons, words] = [card, ...['.l-stagebox', '.lbar', '.lnav', '.l-caption'].map(s => root.querySelector(s))].map(box);
      const inside = b => b.left >= outer.left && b.right <= outer.right + 1 && b.top >= outer.top && b.bottom <= outer.bottom + 1;
      return card.scrollHeight <= card.clientHeight + 1 && outer.top >= 0 && outer.bottom <= innerHeight + 1 && [stage, bar, buttons, words].every(inside) && stage.width > 250 && words.bottom <= bar.top + 1 && bar.bottom <= buttons.top + 1;
    }}""")


def measure(page, where):
    for width, height in ((390, 844), (360, 640), (844, 390), (1280, 585)):
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(250)
        page.screenshot(path=f"/tmp/lessons-{where}-{width}.png")
        check(f"{where}: the lesson fits {width}x{height}", fits(page))
    page.set_viewport_size({"width": 390, "height": 844})


def a_room(browser):
    tv, code = open_tv(browser)
    host = open_phone(browser, code, "Asha")
    guest = open_phone(browser, code, "Ravi")
    check("without a game there is no ?", host.locator(".phhow").count() == 0)
    tap(host, "Colour Clash")
    wait_text(guest, "Show me how to play")
    return tv, host, guest


def lobby(browser):
    _, host, guest = a_room(browser)
    guest.locator("button", has_text="Show me how to play").click()
    wait_open(guest)
    measure(guest, "lobby")
    check("it makes no sound beside a big screen", guest.evaluate(f"(async () => {{ const {{ phone }} = await import('/online/phone.js'); return !phone.state.table; }})()"))
    host.locator(".phhow").click()
    wait_open(host)
    host.locator(".phclose").click()
    check("the cross closes it", not is_open(host))
    guest.locator("#phoneSheet").click(position={"x": 195, "y": 6})
    check("a tap beside it doesn't lose your place", is_open(guest))
    tap(host, "Start Colour Clash")
    guest.wait_for_function("document.getElementById('phoneSheet').hidden", timeout=8000)
    check("it closes by itself when the game starts", not is_open(guest))


def air(browser):
    """A room without a big screen, as friends far away see it: nothing sticks to the next thing."""
    host, guest = [browser.new_page(viewport={"width": 412, "height": 915}) for _ in range(2)]
    host.goto(BASE + "/#table")
    host.wait_for_selector("#phName")
    host.fill("#phName", "Asha")
    host.click("text=Host >> nth=-1")
    host.wait_for_selector(".phgames")
    guest.goto(f"{BASE}/?room={host.locator('.phinvite > b').inner_text()}")
    guest.wait_for_selector("#phName")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    guest.wait_for_selector(".phwho li >> nth=1")
    host.click(".phgame:has-text('Ludo')")
    guest.wait_for_selector(".phcard > h2")
    for look in ("matchbox", "kulfi", "slate"):
        guest.evaluate("theme => { document.documentElement.dataset.theme = theme; }", look)
        gaps = guest.evaluate("""() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect();
          const [title, button, names] = ['.phcard > h2', '.phcard .phbtns', '.phwho'].map(box);
          const [code, share] = ['.phinvite > b', '.phinvite .phbtn'].map(box);
          const word = document.createRange();
          word.selectNodeContents(document.querySelector('.phwho li'));
          const chip = box('.phwho li');
          return { title: button.top - title.bottom, names: names.top - button.bottom, code: share.top - code.bottom, chip: chip.right - word.getBoundingClientRect().right };
        }""")
        check(f"the lobby has air between its parts ({look})", gaps["title"] >= 8 and gaps["names"] >= 14 and gaps["code"] >= 8 and gaps["chip"] >= 15, gaps)


def remote(browser):
    _, host, guest = a_room(browser)
    tap(host, "Start Colour Clash")
    guest.wait_for_selector("#phoneMain.inplay .phhow")
    guest.locator(".phhow").click()
    wait_open(guest)
    check("the remote opens it too", "Colour Clash" in guest.locator("#phoneSheet h2").inner_text())
    measure(guest, "remote")
    guest.wait_for_timeout(2500)
    check("the game going on doesn't close it", is_open(guest))
    guest.locator(".phclose").click()
    check("then the remote is back", not is_open(guest) and guest.locator("#phoneMain").is_visible())


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        for part in sys.argv[1:] or ["lobby", "remote", "air"]:
            {"lobby": lobby, "remote": remote, "air": air}[part](browser)
        browser.close()
    print(f"{problems} problems")
    sys.exit(1 if problems else 0)
