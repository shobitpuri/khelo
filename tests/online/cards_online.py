import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

AUTOPLAY = """() => {
  const main = document.getElementById('phoneMain');
  const clickable = sel => [...main.querySelectorAll(sel)].filter(b => !b.disabled);
  const ask = clickable('.phask .phbtn')[0];
  /* Two random players who always catch each other never get out of cards. */
  if (ask && !/Bluff|Catch/.test(ask.textContent)) { ask.click(); return 'ask'; }
  const ticket = clickable('.phticket .tc.cl:not(.mk)')[0];
  if (ticket) { ticket.click(); return 'mark'; }
  const claim = clickable('.phbtns .phbtn:not(.alt)').find(b => /^Claim/.test(b.textContent));
  if (claim) { claim.click(); return 'claim'; }
  if (!main.querySelector('.phturn:not(.idle)')) return '';
  const selected = main.querySelector('.phhand button.sel');
  const buttons = clickable('.phbtns .phbtn');
  if (selected && buttons.length) {
    const rank = selected.querySelector('.ix b').textContent;
    const honest = buttons.find(b => b.textContent.trim() === rank);
    (honest || buttons[0]).click();
    return 'move';
  }
  const primary = buttons.find(b => !b.classList.contains('alt') && !b.classList.contains('warn'));
  if (primary) { primary.click(); return 'button'; }
  const cards = clickable('.phhand button:not(.dim)');
  if (cards.length) { cards[Math.floor(Math.random() * cards.length)].click(); return 'card'; }
  if (buttons[0]) { buttons[0].click(); return 'alt'; }
  return 'stuck';
}"""

game, title, cpus = sys.argv[1], sys.argv[2], int(sys.argv[3])
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    phones = [open_phone(browser, code, n) for n in ("Asha", "Ravi")]
    wait_text(phones[0], "You're the host")
    tap(phones[0], title)
    time.sleep(0.6)
    while int(phones[0].text_content(".phstep output")) < cpus:
        phones[0].click("button[aria-label='One more CPU player']")
        time.sleep(0.4)
    tap(phones[0], "Start " + title)
    time.sleep(2)
    tv.screenshot(path=f"/tmp/onl_{game}_tv.png")
    clicks = {}
    shot = False
    end = time.time() + 720
    while time.time() < end:
        if "Game over" in phones[0].inner_text("#phoneMain"):
            break
        for phone in phones:
            r = phone.evaluate(AUTOPLAY)
            if r:
                clicks[r] = clicks.get(r, 0) + 1
            if r and not shot and sum(clicks.values()) > 3:
                phone.screenshot(path=f"/tmp/onl_{game}_phone.png", full_page=True)
                tv.screenshot(path=f"/tmp/onl_{game}_tv2.png")
                shot = True
        time.sleep(0.35)
    over = "Game over" in phones[0].inner_text("#phoneMain")
    print(game, "PASS game finished from phones" if over else "FAIL not finished", clicks)
    phones[0].screenshot(path=f"/tmp/onl_{game}_over.png", full_page=True)
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
