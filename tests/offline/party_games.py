"""Plays each of the six newer games on one screen against the computer until the game ends."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
GAMES = ["tictactoe", "dots", "hangman", "atlas", "rmcs", "npat"]
SHORT_ATLAS = ["[data-rule=lives][data-value='1']", "[data-level='1']", "[data-pace=fast]"]

AUTOPLAY = """async id => {
  const root = document.getElementById('game-' + id).shadowRoot;
  const live = sel => [...root.querySelectorAll(sel)].filter(b => !b.disabled);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const square = live('.ttt .sq.open');
  if (square.length) { pick(square).click(); return 'square'; }
  const line = root.querySelectorAll('.dotsboard .dhit');
  if (line.length) { pick([...line]).dispatchEvent(new MouseEvent('click', { bubbles: true })); return 'line'; }
  const keys = live('#panel .wkey');
  if (keys.length) { pick(keys).click(); return 'letter'; }
  const form = root.querySelector('#panel .wform');
  if (form) {
    const inputs = [...form.querySelectorAll('.winput:not([disabled])')];
    const letter = (inputs[0] && inputs[0].placeholder || '')[0];
    let typed = 0;
    for (const input of inputs) {
      if (input.value) continue;
      input.value = letter + 'oxo';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      typed++;
    }
    if (typed) return 'write';
    const stop = form.querySelector('.wbtn:not([disabled])');
    if (stop) { stop.click(); return 'stop'; }
  }
  const text = root.querySelector('#panel .wtext .winput:not([disabled])');
  if (text) {
    const places = await import('/games/shared/places.js');
    text.value = pick(places.placesStartingWith(text.placeholder.slice(-1).toLowerCase()));
    text.dispatchEvent(new Event('input', { bubbles: true }));
    root.querySelector('#panel .wtext .wbtn').click();
    return 'place';
  }
  const acts = live('#panel .act').filter(b => !/Give up/.test(b.textContent) || Math.random() < 0.3);
  if (acts.length) { pick(acts).click(); return 'button'; }
  return '';
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    failed = 0
    for game in GAMES:
        page = browser.new_page(viewport={"width": 1280, "height": 860})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"{BASE}/#{game}")
        page.wait_for_function(f"!!document.getElementById('game-{game}')?.shadowRoot?.getElementById('startBtn')")
        page.wait_for_timeout(300)
        if game == "atlas":
            page.locator("#game-atlas #options summary").click()
            for choice in SHORT_ATLAS:
                page.locator(f"#game-atlas {choice}").click()
        page.click("#startBtn")
        moves = {}
        over = False
        for _ in range(700):
            if page.evaluate(f"!document.getElementById('game-{game}').shadowRoot.getElementById('over').hidden"):
                over = True
                break
            done = page.evaluate(AUTOPLAY, game)
            if done:
                moves[done] = moves.get(done, 0) + 1
            page.wait_for_timeout(250)
        page.screenshot(path=f"/tmp/party_{game}_over.png")
        ok = over and not errors
        failed += 0 if ok else 1
        print(f"{'PASS' if ok else 'FAIL'} {game}: {'game over' if over else 'not finished'} {moves} {'; '.join(errors)}")
        page.close()
    sys.exit(1 if failed else 0)
