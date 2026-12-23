import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8080/index.html"
FAST = "const _st = window.setTimeout; window.setTimeout = (f, d, ...a) => _st(f, Math.min(d || 0, 60), ...a);"

PLAY = """(root) => {
  const panel = root.getElementById('panel');
  if (panel.hidden) return 'hidden';
  const prompt = panel.querySelector('.prompt.on');
  if (!prompt) return 'wait';
  const acts = [...panel.querySelectorAll('.acts .act:not([disabled])')];
  const ask = panel.querySelector('.ask .act:not([disabled])');
  if (ask) { ask.click(); return 'ask'; }
  const cards = [...panel.querySelectorAll('.hand button:not(.dim)')];
  const selected = panel.querySelector('.hand button.sel');
  if (selected && acts.length) { acts[0].click(); return 'move:' + acts[0].textContent; }
  const main = acts.find(a => !a.classList.contains('alt') && !a.classList.contains('warn'));
  if (main) { main.click(); return 'act:' + main.textContent; }
  if (cards.length && !panel.querySelector('.hand button.sel')) { cards[Math.floor(Math.random() * cards.length)].click(); return 'card'; }
  if (acts[0]) { acts[0].click(); return 'act:' + acts[0].textContent; }
  const many = [...panel.querySelectorAll('.hand button')];
  if (many.length) { many[0].click(); return 'many'; }
  return 'stuck';
}"""

game = sys.argv[1]
cpus = int(sys.argv[2]) if len(sys.argv) > 2 else 2
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(FAST)
    page.goto(f"{BASE}#{game}")
    page.wait_for_selector(f"#game-{game}")
    root = page.locator(f"#game-{game}")
    page.evaluate(f"localStorage.removeItem('{game}-v1')")
    page.reload()
    page.wait_for_function(f"document.getElementById('game-{game}')?.shadowRoot?.getElementById('setup')?.hidden === false")
    shadow = f"document.getElementById('game-{game}').shadowRoot"
    while page.evaluate(f"{shadow}.getElementById('cpuCount').textContent") != str(cpus):
        current = int(page.evaluate(f"{shadow}.getElementById('cpuCount').textContent"))
        page.evaluate(f"{shadow}.getElementById('{'cpuMore' if current < cpus else 'cpuLess'}').click()")
    page.evaluate(f"{shadow}.getElementById('setupForm').requestSubmit()")
    counts = {}
    start = time.time()
    shot = False
    reloaded = False
    while time.time() - start < 240:
        if page.evaluate(f"!{shadow}.getElementById('over').hidden"):
            break
        if not reloaded and time.time() - start > 1.5:
            page.reload()
            page.wait_for_selector(f"#game-{game}")
            time.sleep(0.5)
            reloaded = True
            assert page.evaluate(f"{shadow}.getElementById('setup').hidden"), "reload lost the game"
        result = page.evaluate(f"(() => ({PLAY})({shadow}))()")
        key = result.split(':')[0]
        counts[key] = counts.get(key, 0) + 1
        if not shot and counts.get('card', 0) + counts.get('act', 0) > 4:
            page.screenshot(path=f"/tmp/{game}_mid.png")
            shot = True
        time.sleep(0.05)
    over = page.evaluate(f"!{shadow}.getElementById('over').hidden")
    title = page.evaluate(f"{shadow}.getElementById('overTitle').textContent")
    print(game, "finished" if over else "NOT FINISHED", f"in {time.time() - start:.0f}s:", title, counts)
    page.screenshot(path=f"/tmp/{game}_over.png")
    print("errors:", errors or "none")
