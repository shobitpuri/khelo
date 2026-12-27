"""Layout audit: opens every screen at several sizes and measures layout problems.

Finds sideways scrolling, cut-off text, words split across lines, overlapping or tiny
controls, boxes touching with no gap, text jammed against boxes, and two buttons with
the same label. Writes /tmp/audit/report.json and an annotated screenshot per screen
with problems outlined in red. Exits 1 if anything is found.

Usage: layout_audit.py [game ...]
"""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
OUT = Path("/tmp/audit")
AUDIT = (Path(__file__).parent / "audit.js").read_text()
LOOK = os.environ.get("KHELO_LOOK", "")
SIZES = {"phone-s": (360, 740), "phone": (390, 844), "tablet": (820, 1180), "laptop": (1280, 800), "tv": (1600, 900)}
GAMES = ["ludo", "snakes", "business", "chess", "partychess", "checkers", "connect4", "wordtiles", "clash", "bluff", "donkey", "tambola", "seep", "teendopaanch", "teenpatti", "poker",
         "npat", "tictactoe", "rmcs", "dots", "hangman", "atlas", "mahjong", "solitaire", "marbles", "sudoku", "queens", "crossword"]

MARK = """issues => {
  for (const issue of issues) {
    const [x, y, w, h] = issue.box;
    if (!w) continue;
    const mark = document.createElement('div');
    mark.style.cssText = `position:absolute;z-index:99999;left:${x + scrollX}px;top:${y + scrollY}px;width:${w}px;height:${h}px;outline:2px solid red;pointer-events:none`;
    mark.dataset.audit = '1';
    document.body.appendChild(mark);
  }
}"""


def shadow(game):
    return f"document.getElementById('game-{game}')?.shadowRoot"


def screens(game):
    yield "setup", None
    yield "play", f"{shadow(game)}.querySelector('#setupForm button[type=submit], #startBtn').click()"
    yield "rules", f"{shadow(game)}.getElementById('rulesBtn').click()"


def audit(page, label, results):
    page.wait_for_timeout(500)
    issues = page.evaluate(AUDIT)
    results[label] = issues
    if issues:
        page.evaluate(MARK, issues)
        page.screenshot(path=str(OUT / f"{label}.png"), full_page=True)
        page.evaluate("document.querySelectorAll('[data-audit]').forEach(m => m.remove())")
    return issues


def open_page(browser, w, h):
    page = browser.new_page(viewport={"width": w, "height": h}, is_mobile=w < 600, has_touch=w < 900)
    if LOOK:
        page.add_init_script(f"localStorage.setItem('khelo-look', {json.dumps(LOOK)})")
    return page


def run(browser, chosen):
    results = {}
    for size, (w, h) in SIZES.items():
        page = open_page(browser, w, h)
        page.goto(BASE + "/")
        page.wait_for_selector("#card-ludo")
        audit(page, f"menu-{size}", results)
        if page.is_visible("#layout"):
            page.click("#layout")
            audit(page, f"list-{size}", results)
        page.goto(BASE + "/#settings")
        page.wait_for_selector(".setfonts button")
        page.click(".setcolours button:last-child")
        audit(page, f"settings-{size}", results)
        page.close()
        for game in chosen:
            page = open_page(browser, w, h)
            page.goto(f"{BASE}/#{game}")
            page.wait_for_function(f"{shadow(game)}?.getElementById('setup')?.hidden === false")
            for step, action in screens(game):
                if action:
                    page.evaluate(action)
                    page.wait_for_timeout(900)
                audit(page, f"{game}-{step}-{size}", results)
            page.close()
    return results


OUT.mkdir(exist_ok=True)
for old in OUT.glob("*.png"):
    old.unlink(missing_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    results = run(browser, sys.argv[1:] or GAMES)
(OUT / "report.json").write_text(json.dumps(results, indent=1))
by_kind = {}
for label, issues in results.items():
    for issue in issues:
        by_kind.setdefault(issue["kind"], []).append((label, issue))
for kind, items in sorted(by_kind.items()):
    print(f"== {kind}: {len(items)}")
    for label, issue in items[:400]:
        other = f" vs {issue['other']}" if issue["other"] else ""
        print(f"   {label}: {issue['el']}{other} — {issue['detail']}")
total = sum(len(v) for v in results.values())
print(f"{len(results)} screens, {total} problems")
sys.exit(1 if total else 0)
