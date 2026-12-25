"""Plays each of the six newer games in big picture mode from two phones until the game ends.

Usage: new_games_online.py [game ...]   (default: all six)
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

GAMES = {
    "tictactoe": ("Tic Tac Toe", 0, 240),
    "dots": ("Dots and Boxes", 1, 300),
    "hangman": ("Hangman", 1, 360),
    "atlas": ("Atlas", 1, 360),
    "rmcs": ("Raja Mantri Chor Sipahi", 2, 300),
    "npat": ("Name Place Animal Thing", 1, 400),
}

AUTOPLAY = """async () => {
  const main = document.getElementById('phoneMain');
  const live = sel => [...main.querySelectorAll(sel)].filter(b => !b.disabled);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const cell = live('.wcell')[0] && pick(live('.wcell'));
  if (cell) { cell.click(); return 'grid'; }
  const line = main.querySelector('.dhit');
  if (line) { pick([...main.querySelectorAll('.dhit')]).dispatchEvent(new MouseEvent('click', { bubbles: true })); return 'line'; }
  const key = live('.wkey')[0] && pick(live('.wkey'));
  if (key) { key.click(); return 'letter'; }
  const form = main.querySelector('.wform');
  if (form) {
    const inputs = [...form.querySelectorAll('.winput:not([disabled])')];
    const letter = (inputs[0] && inputs[0].placeholder || '')[0];
    let typed = 0;
    for (const input of inputs) {
      if (input.value) continue;
      input.value = letter + 'oxo' + Math.floor(Math.random() * 9);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      typed++;
    }
    if (typed) return 'write';
    const stop = form.querySelector('.wbtn:not([disabled])');
    if (stop) { stop.click(); return 'stop'; }
  }
  const text = main.querySelector('.wtext .winput:not([disabled])');
  const giveUp = live('.phbtn').find(b => /Give up/.test(b.textContent));
  if (text && giveUp && Math.random() < 0.25) { giveUp.click(); return 'give up'; }
  if (text) {
    const letter = text.placeholder.slice(-1).toLowerCase();
    const places = await import('/games/shared/places.js');
    text.value = pick(places.placesStartingWith(letter));
    text.dispatchEvent(new Event('input', { bubbles: true }));
    main.querySelector('.wtext .wbtn').click();
    return 'place';
  }
  const button = live('.phbtns .phbtn').find(b => !/Give up|Take back|Leave|Back to the lobby/.test(b.textContent));
  if (button && !/Challenge/.test(button.textContent)) { button.click(); return 'button'; }
  const ready = live('.phbtn').find(b => /Next letter|See the results/.test(b.textContent));
  if (ready) { ready.click(); return 'ready'; }
  return '';
}"""


def play(browser, game, title, cpus, limit):
    tv, code = open_tv(browser)
    phones = [open_phone(browser, code, name) for name in ("Asha", "Ravi")]
    wait_text(phones[0], "You're the host")
    tap(phones[0], title)
    time.sleep(0.6)
    while int(phones[0].text_content(".phstep output")) < cpus:
        phones[0].click("button[aria-label='One more CPU player']")
        time.sleep(0.4)
    tap(phones[0], "Start " + title)
    time.sleep(2)
    clicks = {}
    shot = False
    end = time.time() + limit
    while time.time() < end:
        if "Game over" in phones[0].inner_text("#phoneMain"):
            break
        for phone in phones:
            r = phone.evaluate(AUTOPLAY)
            if r:
                clicks[r] = clicks.get(r, 0) + 1
            if not shot and sum(clicks.values()) > 4:
                phone.screenshot(path=f"/tmp/new_{game}_phone.png", full_page=True)
                tv.screenshot(path=f"/tmp/new_{game}_tv.png")
                shot = True
        time.sleep(0.4)
    over = "Game over" in phones[0].inner_text("#phoneMain")
    tv.screenshot(path=f"/tmp/new_{game}_tv_over.png")
    print(f"{'PASS' if over else 'FAIL'} {game}: {'finished from phones' if over else 'did not finish'} {clicks}")
    for page in [tv, *phones]:
        page.context.close()
    return over


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    chosen = sys.argv[1:] or list(GAMES)
    results = [play(browser, game, *GAMES[game]) for game in chosen]
    print(f"{sum(results)}/{len(results)} passed")
