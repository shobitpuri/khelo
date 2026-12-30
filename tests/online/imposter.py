"""Imposter on real screens: passing one round, own devices, writing clues, and with a big screen.

imposter.py [part ...]
"""
import sys
from pathlib import Path
from helpers import *

AUDIT = (Path(__file__).parent / "../ui/audit.js").read_text()
SHOTS = Path("/tmp/imposter")
DEVICE = "document.querySelector('.gamehost.device').shadowRoot"
CARD = ".wsecret"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail, flush=True)


def shoot(page, name):
    page.wait_for_timeout(300)
    page.screenshot(path=str(SHOTS / f"{name}.png"))
    issues = page.evaluate(AUDIT)
    check(f"{name} is laid out well", not issues, [f"{i['kind']} {i['el']} {i['other'] or ''} {i['detail']}" for i in issues][:5])


def hold(page, work):
    """What the card says while a finger is on it."""
    box = page.locator(CARD).bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.locator(f"{CARD}.open").wait_for()
    result = work()
    page.mouse.up()
    page.locator(f"{CARD}:not(.open)").wait_for()
    return result


def card_of(page):
    return hold(page, lambda: page.locator(".wsface b").inner_text())


def one_screen(browser):
    page = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True).new_page()
    watch(page, "one screen")
    page.goto(BASE + "/?test#imposter")
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")
    game = page.locator("#game-imposter")
    check("there are no CPU players to pick", game.locator(".kind:visible").count() == 0)
    game.locator("#options summary").click()
    chips = game.locator("[data-rule=kinds]")
    chips.filter(has_text="Animals").click()
    chips.filter(has_text="Jobs").click()
    check("I pick what the words are about", game.locator("[data-rule=kinds][aria-pressed=true]").all_inner_texts() == ["Animals", "Jobs"])
    check("the choice for own devices isn't offered here", game.locator("[data-rule=clues]").count() == 0)
    game.locator("#setupForm button[type=submit]").click()
    state = lambda work: page.evaluate(f"(() => {{ const G = __khelo.ctx('imposter').table.whole; return {work}; }})()")
    page.wait_for_selector(CARD)
    seen = []
    for k in range(4):
        page.wait_for_timeout(150)
        check(f"the card is closed when player {k + 1} gets it", game.locator(f"{CARD}.open").count() == 0)
        seen.append(card_of(page))
        game.locator(".act", has_text="Seen it").click()
    word, thief = state("G.word"), state("G.imposters[0]")
    check("everybody saw the word, except one", seen == ["Imposter" if k == thief else word for k in range(4)], [seen, word])
    page.wait_for_timeout(1800)
    check("then the word is on no screen", word not in game.evaluate("host => host.shadowRoot.querySelector('.gamebody').textContent") and game.locator(CARD).count() == 0)
    page.reload()
    page.wait_for_function("window.__khelo && document.getElementById('splash').hidden && __khelo.ctx('imposter').table.game")
    check("closing Khelo keeps the round", state("G.phase") == "talk" and state("G.word") == word)
    game.locator(".act", has_text="Vote now").click()
    game.locator(".wpick").nth(thief).click()
    game.locator(".wpick", has_text=word).wait_for(timeout=12000)
    check("the caught one picks from eight words", game.locator(".wpick").count() == 8)
    game.locator(".wpick").filter(has_text=re.compile(f"^{re.escape(word)}$")).click()
    game.locator(".act", has_text="Next round").click(timeout=12000)
    check("and gets a point for the right one", state("G.totals")[thief] == 1 and state("G.round") == 2)


def keys(browser):
    page = browser.new_context(viewport={"width": 1366, "height": 768}).new_page()
    watch(page, "keys")
    page.goto(BASE + "/?test#imposter")
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")
    page.locator("#game-imposter #setupForm button[type=submit]").click()
    page.locator(CARD).focus()
    page.keyboard.press("Enter")
    check("Enter opens the card", page.locator(f"{CARD}.open").count() == 1)
    page.keyboard.press("Enter")
    check("and closes it", page.locator(f"{CARD}.open").count() == 0)


def host_room(browser, name, size=(390, 844)):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=size[0] < 900).new_page()
    watch(page, name)
    page.goto(BASE + "/#table")
    page.fill("#phName", name)
    page.click('button.phbtn:text-is("Host")')
    wait_text(page, "You're the host", timeout=20000)
    return page, page.text_content(".phinvite b")


def join(browser, code, name, size=(390, 844)):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=size[0] < 900).new_page()
    watch(page, name)
    page.goto(f"{BASE}/?room={code}")
    page.fill("#phName", name)
    page.click("text=Join and play")
    wait_text(page, "You're in")
    return page


