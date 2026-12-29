"""A room without a big screen shows the real game on every device, and every device moves together."""
import json
import sys
from helpers import *

LONG_WORDS = """
  const { center, keep } = { center: root.querySelector('.center'), keep: root.querySelector('.hmword') };
  const edge = center.getBoundingClientRect();
  const tile = '<i></i>';
  return words.filter(word => {
    keep.style.setProperty('--n', word.length);
    keep.innerHTML = [...word].map(letter => (letter === ' ' ? '<i class="gap"></i>' : tile)).join('');
    const body = root.querySelector('.hmbody').getBoundingClientRect();
    return body.bottom > edge.bottom || body.left < edge.left || body.right > edge.right;
  });"""
SIZES = [(360, 640), (390, 844), (844, 390), (768, 1024), (1024, 768), (1280, 585), (1536, 730), (1440, 900), (2000, 1020), (2560, 1440)]
LOG = """
window.steps = [];
window.follow = (attribute = 'aria-label') => {
  const root = document.querySelector('.gamehost.device').shadowRoot;
  new MutationObserver(list => list.forEach(m => {
    const now = m.target.getAttribute(attribute);
    if (now !== m.oldValue) window.steps.push([now, Math.round(performance.now())]);
  })).observe(root.getElementById('tokens'), { subtree: true, attributes: true, attributeFilter: [attribute], attributeOldValue: true });
};
"""
failures = []


def check(name, ok, detail=""):
    if not ok:
        failures.append(name)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"), flush=True)


def in_game(page, body):
    return page.evaluate(f"(() => {{ const root = document.querySelector('.gamehost.device').shadowRoot; {body} }})()")


WRONG_CLOCK = "const now = Date.now.bind(Date); Date.now = () => now() + 300000;"


