import os
import json
import sys
import time
from playwright.sync_api import sync_playwright

FAST = """
const realTimeout = window.setTimeout;
window.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(ms || 0, 60) / 6, ...args);
"""
errors = []
report = []

def fresh(page, url, key):
    page.goto(url)
    page.evaluate(f"() => localStorage.removeItem('{key}')")
    page.reload()
    page.wait_for_timeout(200)

def make_all_cpu(page, count):
    page.click(f'#countSeg button[data-n="{count}"]')
    for i in range(count):
        page.click(f'[data-kind="cpu"][data-i="{i}"]')

def saved(page, key):
    return json.loads(page.evaluate(f"() => localStorage.getItem('{key}')"))["game"]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(FAST)

    for game, key in (("ludo", "ludo-v1"), ("snakes", "snakes-v1")):
        fresh(page, f"http://127.0.0.1:8080/index.html#{game}", key)
        make_all_cpu(page, 4)
        page.click("text=Start game")
        start = time.time()
        while not page.is_visible("#over") and time.time() - start < 240:
            page.wait_for_timeout(500)
        g = saved(page, key)
        report.append(f"{game} all-CPU: finished={g['over']} in {time.time() - start:.0f}s, title: {page.text_content('#overTitle')}")

    fresh(page, "http://127.0.0.1:8080/index.html#ludo", "ludo-v1")
    page.click('#countSeg button[data-n="2"]')
    page.click('[data-kind="cpu"][data-i="1"]')
    page.click("text=Start game")
    human_turns = 0
    cpu_seen_rolling = False
    for _ in range(400):
        g = saved(page, "ludo-v1")
        if g["over"]:
            break
        cur = g["players"][g["turn"]]
        if cur["cpu"]:
            if page.is_disabled("#die"):
                cpu_seen_rolling = True
            page.wait_for_timeout(60)
            continue
        if page.locator(".tok.can").count():
            page.locator(".tok.can").first.click(force=True)
        elif page.is_enabled("#die"):
            page.click("#die", force=True)
            human_turns += 1
        page.wait_for_timeout(40)
    report.append(f"ludo person vs CPU: person rolled {human_turns} times, die locked on CPU turns: {cpu_seen_rolling}")
    page.screenshot(path="/tmp/cpu-ludo.png")

    fresh(page, "http://127.0.0.1:8080/index.html#business", "business-v1")
    make_all_cpu(page, 4)
    page.click("text=Start game")
    start = time.time()
    phases = set()
    actions = set()
    while not page.is_visible("#over") and time.time() - start < 200:
        g = saved(page, "business-v1")
        phases.add(g["phase"])
        for line in g["log"][:5]:
            for word in ("bought", "auction", "built", "mortgaged", "jail", "bankrupt", "paid off"):
                if word in line:
                    actions.add(word)
        page.wait_for_timeout(400)
    g = saved(page, "business-v1")
    if not g["over"]:
        page.screenshot(path="/tmp/cpu-business-mid.png")
    report.append(f"business all-CPU: over={g['over']} after {time.time() - start:.0f}s, phases {sorted(phases)}, CPU actions seen {sorted(actions)}")
    report.append("business cash: " + ", ".join(f"{p['name']} {p['cash']}{' out' if p['out'] else ''}" for p in g["players"]))
    houses = sum(g["houses"])
    report.append(f"business houses on board: {houses}, owned squares: {sum(1 for o in g['owner'] if o >= 0)}")

    fresh(page, "http://127.0.0.1:8080/index.html#business", "business-v1")
    page.click('#countSeg button[data-n="2"]')
    page.click('[data-kind="cpu"][data-i="1"]')
    page.click("text=Start game")
    data = json.loads(page.evaluate("() => localStorage.getItem('business-v1')"))
    data["game"]["owner"][1] = 0
    data["game"]["owner"][3] = 1
    page.evaluate("(d) => localStorage.setItem('business-v1', d)", json.dumps(data))
    page.reload()
    page.wait_for_timeout(300)
    page.click("[data-act=trade]")
    page.click(".tchip[data-side=get][data-i='3']")
    page.fill("#giveCash", "100")
    page.click("[data-t=propose]")
    g = saved(page, "business-v1")
    lowball = g["owner"][3] == 1
    page.click("[data-act=trade]")
    page.click(".tchip[data-side=get][data-i='3']")
    page.fill("#giveCash", "3000")
    page.click("[data-t=propose]")
    g = saved(page, "business-v1")
    report.append(f"business CPU trades: refused lowball {lowball}, accepted generous offer {g['owner'][3] == 0}")

    browser.close()

for line in report:
    print(line)
print("errors:", errors or "none")
