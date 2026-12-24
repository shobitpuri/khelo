"""Phones with a notch and a home bar: nothing you read or tap sits under them."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SHAPES = {
    "upright": ((390, 844), {"top": 47, "bottom": 34, "left": 0, "right": 0}),
    "sideways": ((844, 390), {"top": 0, "bottom": 21, "left": 47, "right": 47}),
}
GAMES = ["ludo", "clash", "chess", "wordtiles", "business", "npat"]
HIDDEN = """([game, inset]) => {
  const root = game ? document.getElementById('game-' + game).shadowRoot : document.getElementById('menu');
  const box = { left: inset.left, top: inset.top, right: innerWidth - inset.right, bottom: innerHeight - inset.bottom };
  const strip = el => el.closest('.home-strip, .s-tray');
  return [...root.querySelectorAll('button, a, .player, h1, .status, canvas')]
    .filter(el => el.checkVisibility({ visibilityProperty: true }) && !strip(el))
    .filter(el => { const r = el.getBoundingClientRect();
      const under = r.width && (r.left < box.left - 1 || r.top < box.top - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1);
      return under || (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1); })
    .map(el => el.tagName + ' ' + (el.id || el.className) + ' ' + el.textContent.trim().slice(0, 24));
}"""
problems = 0


def check(page, game, inset, label):
    global problems
    found = page.evaluate(HIDDEN, [game, inset])
    problems += len(found)
    print("FAIL" if found else "ok  ", label, found[:4])


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for shape, ((width, height), inset) in SHAPES.items():
        page = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=True).new_page()
        page.context.new_cdp_session(page).send("Emulation.setSafeAreaInsetsOverride", {"insets": inset})
        page.goto(BASE)
        page.wait_for_function("!document.documentElement.classList.contains('booting')")
        page.wait_for_timeout(400)
        check(page, "", inset, f"{shape} home")
        for game in GAMES:
            page.goto(f"{BASE}/#{game}")
            page.wait_for_function("id => document.getElementById('game-' + id)?.shadowRoot?.querySelector('.primary')", arg=game)
            page.evaluate("id => document.getElementById('game-' + id).shadowRoot.querySelector('.primary').click()", game)
            page.wait_for_timeout(1500)
            check(page, game, inset, f"{shape} {game}")

sys.exit(1 if problems else 0)