def open_room(browser, script="", clock_off=False):
    host = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    watch(host, "host")
    host.set_default_timeout(9000)
    host.add_init_script(script + LOG)
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    code = host.text_content(".phinvite b")
    check("a room code can never spell a word", not set(code) & set("AEIOUY"), code)
    guest = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
    watch(guest, "guest")
    guest.set_default_timeout(9000)
    guest.frames_in = []
    guest.on("websocket", lambda ws: ws.on("framereceived", lambda f: guest.frames_in.append(f if isinstance(f, str) else str(f))))
    guest.add_init_script(LOG + (WRONG_CLOCK if clock_off else ""))
    guest.goto(f"{BASE}/?room={code}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    wait_text(guest, "You're in")
    return host, guest


def start(host, guest, title, without=""):
    tap(host, title)
    if without:
        host.locator(f".phswitch[aria-label='{without}'][aria-pressed=true]").click()
        host.wait_for_timeout(400)
    tap(host, "Start " + title)
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
        page.wait_for_timeout(500)


def fits(page, title, board, tall=0.8):
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(150)
        state = in_game(page, f"""
          const moving = e => (e.closest('button') || e).getAnimations().length;
          const out = [...root.querySelectorAll('.gamebody *')].filter(e => !e.closest('.overlay, .confetti, .toast, svg, .cube, .pawn') && e.checkVisibility({{ checkVisibilityCSS: true }})).filter(e => {{
            const r = e.getBoundingClientRect();
            return !moving(e) && r.width > 1 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight - 40);
          }}).map(e => e.id || e.className).slice(0, 4);
          const cut = [...root.querySelectorAll('.pname, #stext, .seat b')].filter(e => e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')).map(e => e.textContent);
          const parts = [...root.querySelectorAll('.bar, .player, .seat, .dock, .panel, {board}')].filter(e => e.checkVisibility()).map(e => [e.id || e.className, e.getBoundingClientRect()]);
          const over = [];
          parts.forEach(([a, p], i) => parts.slice(i + 1).forEach(([b, q]) => {{
            if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) over.push(`${{a}} over ${{b}}`);
          }}));
          const spill = [...root.querySelectorAll('.center, .panel, .seat, .player, .dock')].filter(e => e.checkVisibility()).flatMap(box => {{
            const edge = box.getBoundingClientRect();
            return [...box.querySelectorAll('*')].filter(e => e.checkVisibility() && !e.closest('svg, khelo-match, .crd, .cube, .stamped, .tag, .badge, .npscroll')).filter(e => {{
              const r = e.getBoundingClientRect();
              return !moving(e) && r.width > 1 && (r.left < edge.left - 2 || r.right > edge.right + 2 || r.top < edge.top - 8 || r.bottom > edge.bottom + 2);
            }}).map(e => `${{e.className || e.tagName}} out of ${{box.className}}`);
          }}).slice(0, 3);
          const thin = [...root.querySelectorAll('.ticket, .hand, .wform, .wkeys, .ttt, .wdots')].filter(e => e.checkVisibility() && e.getBoundingClientRect().width < 120).map(e => e.className);
          const nameless = [...root.querySelectorAll('.pname')].filter(e => e.checkVisibility() && !e.textContent).length;
          const size = root.querySelector('{board}').getBoundingClientRect();
          return {{ out, cut, over: over.slice(0, 3), spill, thin, nameless, board: size.height / innerHeight, share: size.width / Math.min(innerWidth, innerHeight) }};""")
        wide = width / height >= 1.3 and height >= 700
        check(f"{title}: everything fits at {width}x{height}", not state["out"] and not state["cut"] and not state["over"] and not state["spill"] and not state["thin"] and not state["nameless"] and state["share"] >= 0.6 and (not wide or state["board"] >= tall), state)


def together(host, guest):
    host.click("[data-react='0']")
    for page, who in ((host, "sender"), (guest, "other device")):
        page.wait_for_selector("#deviceFloat small", timeout=3000)
        check(f"a reaction shows on the {who} with the sender's name", page.text_content("#deviceFloat small") == "Asha")


def ludo(browser):
    host, guest = open_room(browser)
    start(host, guest, "Ludo")
    for page, who in ((host, "host"), (guest, "guest")):
        check(f"Ludo: the {who} plays on the real board, with no second die", page.locator(".gamehost.device #die").count() == 1 and page.locator(".wdice, .wtoken").count() == 0)
        page.evaluate("follow()")
    check("Ludo: only the player whose turn it is can roll", in_game(host, "return !root.getElementById('die').disabled;") and in_game(guest, "return root.getElementById('die').disabled;"))
    host.locator("#die").click(force=True)
    host.evaluate(CPUS)
    guest.wait_for_function("steps.length > 12", timeout=100000)
    guest.wait_for_timeout(1200)
    seen = [page.evaluate("steps") for page in (host, guest)]
    walked = min(len(steps) for steps in seen) - 2
    check(f"Ludo: every device shows every square of every walk ({walked} steps)", [s[0] for s in seen[0][:walked]] == [s[0] for s in seen[1][:walked]], [seen[0][:6], seen[1][:6]])
    spent = [steps[walked - 1][1] - steps[0][1] for steps in seen]
    check("Ludo: and takes the same time over it", abs(spent[0] - spent[1]) < 300, spent)
    together(host, guest)
    fits(guest, "Ludo", ".board")
    guest.set_viewport_size({"width": 1440, "height": 900})
    check("Ludo: only the host can start a new game", in_game(host, "return root.getElementById('newBtn').checkVisibility();") and not in_game(guest, "return root.getElementById('newBtn').checkVisibility();"))
    host.locator("#newBtn").click()
    host.locator("#phoneSheet button", has_text="Back to the lobby").click()
    host.locator("#phoneSheet button", has_text="End game").click()
    for page in (host, guest):
        page.wait_for_selector("#device", state="hidden")
    check("Ludo: back to the lobby takes everyone along", "You're the host" in host.inner_text("#phoneMain") and "You're in" in guest.inner_text("#phoneMain"))


def snakes(browser):
    host, guest = open_room(browser)
    start(host, guest, "Snakes & Ladders", without="Roll a 6 to start")
    for page in (host, guest):
        page.evaluate("follow('style')")
    host.locator("#die").click(force=True)
    host.evaluate(CPUS)
    for page in (host, guest):
        page.wait_for_function("steps.length >= 12", timeout=30000)
    seen = [[step[0] for step in page.evaluate("steps")][:12] for page in (host, guest)]
    check("Snakes & Ladders: every device shows the same walks", seen[0] == seen[1], seen)
    fits(guest, "Snakes & Ladders", ".board")


def connect4(browser):
    host, guest = open_room(browser)
    start(host, guest, "Connect 4")
    chips = "return [...root.querySelectorAll('.slot')].map(s => (s.querySelector('.chip') || { className: '-' }).className[5] || '.').join('');"
    guest.locator(".slot[data-c='2']").first.click()
    guest.wait_for_timeout(300)
    check("Connect 4: nothing drops when it isn't your turn", "r" not in in_game(guest, chips) and "y" not in in_game(guest, chips))
    for page, column in ((host, 3), (guest, 4), (host, 3)):
        page.locator(f".slot[data-c='{column}']").first.click()
        page.wait_for_timeout(700)
    check("Connect 4: discs land on every device", in_game(host, chips) == in_game(guest, chips) and in_game(guest, chips).count("r") == 2 and in_game(guest, chips).count("y") == 1, (in_game(host, chips), in_game(guest, chips)))
    sizes = in_game(guest, "const w = s => root.querySelector(s).getBoundingClientRect().width; return [w('.slot .chip'), w('.slot')];")
    check("Connect 4: a disc fills its hole", sizes[0] > sizes[1] * 0.75, sizes)
    fits(guest, "Connect 4", ".c4board")


def chess(browser):
    host, guest = open_room(browser)
    tap(host, "Chess")
    host.locator(".phseg button", has_text="5 min").first.click()
    host.wait_for_timeout(500)
    start(host, guest, "Chess")
    tap_square = lambda page, sq: page.locator(f".cell[data-sq='{sq}']").click()
    tap_square(host, 52)
    host.wait_for_timeout(1300)
    check("Chess: a picked piece stays picked while the clock runs", in_game(host, "return root.querySelectorAll('.cell.sel').length;") == 1)
    tap_square(host, 36)
    guest.wait_for_function("document.querySelector('.gamehost.device').shadowRoot.querySelector(\".cell[data-sq='36'] .pc.w\")", timeout=4000)
    check("Chess: a move shows on every device", True)
    check("Chess: Black sits at the bottom of their own board", in_game(guest, "return root.querySelector('.cell').dataset.sq;") == "63")
    guest.locator("#drawBtn").click()
    host.locator("#ask button", has_text="Accept").click()
    for page in (host, guest):
        page.wait_for_selector("#over:not([hidden])", timeout=5000)
    check("Chess: a draw is offered, accepted and shown to both", "Draw" in guest.inner_text("#overTitle"), guest.inner_text("#overTitle"))
    guest.locator("#seeBoard").click()
    fits(guest, "Chess", ".cboard")


def partychess(browser):
    host, guest = open_room(browser)
    start(host, guest, "Party Chess")
    mover = next(page for page in (host, guest) if in_game(page, "return !root.getElementById('resignBtn').disabled;"))
    pawns = mover.locator(".cell", has=mover.locator(".pc"))
    before = in_game(guest, "return root.getElementById('pboard').textContent.length + root.querySelectorAll('.cell.last').length;")
    for i in range(pawns.count()):
        pawns.nth(i).click()
        if mover.locator(".cell.dot").count():
            mover.locator(".cell.dot").first.click()
            break
    for page in (host, guest):
        page.wait_for_function("document.querySelector('.gamehost.device').shadowRoot.querySelectorAll('.cell.last').length >= 2", timeout=4000)
    check("Party Chess: a move shows on every device", before == 0)
    fits(guest, "Party Chess", ".pboard")


def checkers(browser):
    host, guest = open_room(browser)
    start(host, guest, "Chinese Checkers")
    places = "return [...root.querySelectorAll('.marble')].map(m => m.dataset.i + m.getAttribute('fill')).sort().join();"
    before = in_game(guest, places)
    mine = host.locator("#star .marble[stroke-width='.17']")
    for i in range(mine.count()):
        mine.nth(i).dispatch_event("click")
        if host.locator("#star .target").count():
            host.locator("#star .target").first.dispatch_event("click")
            break
    guest.wait_for_timeout(1500)
    check("Chinese Checkers: a move shows on every device", in_game(guest, places) != before and in_game(guest, places) == in_game(host, places))
    check("Chinese Checkers: everyone's own marbles are at the bottom", in_game(host, "return root.getElementById('star').style.transform;") != in_game(guest, "return root.getElementById('star').style.transform;"))
    fits(guest, "Chinese Checkers", "#star")


def wordtiles(browser):
    host, guest = open_room(browser)
    start(host, guest, "Word Tiles")
    rack = "return [...root.querySelectorAll('.rtile')].map(t => t.textContent);"
    check("Word Tiles: everyone sees their own seven tiles, on any turn", len(in_game(host, rack)) == 7 and len(in_game(guest, rack)) == 7)
    theirs = guest.evaluate(SEEN)
    letters = json.dumps(host.evaluate(SEEN)["players"][0]["rack"], separators=(",", ":"))
    hidden = [*theirs["players"][0]["rack"], *theirs["bag"]]
    check("Word Tiles: nobody is sent another rack or the bag", not any(hidden) and letters not in "".join(guest.frames_in), hidden)
    host.locator("#shuffleBtn").click()
    host.locator("#passBtn").click()
    guest.wait_for_function("document.querySelector('.gamehost.device').shadowRoot.querySelectorAll('.player.on')[0].textContent.includes('Ravi')", timeout=4000)
    check("Word Tiles: passing moves the turn on every device", in_game(guest, "return !root.getElementById('passBtn').disabled;"))
    fits(guest, "Word Tiles", ".wboard")


def business(browser):
    host, guest = open_room(browser)
    start(host, guest, "Business")
    spots = "return [...root.querySelectorAll('.tok')].map(t => t.style.left + t.style.top).join();"
    check("Business: only the player whose turn it is gets buttons", in_game(host, "return !!root.querySelector('[data-act=roll]');") and not in_game(guest, "return !!root.querySelector('.act');"))
    before = in_game(guest, spots)
    host.locator("[data-act=roll]").click()
    guest.wait_for_timeout(3600)
    check("Business: the walk shows on every device", in_game(guest, spots) != before and in_game(guest, spots) == in_game(host, spots))
    small = in_game(guest, "return [...root.querySelectorAll('.gamebody *')].filter(e => !e.closest('.overlay, svg') && e.checkVisibility() && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11).map(e => e.textContent).slice(0, 3);")
    check("Business: no text is under 11 px", not small, small)
    guest.locator("[data-pi='0']").click()
    check("Business: anyone can look at anyone's cities", "Asha" in guest.inner_text("#portTitle"))
    guest.locator("#closePort").click()
    fits(guest, "Business", ".bboard")


def clash(browser):
    host, guest = open_room(browser)
    start(host, guest, "Colour Clash")
    hand = "return [...root.querySelectorAll('.hand [data-id]')].map(e => e.dataset.id);"
    top = "return root.querySelector('.top [data-id]').dataset.id;"
    mine, theirs = in_game(host, hand), in_game(guest, hand)
    check("Colour Clash: everyone sees their own seven cards", len(mine) == 7 and len(theirs) == 7, (mine, theirs))
    leaked = [card for card in mine if f'"{card}"' in "".join(guest.frames_in)]
    check("Colour Clash: nobody is ever sent another player's cards", not leaked, leaked)
    check("Colour Clash: no second table or remote", host.locator(".phtable, .phhand").count() == 0)
    playable = host.locator(".hand button:not(.dim)")
    if playable.count():
        playable.first.click()
        if host.locator(".panel .act:not(.alt)").count():
            host.locator(".panel .act:not(.alt)").first.click()
    else:
        host.locator(".panel .act", has_text="Draw").click()
    host.wait_for_timeout(700)
    check("Colour Clash: a move shows on every device", in_game(host, top) == in_game(guest, top) and in_game(host, "return root.getElementById('stext').textContent;") == in_game(guest, "return root.getElementById('stext').textContent;"))
    fits(guest, "Colour Clash", ".center", tall=0.35)
    host.close()
    guest.wait_for_function("() => !document.querySelector('.gamehost.device').classList.contains('guest')", timeout=9000)
    check("Colour Clash: losing the host doesn't stop the game, the next player leads", in_game(guest, hand) != [])


TITLES = {"bluff": "Bluff", "donkey": "Donkey", "seep": "Seep", "teendopaanch": "Teen Do Paanch", "teenpatti": "Teen Patti", "poker": "Poker", "tambola": "Tambola", "rmcs": "Raja Mantri Chor Sipahi", "npat": "Name Place Animal Thing", "tictactoe": "Tic Tac Toe", "dots": "Dots and Boxes", "hangman": "Hangman", "atlas": "Atlas"}
WHOLE = {"tictactoe", "dots"}


SEEN = "async () => (await import('/online/phone.js')).phone.state.game.view"


def told_too_much(game, host, guest):
    """What the guest was sent, but only the host's player knows, or nobody does yet."""
    mine, theirs = host.evaluate(SEEN), guest.evaluate(SEEN)
    sent = "".join(guest.frames_in)
    if game == "tambola":
        return [n for n in theirs["bag"] if n]
    if game == "hangman":
        return [letter for letter in theirs["word"] if letter.isalpha()]
    if game == "rmcs":
        return [role for role in theirs["roles"] if role >= 0][1:]
    return [card for card in mine["hands"][0] if card and f'"{card}"' in sent] if "hands" in mine else []


def words_fit(page):
    words = ["PRESSURE COOKER", "WASHING MACHINE", "CUSTARD APPLE", "RHINOCEROS", "GOA"]
    for width, height in ((667, 375), (740, 360), (844, 390), (360, 640), (390, 844)):
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(200)
        out = in_game(page, f"const words = {json.dumps(words)};" + LONG_WORDS)
        keys = in_game(page, "return Math.min(...[...root.querySelectorAll('.wkey')].map(key => key.offsetWidth));")
        check(f"Hangman: long words and wide keys fit at {width}x{height}", not out and keys >= 24, [out, keys])


def kit_game(browser, game):
    title = TITLES[game]
    host, guest = open_room(browser, clock_off=game in ("atlas", "bluff", "npat"))
    start(host, guest, title)
    leaked = told_too_much(game, host, guest)
    check(f"{title}: secrets stay with their owner", not leaked, leaked)
    if game == "npat":
        host.locator(".winput").first.fill(host.evaluate(SEEN)["letter"] + "wertyname")
        host.wait_for_timeout(800)
        check(f"{title}: answers stay hidden while everyone writes", "wertyname" not in "".join(guest.frames_in) and "1 of" in in_game(guest, "return root.querySelector('.seat small').textContent;"))
    if game in ("atlas", "npat"):
        left = [in_game(page, "return +root.querySelector('khelo-match').getAttribute('left');") for page in (host, guest)]
        check(f"{title}: a device with the wrong time still shows the right timer", abs(left[0] - left[1]) < 3 and left[1] > 0, left)
    if game in WHOLE:
        tappable = "return root.querySelectorAll('.sq.open, .dhit').length;"
        check(f"{title}: you can tap the board only on your turn", in_game(host, tappable) > 0 and in_game(guest, tappable) == 0)
        host.locator(".sq.open, .dhit").first.dispatch_event("click")
        guest.wait_for_function("(() => { const r = document.querySelector('.gamehost.device').shadowRoot; return r.querySelector('.sq .mark, .dline'); })()", timeout=5000)
        check(f"{title}: a tap shows on every device", True)
    fits(guest, title, ".center", tall=0.75 if game in WHOLE else 0.33)
    if game == "hangman":
        words_fit(guest)


def full_table(browser):
    seed = """() => {
      const saved = JSON.parse(localStorage.getItem('clash-v1'));
      saved.game.hands[0].push(...saved.game.deck.splice(0, 12), 'KF.900');
      localStorage.setItem('clash-v1', JSON.stringify(saved));
    }"""
    page = browser.new_context(viewport={"width": 360, "height": 592}, is_mobile=True, has_touch=True).new_page()
    watch(page, "full table")
    page.goto(BASE + "/#clash")
    page.wait_for_function("document.getElementById('splash').hidden")
    page.locator("#countSeg [data-n='8']").click()
    page.locator("#startBtn").click()
    page.wait_for_timeout(400)
    page.evaluate(seed)
    page.reload()
    page.wait_for_selector(".hand button")
    page.wait_for_timeout(700)
    measure = """() => {
      const root = document.getElementById('game-clash').shadowRoot;
      const box = s => root.querySelector(s).getBoundingClientRect();
      const reach = [...root.querySelectorAll('.hand button')].map(b => { const r = b.getBoundingClientRect(); return b.contains(root.elementFromPoint(r.left + 8, r.top + 12)); });
      return { cards: reach.length, reach: reach.every(Boolean), pile: box('.pile').top >= box('.center').top + 20 && box('.pile').bottom <= box('.center').bottom, apart: box('.seats').bottom <= box('.center').top + 1 && box('.center').bottom <= box('.panel').top + 1, fits: box('.panel').bottom <= innerHeight };
    }"""
    state = page.evaluate(measure)
    check("Colour Clash: 8 players and 20 cards fit the smallest phone", state["cards"] == 20 and all(state.values()), state)
    page.locator(".hand button", has=page.locator("[data-id^=KF]")).last.click()
    page.wait_for_timeout(300)
    state = page.evaluate(measure)
    check("Colour Clash: and still fit while choosing a colour", page.locator(".act.paint").count() == 4 and all(state.values()), state)


GAMES = {"ludo": ludo, "snakes": snakes, "connect4": connect4, "chess": chess, "partychess": partychess, "checkers": checkers, "wordtiles": wordtiles, "business": business, "clash": clash, "full": full_table}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for game in sys.argv[1:] or [*GAMES, *TITLES]:
        if game in GAMES:
            GAMES[game](browser)
        else:
            kit_game(browser, game)
    browser.close()
sys.exit(1 if failures or errors else 0)
