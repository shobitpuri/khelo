"""Plays the games for one, or for everyone in turns, on one screen: with taps, drags and keys."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def open_game(browser, game, players=1, script="", width=390, height=844):
    page = browser.new_context(viewport={"width": width, "height": height}, service_workers="block", has_touch=width < 600).new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: check(f"{game}: no page errors", False, (e.stack or str(e))[:400]))
    if script:
        page.add_init_script(script)
    page.goto(f"{BASE}/?test#{game}")
    page.wait_for_function("id => window.__khelo && document.getElementById('splash').hidden && document.getElementById('game-' + id)?.shadowRoot?.querySelector('#setup .primary')", arg=game)
    if players > 1:
        page.locator(f"#game-{game} #countSeg [data-n='{players}']").click()
        for seat in page.locator(f"#game-{game} #rows [data-kind=human]:visible").all():
            seat.click()
    page.locator(f"#game-{game} #setup .primary").click()
    page.wait_for_timeout(500)
    return page


def state(page, game, what="G"):
    return page.evaluate(f"(() => {{ const G = __khelo.ctx('{game}').table.whole; return {what}; }})()")


def edit(page, game, script):
    page.evaluate(f"__khelo.ctx('{game}').table.edit(G => {{ {script} }})")
    page.wait_for_timeout(350)


STILL = """async label => {
  const el = document.getElementById('game-marbles').shadowRoot.querySelector(`.mb[aria-label="${label}"] span`);
  const at = el.getBoundingClientRect();
  const { x, y } = { x: at.left + at.width / 2, y: at.top + at.height / 2 };
  for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, clientX: x, clientY: y, pointerId: 1 }));
  let most = 0;
  for (const start = performance.now(); performance.now() - start < 500;) {
    await new Promise(requestAnimationFrame);
    const now = el.getBoundingClientRect();
    most = Math.max(most, Math.hypot(now.left - at.left, now.top - at.top) / at.width);
  }
  return { moved: most };
}"""


def mahjong(browser):
    page = open_game(browser, "mahjong")
    pair = "import('/games/mahjong/rules.js').then(({ pairsIn }) => pairsIn(__khelo.ctx('mahjong').table.game.boards[0].tiles)[0])"
    tile = lambda i: page.locator(f"#game-mahjong .mj[data-key='{i}']:not(.gone)")
    first, second = page.evaluate(pair)
    tile(first).click()
    check("mahjong: the tile you tap is marked", "sel" in tile(first).get_attribute("class"))
    tile(second).click()
    page.wait_for_timeout(500)
    check("mahjong: a pair goes away", tile(first).count() == 0 and "10 points" in page.inner_text("#game-mahjong .sotext"), page.inner_text("#game-mahjong .sotext"))
    blocked = page.evaluate("import('/games/mahjong/rules.js').then(({ isFree }) => { const t = __khelo.ctx('mahjong').table.game.boards[0].tiles; return t.findIndex((tile, i) => tile && !isFree(t, i)); })")
    page.evaluate("i => document.getElementById('game-mahjong').shadowRoot.querySelector(`.mj[data-key='${i}']`).click()", blocked)
    check("mahjong: a tile that is shut in can't be chosen", page.locator("#game-mahjong .mj.sel").count() == 0)
    page.locator("#game-mahjong .act", has_text="Hint").click()
    page.wait_for_timeout(200)
    check("mahjong: a hint marks two tiles", page.locator("#game-mahjong .mj.hint").count() == 2)
    for _ in range(80):
        found = page.evaluate(pair)
        if not found:
            if state(page, "mahjong", "G.over"):
                break
            page.locator("#game-mahjong .act", has_text="Mix").click()
            page.wait_for_timeout(120)
            continue
        page.evaluate("([i, j]) => __khelo.ctx('mahjong').table.act({ a: 'pair', i, j })", found)
        page.wait_for_timeout(30)
    page.wait_for_selector("#game-mahjong #over:not([hidden])")
    check("mahjong: clearing the table shows how you did", "tiles cleared in" in page.inner_text("#game-mahjong #overText"), page.inner_text("#game-mahjong #overText"))
    page.close()


def marbles(browser):
    page = open_game(browser, "marbles")
    hole = lambda i: page.locator(f"#game-marbles [data-hole='{i}']")
    marble = lambda i: page.locator(f"#game-marbles .mb[aria-label='Marble {i + 1}']:not(.gone)")
    still = page.evaluate(STILL, "Marble 3")
    check("marbles: one that can't jump only trembles", still["moved"] < 0.12 and page.locator("#game-marbles .mb.sel").count() == 0, still)
    marble(10).click()
    page.wait_for_timeout(300)
    check("marbles: a tap only shows where it can go", state(page, "marbles", "G.boards[0].past.length") == 0 and page.locator("#game-marbles i.to").count() == 1)
    hole(24).click()
    page.wait_for_timeout(450)
    check("marbles: a tap on the lit hole jumps", state(page, "marbles", "G.boards[0].holes[24]") == 1 and "31 marbles" in page.inner_text("#game-marbles .sotext"))
    where = page.evaluate("(() => { const el = document.getElementById('game-marbles').shadowRoot.querySelector(\"[aria-label='Marble 25']\"); return el.dataset.key; })()")
    check("marbles: the same marble moved, no new one appeared", where == "10", where)
    page.locator("#game-marbles .act", has_text="Undo").click()
    page.wait_for_timeout(450)
    check("marbles: undo brings both back", page.locator("#game-marbles .mb:not(.gone)").count() == 32 and marble(10).get_attribute("data-key") == "10")
    edit(page, "marbles", "G.boards[0].holes = G.boards[0].holes.map(h => h === null ? null : 0); [23, 24, 16].forEach(i => { G.boards[0].holes[i] = 1; }); G.boards[0].holes[17] = 1; G.boards[0].past = [];")
    marble(24).click()
    page.wait_for_timeout(150)
    choices = page.locator("#game-marbles i.to").count()
    check("marbles: with more ways to go, the holes light up", choices == 2, choices)
    start, end = marble(24).bounding_box(), hole(22).bounding_box()
    page.mouse.move(start["x"] + 20, start["y"] + 20)
    page.mouse.down()
    page.mouse.move(end["x"] + 60, end["y"] + 60, steps=4)
    page.mouse.move(end["x"] + 12, end["y"] + 12, steps=4)
    page.mouse.up()
    page.wait_for_timeout(400)
    check("marbles: dragging it to a hole jumps too", state(page, "marbles", "G.boards[0].past.map(String).join()") == "24,22", state(page, "marbles", "G.boards[0].past"))
    page.close()


def sudoku(browser):
    page = open_game(browser, "sudoku", width=1200, height=800)
    empty = state(page, "sudoku", "G.boards[0].cells.indexOf(0)")
    answer = state(page, "sudoku", "G.boards[0].answer")
    cell = lambda i: page.locator(f"#game-sudoku [data-cell='{i}']")
    cell(empty).click()
    page.locator("#game-sudoku [data-tool=notes]").click()
    page.locator(f"#game-sudoku .sukeys [data-n='{answer[empty]}']").click()
    check("sudoku: notes are small numbers", cell(empty).locator(".sunotes").count() == 1)
    page.locator("#game-sudoku [data-tool=notes]").click()
    page.locator(f"#game-sudoku .sukeys [data-n='{answer[empty]}']").click()
    check("sudoku: a right number stays", cell(empty).inner_text() == str(answer[empty]) and "10 points" in page.inner_text("#game-sudoku .sotext"))
    other = state(page, "sudoku", "G.boards[0].cells.indexOf(0)")
    cell(other).click()
    page.keyboard.press(str(answer[other] % 9 + 1))
    check("sudoku: a wrong number is marked, from the keyboard too", "wrong" in cell(other).get_attribute("class"))
    page.keyboard.press("Backspace")
    check("sudoku: and can be cleared", cell(other).inner_text() == "")
    page.keyboard.press("ArrowRight")
    check("sudoku: the arrows move", "sel" in cell(other + 1).get_attribute("class"))
    secret = page.evaluate("JSON.stringify(__khelo.ctx('sudoku').table.game.boards[0].answer)")
    check("sudoku: the answer isn't on the page", set(secret) <= set("[0,]"), secret[:60])
    page.evaluate("answer => answer.forEach((n, i) => __khelo.ctx('sudoku').table.act({ a: 'put', i, n }))", answer)
    page.wait_for_selector("#game-sudoku #over:not([hidden])")
    check("sudoku: the last number ends the game", "Solved in" in page.inner_text("#game-sudoku #overText"), page.inner_text("#game-sudoku #overText"))
    page.close()


TABLE = """Object.assign(G.boards[0], { draw: 1, faces: ['H12', 'S13', 'C12', 'S1', 'S2', 'H5', 'D11', ...Array(45).fill('D9')], stock: [7, 8], waste: [], homes: [[], [], [], []], turned: 0, past: [],
  piles: [{ down: [5], up: [0] }, { down: [], up: [1] }, { down: [], up: [2, 6] }, { down: [], up: [] }, { down: [], up: [3] }, { down: [], up: [4] }, { down: [], up: [] }] });"""


def solitaire(browser):
    page = open_game(browser, "solitaire")
    card = lambda slot: page.locator(f"#game-solitaire .so[data-key='{slot}']")
    edit(page, "solitaire", TABLE)
    card(3).click()
    page.wait_for_timeout(350)
    check("solitaire: tapping an ace sends it home", state(page, "solitaire", "G.boards[0].homes.flat().join()") == "3", state(page, "solitaire", "G.boards[0].homes"))
    card(0).click()
    page.wait_for_timeout(350)
    check("solitaire: tapping a queen puts it on the king and turns a card", state(page, "solitaire", "G.boards[0].piles[1].up.join() + '|' + G.boards[0].piles[0].up.join()") == "1,0|5")
    page.locator("#game-solitaire .act", has_text="Undo").click()
    page.wait_for_timeout(350)
    start, king = card(0).bounding_box(), card(1).bounding_box()
    page.mouse.move(start["x"] + 15, start["y"] + 25)
    page.mouse.down()
    page.mouse.move(start["x"] + 25, start["y"] + 60, steps=4)
    check("solitaire: a dragged card follows your finger", abs(card(0).bounding_box()["y"] - start["y"] - 35) < 4, card(0).bounding_box())
    page.mouse.move(king["x"] + 20, king["y"] + 40, steps=5)
    page.mouse.up()
    page.wait_for_timeout(400)
    check("solitaire: and stays where it fits", state(page, "solitaire", "G.boards[0].piles[1].up.join()") == "1,0")
    five = card(5).bounding_box()
    page.mouse.move(five["x"] + 15, five["y"] + 25)
    page.mouse.down()
    page.mouse.move(king["x"] + 20, king["y"] + 60, steps=5)
    page.mouse.up()
    page.wait_for_timeout(400)
    back = card(5).bounding_box()
    check("solitaire: a card that doesn't fit goes back", abs(back["x"] - five["x"]) < 2 and abs(back["y"] - five["y"]) < 2, [five, back])
    page.locator("#game-solitaire .so[data-key='8']").click()
    page.wait_for_timeout(350)
    check("solitaire: tapping the pack gives a card", state(page, "solitaire", "G.boards[0].waste.length") == 1)
    page.evaluate("dispatchEvent(new Event('resize'))")
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(500)
    low = page.evaluate("(() => { const r = document.getElementById('game-solitaire').shadowRoot; const s = r.querySelector('.sostage').getBoundingClientRect(); return Math.max(...[...r.querySelectorAll('.so')].map(c => c.getBoundingClientRect().bottom)) - s.bottom; })()")
    check("solitaire: turned sideways, every card stays on the table", low <= 1, low)
    page.set_viewport_size({"width": 390, "height": 844})
    edit(page, "solitaire", "const order = ['S', 'H', 'D', 'C'].flatMap(s => Array.from({ length: 13 }, (_, k) => s + (k + 1))); Object.assign(G.boards[0], { faces: order, stock: [], waste: [], homes: [[], [], [], []], past: [], piles: [0, 1, 2, 3].map(k => ({ down: [], up: Array.from({ length: 13 }, (_, n) => k * 13 + 12 - n) })).concat([0, 1, 2].map(() => ({ down: [], up: [] }))) });")
    page.locator("#game-solitaire .act", has_text="Send home").click()
    page.wait_for_selector("#game-solitaire #over:not([hidden])")
    check("solitaire: the last cards go home by themselves", "Every card is home" in page.inner_text("#game-solitaire #overText"))
    page.close()


def hangman(browser):
    page = open_game(browser, "hangman")
    page.locator("#game-hangman #newBtn").click()
    page.locator("#game-hangman #askBtns button").first.click()
    page.locator("#game-hangman #countSeg [data-n='1']").click()
    page.locator("#game-hangman #setup .primary").click()
    page.wait_for_timeout(400)
    page.evaluate("__khelo.ctx('hangman').table.act({ a: 'solve', text: __khelo.ctx('hangman').table.whole.word })")
    page.wait_for_function("__khelo.ctx('hangman').table.game.round === 2", timeout=9000)
    for _ in range(7):
        page.evaluate("__khelo.ctx('hangman').table.act({ a: 'solve', text: 'nothing' })")
        page.wait_for_timeout(60)
    page.wait_for_selector("#game-hangman #over:not([hidden])")
    check("hangman alone: it ends with the word you miss", "1 word in a row" in page.inner_text("#game-hangman #overText"), page.inner_text("#game-hangman #overText"))
    page.close()


def queens(browser):
    page = open_game(browser, "queens")
    square = lambda i: page.locator(f"#game-queens .qnboard button:nth-child({i + 1})")
    answer = state(page, "queens", "G.boards[0].answer")
    square(answer[0]).click()
    check("queens: the first tap is a cross", state(page, "queens", f"G.boards[0].marks[{answer[0]}]") == 1)
    square(answer[0]).click()
    check("queens: the second is a queen", square(answer[0]).locator(".body").count() == 1 and "10 points" in page.inner_text("#game-queens .sotext"))
    row = [i for i in range(42, 49) if i not in answer][:4]
    first, last = square(42).bounding_box(), square(45).bounding_box()
    page.mouse.move(first["x"] + 9, first["y"] + 9)
    page.mouse.down()
    page.mouse.move(last["x"] + 20, last["y"] + 9, steps=8)
    page.mouse.up()
    page.wait_for_timeout(200)
    check("queens: sliding crosses out a row of squares", state(page, "queens", "G.boards[0].marks.slice(42, 46).join()") == "1,1,1,1", [row, state(page, "queens", "G.boards[0].marks.slice(42, 46)")])
    page.locator("#game-queens .act", has_text="Clear").click()
    page.evaluate("G => { const t = __khelo.ctx('queens').table; t.act({ a: 'set', i: 0, mark: 2 }); t.act({ a: 'set', i: 1, mark: 2 }); }")
    page.wait_for_timeout(200)
    check("queens: two in each other's way are marked", page.locator("#game-queens .bad").count() == 2)
    secret = page.evaluate("__khelo.ctx('queens').table.game.boards[0].answer.length")
    check("queens: the answer isn't on the page", secret == 0)
    page.locator("#game-queens .act", has_text="Clear").click()
    for i in answer:
        page.evaluate("i => __khelo.ctx('queens').table.act({ a: 'set', i, mark: 2 })", i)
    page.wait_for_selector("#game-queens #over:not([hidden])")
    check("queens: the last queen ends the game", "All 7 queens" in page.inner_text("#game-queens #overText"), page.inner_text("#game-queens #overText"))
    page.close()


def crossword(browser):
    page = open_game(browser, "crossword")
    words = state(page, "crossword", "G.boards[0].words.map(w => ({ squares: w.squares, clue: w.clue, across: w.across, text: w.squares.map(i => G.boards[0].answer[i]).join('') }))")
    cell = lambda i: page.locator(f"#game-crossword [data-i='{i}']")
    key = lambda letter: page.locator(f"#game-crossword [data-letter='{letter}']")
    check("crossword: the first clue is there to start with", words[0]["clue"] in page.inner_text("#game-crossword .cwclue"), page.inner_text("#game-crossword .cwclue"))
    for letter in words[0]["text"]:
        key(letter).click()
    page.wait_for_timeout(200)
    check("crossword: typing a word on the keys fills it in and turns it green", page.locator("#game-crossword .right").count() == len(words[0]["text"]) and "10 points" in page.inner_text("#game-crossword .sotext"))
    page.locator("#game-crossword [data-step='1']").click()
    check("crossword: the arrow goes to the next clue", words[0]["clue"] not in page.inner_text("#game-crossword .cwclue"))
    crossing = next(i for i in words[0]["squares"] if sum(i in w["squares"] for w in words) == 2)
    cell(crossing).click()
    one = page.inner_text("#game-crossword .cwclue")
    cell(crossing).click()
    check("crossword: tapping again changes between across and down", page.inner_text("#game-crossword .cwclue") != one)
    other = next(w for w in words if not set(w["squares"]) & set(words[0]["squares"]))
    cell(other["squares"][0]).click()
    if other["clue"] not in page.inner_text("#game-crossword .cwclue"):
        cell(other["squares"][0]).click()
    for letter in other["text"]:
        page.keyboard.press(letter.lower())
    page.wait_for_timeout(200)
    check("crossword: a real keyboard works too", state(page, "crossword", "G.boards[0].words.filter(w => w.solved).length") == 2)
    third = next(w for w in words if w not in (words[0], other) and any(sum(i in v["squares"] for v in words) == 1 for i in w["squares"]))
    free = next(i for i in third["squares"] if sum(i in v["squares"] for v in words) == 1)
    cell(free).click()
    page.keyboard.press("q")
    page.locator("#game-crossword .act", has_text="Check").click()
    page.wait_for_timeout(200)
    check("crossword: Check marks the wrong letter", "wrong" in cell(free).get_attribute("class"))
    cell(free).click()
    page.locator("#game-crossword [data-tool=help]").click()
    page.wait_for_timeout(200)
    check("crossword: the lamp puts in the right one", cell(free).locator("b").inner_text() == third["text"][third["squares"].index(free)])
    secret = page.evaluate("__khelo.ctx('crossword').table.game.boards[0].answer.join('')")
    check("crossword: the answers aren't on the page", secret == "", secret)
    page.evaluate("words => words.forEach(w => w.squares.forEach((i, k) => __khelo.ctx('crossword').table.act({ a: 'put', i, letter: w.text[k] })))", words)
    page.wait_for_selector("#game-crossword #over:not([hidden])")
    check("crossword: the last word ends the game", "All 8 words" in page.inner_text("#game-crossword #overText"), page.inner_text("#game-crossword #overText"))
    page.close()


def best(browser):
    page = open_game(browser, "marbles")
    message = lambda: page.inner_text("#game-marbles #overText")
    play = lambda jumps: [page.evaluate("([from, to]) => __khelo.ctx('marbles').table.act({ a: 'jump', from, to })", jump) or page.wait_for_timeout(300) for jump in jumps]
    stop = lambda: (page.locator("#game-marbles .act", has_text="Stop").click(), page.locator("#game-marbles #askBtns button").first.click(), page.wait_for_selector("#game-marbles #over:not([hidden])"), page.wait_for_timeout(200))
    play([(10, 24)])
    stop()
    check("best: the first result is kept without fuss", "best" not in message().lower() or "Your best yet" in message(), message())
    page.locator("#game-marbles #rematch").click()
    page.wait_for_timeout(400)
    play([(10, 24), (19, 17)])
    stop()
    check("best: a better one says so", "A new best! It was 10 points" in message(), message())
    page.locator("#game-marbles #rematch").click()
    page.wait_for_timeout(400)
    stop()
    check("best: a worse one shows your best", "Your best is 20 points" in message(), message())
    page.close()


def goes_on(browser):
    page = open_game(browser, "sudoku")
    page.wait_for_timeout(2300)
    page.evaluate("__khelo.ctx('sudoku').table.act({ a: 'note', i: __khelo.ctx('sudoku').table.game.boards[0].cells.indexOf(0), n: 3 })")
    page.wait_for_timeout(100)
    before = page.inner_text("#game-sudoku .soclock")
    page.reload()
    page.wait_for_function("window.__khelo && document.getElementById('splash').hidden && document.getElementById('game-sudoku')?.shadowRoot?.querySelector('.soclock')?.textContent")
    after = page.inner_text("#game-sudoku .soclock")
    check("a game you left goes on, clock and all", before >= "0:02" and before <= after <= "0:09" and state(page, "sudoku", "G.boards[0].notes.flat().length") == 1, [before, after])
    page.close()


def in_turns(browser):
    page = open_game(browser, "marbles", 3)
    check("together: the first player gets ready", "You go first" in page.inner_text("#game-marbles .soready"), page.inner_text("#game-marbles #center"))
    page.locator("#game-marbles .act", has_text="Start").click()
    page.wait_for_timeout(300)
    check("together: a match burns while you play", page.locator("#game-marbles .sotime khelo-match").count() == 1)
    page.locator("#game-marbles .mb[aria-label='Marble 11']").click()
    page.locator("#game-marbles i.to").click()
    page.wait_for_timeout(400)
    page.locator("#game-marbles .act", has_text="Stop").click()
    page.locator("#game-marbles #askBtns button").first.click()
    page.wait_for_timeout(300)
    ready = page.inner_text("#game-marbles .soready")
    check("together: the next player sees what to beat", "Player 2" in ready and "Beat 10" in ready, ready)
    for _ in range(2):
        page.locator("#game-marbles .act", has_text="Start").click()
        page.wait_for_timeout(250)
        page.locator("#game-marbles .act", has_text="Stop").click()
        page.locator("#game-marbles #askBtns button").first.click()
        page.wait_for_timeout(250)
    page.wait_for_selector("#game-marbles #over:not([hidden])")
    check("together: the most points win", "Player 1 wins" in page.inner_text("#game-marbles #overTitle"), page.inner_text("#game-marbles #overTitle"))
    page.close()


SECTIONS = {"mahjong": mahjong, "marbles": marbles, "sudoku": sudoku, "solitaire": solitaire, "queens": queens, "crossword": crossword, "hangman": hangman, "best": best, "goes_on": goes_on, "in_turns": in_turns}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for section in sys.argv[1:] or SECTIONS:
        SECTIONS[section](browser)
    browser.close()
sys.exit(1 if problems else 0)
