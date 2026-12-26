import os
import sys
import json
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from setup_help import everyone_plays, open_options

FAST = """
const realTimeout = window.setTimeout;
window.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(ms || 0, 60) / 6, ...args);
"""
BASE = "http://127.0.0.1:8080/index.html"
errors = []
checks = []

def fresh(page, game, key):
    page.goto(f"{BASE}#{game}")
    page.evaluate(f"() => localStorage.removeItem('{key}')")
    page.reload()
    page.wait_for_timeout(300)

def state(page, key):
    return json.loads(page.evaluate(f"() => localStorage.getItem('{key}')"))

def wait_over(page, key, flag, limit):
    start = time.time()
    while time.time() - start < limit:
        g = state(page, key)["game"]
        if g and g.get(flag):
            return g, time.time() - start
        page.wait_for_timeout(400)
    return state(page, key)["game"], time.time() - start

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.on("pageerror", lambda e: errors.append(str(e)))

    # Connect 4: people
    fresh(page, "connect4", "connect4-v1")
    page.fill("#name0", "Asha")
    page.fill("#name1", "Ravi")
    everyone_plays(page, 2)
    page.click("text=Start game")
    for c in [0, 1, 0, 1, 0, 1, 0]:
        page.click(f".slot[data-c='{c}']")
        page.wait_for_timeout(60)
    page.wait_for_selector(".chip.win")
    g = state(page, "connect4-v1")["game"]
    checks.append(("connect4: vertical four wins", g["result"] and g["result"]["winner"] == 0 and page.locator(".chip.win").count() == 4))
    page.wait_for_timeout(400)
    page.screenshot(path="/tmp/c4-win.png")
    page.click("#undoBtn")
    g = state(page, "connect4-v1")["game"]
    checks.append(("connect4: undo clears the win", g["result"] is None and len(g["moves"]) == 6))

    # Connect 4: CPU blocks a threat
    fresh(page, "connect4", "connect4-v1")
    open_options(page)
    page.click('[data-level="2"]')
    page.click("text=Start game")
    for c in [3, 3]:
        page.click(f".slot[data-c='{c}']")
        page.wait_for_function("() => JSON.parse(localStorage.getItem('connect4-v1')).game.moves.length % 2 === 0", timeout=10000)
    moves = state(page, "connect4-v1")["game"]["moves"]
    page.click(".slot[data-c='2']")
    page.wait_for_function("() => JSON.parse(localStorage.getItem('connect4-v1')).game.moves.length % 2 === 0", timeout=10000)
    moves = state(page, "connect4-v1")["game"]["moves"]
    checks.append(("connect4: CPU replies to each move", len(moves) == 6))

    # Chinese checkers: person move
    fresh(page, "checkers", "checkers-v1")
    page.click("text=Start game")
    g = state(page, "checkers-v1")["game"]
    mine = [i for i, o in enumerate(g["board"]) if o == 0]
    page.click(f"#star .marble[data-i='{mine[-1]}']", force=True)
    targets = page.locator("#star .target").count()
    first_target = page.locator("#star .target").first.get_attribute("data-i")
    page.click(f"#star .target[data-i='{first_target}']", force=True)
    page.wait_for_timeout(800)
    g = state(page, "checkers-v1")["game"]
    checks.append(("checkers: tapping a marble shows moves and moving works", targets > 0 and g["board"][int(first_target)] == 0 and g["moves"] == 1))
    page.screenshot(path="/tmp/cc-phone.png")

    # Word Tiles: person plays QUIZ
    fresh(page, "wordtiles", "words-v1")
    page.click("text=Start game")
    page.wait_for_function("() => document.querySelector('#game-wordtiles')?.shadowRoot?.getElementById('status')?.textContent.includes('first word')", timeout=15000)
    data = state(page, "words-v1")
    data["game"]["players"][0]["rack"] = list("quizest")
    page.evaluate("(d) => localStorage.setItem('words-v1', d)", json.dumps(data))
    page.reload()
    page.wait_for_function("() => document.querySelector('#game-wordtiles')?.shadowRoot?.getElementById('status')?.textContent.includes('first word')", timeout=15000)
    for i, sq in enumerate([111, 112, 113, 114]):
        page.click(f".rtile[data-i='{i}']")
        page.click(f".sq[data-sq='{sq}']")
    status = page.text_content("#game-wordtiles #status")
    play_label = page.text_content("#playBtn")
    page.screenshot(path="/tmp/wt-placing.png")
    checks.append(("word tiles: live preview shows QUIZ for 44", "QUIZ for 44" in status and play_label == "Play for 44"))
    page.click("#playBtn")
    page.wait_for_function("() => JSON.parse(localStorage.getItem('words-v1')).game.log.length >= 2", timeout=20000)
    g = state(page, "words-v1")["game"]
    checks.append(("word tiles: score recorded and CPU answered", g["players"][0]["score"] == 44 and len(g["log"]) >= 2 and len(g["players"][0]["rack"]) == 7))
    page.screenshot(path="/tmp/wt-after.png")
    page.click(".rtile[data-i='0']")
    page.click(".sq[data-sq='0']")
    checks.append(("word tiles: a disconnected tile is explained", "Join your word" in page.text_content("#game-wordtiles #status")))
    page.click("#recallBtn")
    page.click("#swapBtn")
    for i in range(3):
        page.click(f".rtile[data-i='{i}']")
    checks.append(("word tiles: tapping chooses tiles to swap", page.text_content("#playBtn") == "Swap 3 tiles"))
    page.click("#recallBtn")

    # Word Tiles: two people hide racks
    fresh(page, "wordtiles", "words-v1")
    page.click('[data-kind="human"][data-i="1"]')
    page.click("text=Start game")
    page.wait_for_timeout(800)
    checks.append(("word tiles: rack hidden until its owner taps", page.locator("#reveal").count() == 1 and page.locator(".rtile").count() == 0))
    page.click("#reveal")
    checks.append(("word tiles: tapping shows seven tiles", page.locator(".rtile").count() == 7))

    # CPU-only games, reduced motion for speed
    fast = browser.new_page(viewport={"width": 1280, "height": 860}, reduced_motion="reduce")
    fast.on("pageerror", lambda e: errors.append(str(e)))
    fast.add_init_script(FAST)

    fresh(fast, "connect4", "connect4-v1")
    fast.click('[data-p="0"][data-kind="cpu"]')
    fast.click('[data-p="1"][data-kind="cpu"]')
    open_options(fast)
    fast.click('[data-level="3"]')
    fast.click("text=Start game")
    g, took = wait_over(fast, "connect4-v1", "result", 120)
    checks.append((f"connect4: Hard CPU vs Hard CPU finishes ({len(g['moves'])} moves, {took:.0f}s)", bool(g["result"])))

    for count in (2, 6):
        fresh(fast, "checkers", "checkers-v1")
        fast.click(f'#countSeg button[data-n="{count}"]')
        for i in range(count):
            fast.click(f'[data-kind="cpu"][data-i="{i}"]')
        fast.click("text=Start game")
        g, took = wait_over(fast, "checkers-v1", "over", 240)
        checks.append((f"checkers: {count}-CPU game finishes ({g['moves']} moves, {took:.0f}s)", g["over"]))

    fresh(fast, "wordtiles", "words-v1")
    fast.click('[data-kind="cpu"][data-i="0"]')
    fast.click('#countSeg button[data-n="3"]')
    fast.click('[data-kind="cpu"][data-i="2"]')
    fast.click("text=Start game")
    g, took = wait_over(fast, "words-v1", "over", 240)
    scores = [pl["score"] for pl in g["players"]]
    checks.append((f"word tiles: 3-CPU game finishes (scores {scores}, {took:.0f}s)", g["over"]))
    fast.screenshot(path="/tmp/wt-desktop-over.png")
    fast.click("#game-wordtiles #over .ghost >> text=Change players")
    fast.wait_for_timeout(200)
    fast.locator("#game-wordtiles #setup .s-back").click()
    fast.wait_for_timeout(200)
    fast.screenshot(path="/tmp/menu-desktop.png", full_page=True)
    browser.close()

for name, ok in checks:
    print("PASS" if ok else "FAIL", name)
print("errors:", errors or "none")