def begin(host, rule="", choice=""):
    tap(host, "Imposter")
    host.wait_for_selector(".phseg.many")
    if rule:
        host.locator(f".phrow:has(b:text-is('{rule}')) + .phseg button:text-is('{choice}')").click()
        host.wait_for_timeout(300)
    host.locator(".phsticky button:not([disabled])").click()


def look_at_cards(pages):
    for page in pages:
        page.wait_for_selector(CARD)
        page.wait_for_function("document.getElementById('splash').hidden")
    cards = [card_of(page) for page in pages]
    check("one of us is the imposter, the others share a word", cards.count("Imposter") == 1 and len(set(cards)) == 2, cards)
    return cards.index("Imposter"), next(card for card in cards if card != "Imposter")


def press(page, text):
    page.locator(".act:visible, .phbtn:visible", has_text=text).first.click()


def pick(page, name):
    page.locator(".wpick:visible").filter(has_text=re.compile(f"^{re.escape(name)}$")).click()


def own(browser):
    asha, code = host_room(browser, "Asha")
    pages = [asha, join(browser, code, "Ravi", (1366, 768)), join(browser, code, "Wilhelmina Wood.", (820, 1180))]
    names = ["Asha", "Ravi", "Wilhelmina Wood."]
    asha.wait_for_selector(".phwho li >> nth=2")
    begin(asha)
    thief, word = look_at_cards(pages)
    shoot(asha, "own-look-phone")
    told = pages[thief].evaluate("document.documentElement.innerHTML") + pages[thief].evaluate(f"{DEVICE}.innerHTML")
    check("the imposter's device doesn't know the word", word not in told)
    for page in pages:
        press(page, "I know it")
    for page in pages:
        page.wait_for_function(f"{DEVICE}.querySelector('.act')?.textContent.includes('ready to vote')")
    asha.wait_for_timeout(1700)
    shoot(asha, "own-talk-phone")
    shoot(pages[1], "own-talk-laptop")
    press(asha, "ready to vote")
    pages[1].wait_for_timeout(300)
    check("one isn't enough to start the vote", pages[1].locator(".wpick").count() == 0)
    press(pages[1], "ready to vote")
    for page in pages:
        page.wait_for_selector(".wpick")
    pages[2].wait_for_timeout(1700)
    shoot(pages[2], "own-vote-tablet")
    check("nobody can vote for themselves", [page.locator(".wpick").count() for page in pages] == [2, 2, 2])
    for k, page in enumerate(pages):
        pick(page, names[thief] if k != thief else names[(k + 1) % 3])
    pages[thief].locator(".wpick", has_text=word).wait_for(timeout=12000)
    shoot(pages[thief], "own-guess")
    other = pages[(thief + 1) % 3]
    check("the others see the words, but can't pick", other.locator(".wpick").count() == 0 and other.locator(".imwords li").count() == 8)
    pages[thief].locator(".wpick").filter(has_not_text=word).first.click()
    for page in pages:
        page.wait_for_function("word => document.querySelector('.gamehost.device').shadowRoot.querySelector('.imword')?.textContent.includes(word)", arg=word, timeout=12000)
    asha.wait_for_timeout(1700)
    shoot(asha, "own-result-phone")
    shoot(pages[1], "own-result-laptop")
    press(pages[1], "Next round")
    asha.wait_for_function(f"{DEVICE}.querySelector('.imround').textContent.includes('Round 2')")
    check("anybody starts the next round", True)


def typed(browser):
    asha, code = host_room(browser, "Asha")
    pages = [asha, join(browser, code, "Ravi"), join(browser, code, "Meera", (1366, 768))]
    names = ["Asha", "Ravi", "Meera"]
    asha.wait_for_selector(".phwho li >> nth=2")
    begin(asha, "Clues", "Write them")
    look_at_cards(pages)
    for page in pages:
        press(page, "I know it")
    asha.wait_for_timeout(1800)
    writes = f"!!{DEVICE}.querySelector('.winput')"
    for k in range(6):
        asha.wait_for_function(f"n => {DEVICE}.querySelectorAll('.imclues li').length === n", arg=k)
        asha.wait_for_timeout(250)
        turn = [page.evaluate(writes) for page in pages]
        if turn.count(True) != 1:
            check("only one writes at a time", False, turn)
            return
        page = pages[turn.index(True)]
        if k == 4:
            shoot(page, "typed-clues")
        page.locator(".winput").fill(f"clue {k}")
        page.keyboard.press("Enter")
    for page in pages:
        page.wait_for_selector(".wpick", timeout=8000)
    check("after two clues each comes the vote", True)


