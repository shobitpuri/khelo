"""Every mode is heard: one screen, a room without a big screen, and the big screen."""
import sys
from helpers import *

PLAYED = """
window.played = [];
const start = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function (...args) {
  if (this.context.state === 'running') window.played.push(performance.now());
  return start.apply(this, args);
};
"""
CPU = """async () => {
  const { tv, setCpuFor } = await import('/online/tv.js');
  tv.seats.filter(s => !s.cpu).forEach(s => setCpuFor(s.id, true));
}"""
GAMES = ["Ludo", "Colour Clash", "Word Tiles", "Chinese Checkers", "Tic Tac Toe", "button"]
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def heard(frame, name):
    try:
        frame.wait_for_function("window.played.length > 2", timeout=20000)
    except Exception:
        pass
    count = frame.evaluate("window.played.length")
    check(f"{name} is heard", count > 2, count)


def a_page(browser):
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    context.add_init_script(PLAYED + "localStorage.setItem('khelo-cpu-speed', 'fast');")
    page = context.new_page()
    watch(page, "page")
    return page


def begin(host, title):
    tap(host, title)
    host.wait_for_timeout(600)
    more = host.locator("button[aria-label='One more CPU player']:not([disabled])")
    while host.locator(".pherr").count() and more.count():
        more.click()
        host.wait_for_timeout(200)
    tap(host, "Start " + title)


def without_big_screen(browser, title):
    host = a_page(browser)
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    begin(host, title)
    host.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
    next(f for f in host.frames if "table" in f.url and f != host.main_frame).evaluate(CPU)
    heard(host, f"{title} on the host's device")
    host.context.close()


def on_big_screen(browser, title):
    tv = a_page(browser)
    tv.goto(BASE + "/#big")
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    tv.mouse.click(5, 5)
    host = open_phone(browser, tv.text_content("#tvCode"), "Asha")
    wait_text(host, "You're the host")
    begin(host, title)
    tv.wait_for_selector("#tvHud:not([hidden])")
    tv.evaluate(CPU)
    heard(next(f for f in tv.frames if "frame" in f.url), f"{title} on the big screen")
    tv.context.close()
    host.context.close()


BLOCKS_SOUND = """
let clicked = false;
addEventListener('pointerdown', () => { clicked = true; }, true);
window.AudioContext = class extends AudioContext {
  get state() { return clicked ? super.state : 'suspended'; }
};
"""


def sound_button(browser):
    calm = a_page(browser)
    calm.goto(BASE + "/#big")
    calm.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    shown = [calm.locator("#tvSound").is_visible() for _ in range(15) if not calm.wait_for_timeout(200)]
    check("no sound button when sound works", not any(shown), shown)
    calm.context.close()
    tv = a_page(browser)
    tv.add_init_script(BLOCKS_SOUND)
    tv.goto(BASE + "/#big")
    tv.wait_for_selector("#tvSound", timeout=8000)
    tv.click("#tvSound")
    tv.wait_for_selector("#tvSound", state="hidden", timeout=3000)
    check("a browser that blocks sound offers a button, and it works", True)
    tv.context.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for title in sys.argv[1:] or GAMES:
        if title == "button":
            sound_button(browser)
            continue
        without_big_screen(browser, title)
        on_big_screen(browser, title)

sys.exit(1 if problems else 0)
