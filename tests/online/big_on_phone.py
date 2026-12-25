"""Someone opens big picture mode on a phone: the code and every name still fit."""
import sys
from helpers import *

SIZES = [(360, 640), (390, 844), (844, 390), (768, 1024), (1024, 768), (1600, 900)]
WIDEST = "MWMW"
CUT = """() => {
  const range = document.createRange();
  const cut = [];
  const inside = (el, box) => {
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    if (text.left < box.left - 1 || text.right > box.right + 1) cut.push(el.textContent.trim());
  };
  const card = document.querySelector('.tvjoin').getBoundingClientRect();
  document.querySelectorAll('.tvjoin p').forEach(p => inside(p, card));
  document.querySelectorAll('.tvall li').forEach(li => inside(li, li.getBoundingClientRect()));
  return cut;
}"""
CODE_SEEN = "() => document.getElementById('tvCode').getBoundingClientRect().bottom <= innerHeight"
UNDER_SOUND = """() => {
  const button = document.getElementById('tvMute').getBoundingClientRect();
  return [...document.querySelectorAll('.tvjoin, .tvall li, .tvstatus')].filter(el => {
    const box = el.getBoundingClientRect();
    return box.right > button.left && box.left < button.right && box.bottom > button.top && box.top < button.bottom;
  }).map(el => el.textContent.trim().slice(0, 20));
}"""
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    tv.evaluate(f"document.getElementById('tvCode').textContent = '{WIDEST}'")
    for width, height in SIZES:
        size = f"{width}x{height}"
        tv.set_viewport_size({"width": width, "height": height})
        tv.wait_for_timeout(300)
        cut = tv.evaluate(CUT)
        check(f"{size}: no text is cut off", not cut, cut)
        check(f"{size}: the code shows without scrolling", tv.evaluate(CODE_SEEN))
        covered = tv.evaluate(UNDER_SOUND)
        check(f"{size}: the sound button covers nothing", not covered, covered)
        tv.locator("#tvClose").scroll_into_view_if_needed()
        box = tv.locator("#tvClose").bounding_box()
        check(f"{size}: you can reach the way out", box["y"] >= 0 and box["y"] + box["height"] <= height + 1, box)
        tv.evaluate("document.getElementById('tvLobby').scrollTop = 0")
    sys.exit(1 if problems else 0)