def frame_of(tv):
    return next(f for f in tv.frames if "frame" in f.url)


def big(browser):
    tv, code = open_tv(browser)
    tv.set_viewport_size({"width": 1600, "height": 900})
    names = ["Asha", "Ravi", "Meera", "Wilhelmina Wood.", "Dada"]
    pages = []
    for name in names:
        pages.append(open_phone(browser, code, name))
        wait_text(pages[-1], "You're the host" if len(pages) == 1 else "You're in")
    begin(pages[0], "Imposters", "2")
    for page in pages:
        page.wait_for_selector(CARD)
        page.wait_for_function("document.getElementById('splash').hidden")
        page.wait_for_timeout(300)
    cards = [card_of(page) for page in pages]
    word = next(card for card in cards if card != "Imposter")
    check("with five players there can be two imposters", cards.count("Imposter") == 2, cards)
    frame = frame_of(tv)
    shown = "[...document.querySelectorAll('.gamehost')].find(host => !host.hidden).shadowRoot"
    frame.wait_for_function(f"{shown}.querySelector('.im')")
    check("the big screen doesn't know the word", word not in frame.evaluate(f"{shown}.innerHTML"))
    shoot(pages[0], "big-remote-look")
    tv.wait_for_timeout(500)
    tv.screenshot(path=str(SHOTS / "tv-look.png"))
    for page in pages:
        press(page, "I know it")
    frame.wait_for_function(f"{shown}.querySelector('[data-phase=talk]')")
    tv.wait_for_timeout(1900)
    tv.screenshot(path=str(SHOTS / "tv-talk.png"))
    shoot(pages[1], "big-remote-talk")
    for page in pages[:3]:
        press(page, "ready to vote")
    for page in pages:
        page.wait_for_selector(".wpick")
    shoot(pages[2], "big-remote-vote")
    thief = cards.index("Imposter")
    for k, page in enumerate(pages):
        pick(page, names[thief] if k != thief else names[(k + 1) % 5])
    frame.wait_for_function(f"{shown}.querySelector('[data-phase=guess]')", timeout=12000)
    tv.wait_for_timeout(1900)
    tv.screenshot(path=str(SHOTS / "tv-guess.png"))
    issues = frame.evaluate(AUDIT)
    check("the big screen is laid out well", not issues, [f"{i['kind']} {i['el']} {i['other'] or ''} {i['detail']}" for i in issues][:5])
    shoot(pages[thief], "big-remote-guess")
    pages[thief].locator(".wpick").first.click()
    frame.wait_for_function(f"{shown}.querySelector('[data-phase=result]')", timeout=12000)
    tv.wait_for_timeout(1900)
    tv.screenshot(path=str(SHOTS / "tv-result.png"))
    check("at the end both imposters show", frame.evaluate(f"{shown}.querySelectorAll('.imfound .immask').length") == 2)


def many(browser):
    """Twelve on one screen: every step, on the smallest phone and a low laptop."""
    for size in ((360, 640), (844, 390), (1280, 585), (2560, 1440)):
        page = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=size[0] < 900).new_page()
        watch(page, "many")
        page.goto(BASE + "/?test#imposter")
        page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")
        game = page.locator("#game-imposter")
        game.locator("#countBox [data-n='12']").click()
        game.locator("#setupForm button[type=submit]").click()
        label = f"twelve-{size[0]}"
        page.wait_for_selector(CARD)
        shoot(page, f"{label}-look")
        for _ in range(12):
            game.locator(".act", has_text="Seen it").click()
        page.wait_for_timeout(1800)
        shoot(page, f"{label}-talk")
        game.locator(".act", has_text="Vote now").click()
        page.wait_for_timeout(1800)
        shoot(page, f"{label}-vote")
        page.evaluate("(() => { const { table } = __khelo.ctx('imposter'); table.act({ a: 'vote', target: table.whole.imposters[0] }); })()")
        page.wait_for_timeout(4300)
        shoot(page, f"{label}-guess")
        page.evaluate("__khelo.ctx('imposter').table.edit(G => { G.everybody = true; G.phase = 'result'; G.imposters = G.players.map((_, k) => k); G.gained = G.players.map(() => 0); })")
        shoot(page, f"{label}-everybody")
        page.close()


SECTIONS = {"one_screen": one_screen, "keys": keys, "own": own, "typed": typed, "big": big, "many": many}

SHOTS.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    chrome = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for name in sys.argv[1:] or SECTIONS:
        SECTIONS[name](chrome)
    chrome.close()
sys.exit(1 if problems else 0)
