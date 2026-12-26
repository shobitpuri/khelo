import os
import sys
import json
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from setup_help import everyone_plays, open_options

errors = []
checks = []

def tap(page, square):
    files = "abcdefgh"
    sq = (8 - int(square[1])) * 8 + files.index(square[0])
    page.click(f".cell[data-sq='{sq}']")

def play(page, moves):
    for move in moves.split():
        tap(page, move[:2])
        tap(page, move[2:4])
        page.wait_for_timeout(30)

def saved(page):
    return json.loads(page.evaluate("() => localStorage.getItem('chess-v1')"))["game"]

def fresh(page, clock=None, flip=False):
    page.goto("http://127.0.0.1:8080/index.html#chess")
    page.evaluate("() => localStorage.removeItem('chess-v1')")
    page.reload()
    page.wait_for_timeout(200)
    page.fill("#wName", "Asha")
    page.fill("#bName", "Ravi")
    everyone_plays(page, 2)
    open_options(page)
    if clock:
        page.click(f"#clockSeg [data-min='{clock}']")
    if flip:
        page.click("label:has(#autoFlip)")
    page.click("text=Start game")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.on("pageerror", lambda e: errors.append(str(e)))

    fresh(page)
    page.screenshot(path="/tmp/c-phone-start.png")
    tap(page, "e2")
    checks.append(("pawn shows two target dots", page.locator(".cell.dot").count() == 2))
    tap(page, "e4")
    checks.append(("illegal move is ignored", (tap(page, "e4"), tap(page, "e6"), saved(page)["moves"].__len__() == 1)[2]))
    page.evaluate("() => 0")
    play(page, "f7f6 d2d4 g7g5")
    play(page, "d1h5")
    page.wait_for_timeout(1900)
    g = saved(page)
    checks.append(("scholar-style mate detected", g["result"] == {"winner": "w", "reason": "checkmate"} and page.is_visible("#over")))
    page.screenshot(path="/tmp/c-phone-mate.png")
    page.click("#seeBoard")
    page.click("#undoBtn")
    g = saved(page)
    checks.append(("undo after mate reopens game", g["result"] is None and len(g["moves"]) == 4))

    fresh(page)
    play(page, "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1")
    g = saved(page)
    checks.append(("castling kingside moves the rook", page.locator(".cell[data-sq='61'] .pc.w").count() == 1 and page.locator(".cell[data-sq='62'] .pc.w").count() == 1))
    moves_text = page.text_content("#moves")
    checks.append(("move list shows O-O and Nf3", "O-O" in moves_text and "Nf3" in moves_text))

    fresh(page)
    play(page, "e2e4 a7a6 e4e5 d7d5 e5d6")
    checks.append(("en passant removes the pawn", page.locator(".cell[data-sq='27'] .pc").count() == 0 and page.locator(".cell[data-sq='19'] .pc.w").count() == 1))
    play(page, "a6a5 d6c7 a5a4")
    tap(page, "c7")
    tap(page, "b8")
    checks.append(("promotion asks which piece", page.is_visible("#promo")))
    page.screenshot(path="/tmp/c-phone-promo.png")
    page.click("#promoBtns [data-p='N']")
    checks.append(("promoted to a knight", page.locator(".cell[data-sq='1'] .pc.w").count() == 1 and "cxb8=N" in page.text_content("#moves")))

    fresh(page, clock=5, flip=True)
    play(page, "e2e4")
    page.wait_for_timeout(1700)
    g = saved(page)
    clock_text = page.text_content("#barBottom .clock")
    checks.append(("clock runs for the side to move", clock_text in ("4:59", "4:58")))
    checks.append(("board turns for black", page.locator(".cell").first.get_attribute("data-sq") == "63"))
    page.click("#resignBtn")
    page.click("text=Ravi resigns (Black)")
    g = saved(page)
    checks.append(("resign gives the win", g["result"] == {"winner": "w", "reason": "resign"}))

    desk = browser.new_page(viewport={"width": 1440, "height": 900})
    desk.on("pageerror", lambda e: errors.append(str(e)))
    desk.goto("http://127.0.0.1:8080/index.html#chess")
    desk.evaluate("() => localStorage.removeItem('chess-v1')")
    desk.reload()
    desk.wait_for_timeout(200)
    everyone_plays(desk, 2)
    desk.click("text=Start game")
    for mv in "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6".split():
        files = "abcdefgh"
        a = (8 - int(mv[1])) * 8 + files.index(mv[0])
        b = (8 - int(mv[3])) * 8 + files.index(mv[2])
        src = desk.locator(f".cell[data-sq='{a}']").bounding_box()
        dst = desk.locator(f".cell[data-sq='{b}']").bounding_box()
        desk.mouse.move(src["x"] + src["width"] / 2, src["y"] + src["height"] / 2)
        desk.mouse.down()
        desk.mouse.move(dst["x"] + dst["width"] / 2, dst["y"] + dst["height"] / 2, steps=6)
        desk.mouse.up()
        desk.wait_for_timeout(60)
    g = json.loads(desk.evaluate("() => localStorage.getItem('chess-v1')"))["game"]
    checks.append(("drag and drop plays 8 moves", len(g["moves"]) == 8))
    tap(desk, "d1")
    desk.wait_for_timeout(100)
    desk.screenshot(path="/tmp/c-desktop.png")
    browser.close()

for name, ok in checks:
    print("PASS" if ok else "FAIL", name)
print("errors:", errors or "none")
