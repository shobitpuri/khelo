"""The TV's Join card never covers a player or any text, in every game with the most players."""
import sys
from helpers import *

SIZES = [(1600, 900), (2560, 1440)]
GAMES = ["Ludo", "Snakes & Ladders", "Business", "Chess", "Party Chess", "Word Tiles", "Chinese Checkers", "Connect 4", "Colour Clash", "Bluff", "Donkey", "Tambola", "Seep", "Teen Do Paanch", "Teen Patti", "Poker", "Name Place Animal Thing", "Tic Tac Toe", "Raja Mantri Chor Sipahi", "Dots and Boxes", "Hangman", "Atlas"]
COVERED = """() => {
  const frame = document.querySelector('.tvframe');
  const card = document.querySelector('.tvmini').getBoundingClientRect();
  const page = frame.getBoundingClientRect();
  const scale = page.width / frame.contentWindow.innerWidth;
  const host = [...frame.contentDocument.querySelectorAll('.gamehost')].find(h => !h.hidden);
  const players = '.panel, .player, .seat, .pl, .pbar, .players > *, .bars > *';
  const hasText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  const covered = [];
  for (const el of host.shadowRoot.querySelectorAll('*')) {
    if (!el.matches(players) && !hasText(el)) continue;
    if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
    const box = el.getBoundingClientRect();
    const across = Math.min(box.right * scale, card.right) - Math.max(box.left * scale, card.left);
    const down = Math.min(box.bottom * scale, card.bottom) - Math.max(box.top * scale, card.top);
    if (across > 1 && down > 1) covered.push(`${el.className || el.tagName} "${el.textContent.trim().slice(0, 20)}" by ${Math.round(across)}x${Math.round(down)}`);
  }
  return covered.slice(0, 3);
}"""


def add_cpus(phone):
    more = phone.locator("button[aria-label='One more CPU player']:not([disabled])")
    while more.count():
        more.click()
        phone.wait_for_timeout(150)


def fill_seats(phone):
    fewer = phone.locator("button[aria-label='One less CPU player']:not([disabled])")
    add_cpus(phone)
    while phone.locator(".pherr").count() and fewer.count():
        fewer.click()
        phone.wait_for_timeout(150)


def check_game(tv, phone, title):
    tap(phone, title)
    phone.locator("#phoneMain button", has_text="Start " + title).wait_for()
    fill_seats(phone)
    tap(phone, "Start " + title)
    tv.wait_for_selector("#tvHud:not([hidden])")
    tv.evaluate("document.getElementById('tvMiniCode').textContent = 'WWWW'")
    tv.wait_for_timeout(500)
    passed = True
    for width, height in SIZES:
        tv.set_viewport_size({"width": width, "height": height})
        tv.wait_for_timeout(250)
        covered = tv.evaluate(COVERED)
        passed = passed and not covered
        print(f"{'FAIL' if covered else 'PASS'} {title} at {width}x{height} {'; '.join(covered)}", flush=True)
    phone.locator(".gamehost.device #newBtn:visible, #phoneMain .phicon:has-text('Host'):visible").first.click()
    phone.locator("#phoneSheet button", has_text="Back to the lobby").click()
    phone.locator("#phoneSheet button", has_text="End game").click()
    wait_text(phone, "You're the host")
    return passed


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    phone = open_phone(browser, code, "Asha")
    wait_text(phone, "You're the host")
    results = [check_game(tv, phone, title) for title in sys.argv[1:] or GAMES]
    browser.close()
sys.exit(0 if all(results) else 1)
