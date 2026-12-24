import os
import re
import sys
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from setup_help import everyone_plays, open_options

PAGE = "http://127.0.0.1:8080/index.html#ludo"
MODE = sys.argv[1]

FAST_TIMERS = """
const realTimeout = window.setTimeout;
window.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(ms || 0, 40) / 10, ...args);
window.__log = [];
addEventListener('DOMContentLoaded', () => {
  new MutationObserver(() => window.__log.push(document.querySelector('.gamehost:not([hidden])').shadowRoot.getElementById('stext').textContent))
    .observe(document.querySelector('.gamehost:not([hidden])').shadowRoot.getElementById('stext'), { childList: true, characterData: true, subtree: true });
});
"""

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(FAST_TIMERS)
    page.goto(PAGE)
    page.wait_for_timeout(300)
    everyone_plays(page, 4)
    open_options(page)
    lucky_on = page.is_checked("#rLucky")
    if (MODE == "fair") == lucky_on:
        page.click("label:has(#rLucky)")
    print(MODE, "lucky checkbox:", page.is_checked("#rLucky"))
    if MODE == "lucky":
        page.screenshot(path="/tmp/7-house-rules.png")
    page.click("text=Start game")
    for action in range(8000):
        if page.is_visible("#over"):
            break
        movable = page.query_selector(".tok.can")
        if movable:
            movable.click(force=True)
        elif page.evaluate("() => !document.querySelector('.gamehost:not([hidden])').shadowRoot.getElementById('die').disabled"):
            page.click("#die", force=True)
        else:
            page.wait_for_timeout(5)
    log = page.evaluate("() => window.__log")
    browser.close()

rolls = []
cuts = 0
previous = None
for line in log:
    if line == previous:
        continue
    previous = line
    found = None if "Roll again" in line else re.search(r"rolled a (\d)", line)
    if found:
        rolls.append(int(found.group(1)))
    if " cut " in line:
        cuts += 1

repeats = sum(1 for a, b in zip(rolls, rolls[1:]) if a == b)
shares = " ".join(f"{v}:{rolls.count(v) / len(rolls) * 100:.0f}%" for v in range(1, 7))
print(f"{MODE}: {len(rolls)} rolls, {cuts} cuts, one cut per {len(rolls) / max(cuts, 1):.1f} rolls")
print(f"{MODE}: same as previous roll {repeats / (len(rolls) - 1) * 100:.1f}%  faces {shares}")
print(f"{MODE}: page errors {errors or 'none'}")
