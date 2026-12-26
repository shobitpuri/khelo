"""Real devices through a bad network: my taps, everyone else's screens, silent cuts, and big picture."""
import subprocess
import sys
import urllib.request
from helpers import *

ONE_WAY = int(os.environ.get("ONE_WAY", "45"))
PORT = int(os.environ.get("NET_PORT", str(20000 + os.getpid() % 20000)))
NET = f"http://127.0.0.1:{PORT}"
PICTURES = os.environ.get("PICTURES", "")
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail, flush=True)


def order(path):
    urllib.request.urlopen(f"http://127.0.0.1:{PORT + 1000}{path}").read()


def picture(page, name):
    if PICTURES:
        page.screenshot(path=f"{PICTURES}/{name}.png")


WATCH = """() => {
  const start = AudioBufferSourceNode.prototype.start;
  window.heard = [];
  AudioBufferSourceNode.prototype.start = function (...args) { heard.push(Date.now()); return start.apply(this, args); };
}"""


def device(browser, name, size=(390, 844)):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=size[0] < 700, service_workers="block").new_page()
    watch(page, name)
    page.on("crash", lambda *_: errors.append(f"{name}: page crashed"))
    page.add_init_script(f"({WATCH})(); localStorage.setItem('khelo-cpu-speed', 'fast');")
    return page


def host_a_room(browser, name="Asha"):
    page = device(browser, name)
    page.goto(NET + "/#table")
    page.fill("#phName", name)
    page.click('button.phbtn:text-is("Host")')
    wait_text(page, "You're the host", timeout=20000)
    return page, page.text_content(".phinvite b")


def join(browser, code, name="Ravi"):
    page = device(browser, name)
    page.goto(f"{NET}/?room={code}")
    page.fill("#phName", name)
    page.click("text=Join and play")
    page.wait_for_function("() => /You're (in|the host)/.test(document.body.innerText)", timeout=20000)
    return page


def big_screen(browser, size=(1600, 900)):
    page = device(browser, "tv", size)
    page.goto(NET + "/#big")
    page.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)", timeout=20000)
    return page, page.text_content("#tvCode")


MARK = """([selector, area, frame]) => {
  const doc = frame ? document.querySelector('.tvframe').contentDocument : document;
  const host = doc.querySelector('.gamehost' + (frame ? '' : '.device'));
  const root = host ? host.shadowRoot : document.getElementById('phoneMain');
  window.changed = 0;
  if (window.marker) window.marker.disconnect();
  window.marker = new MutationObserver(() => { window.changed = window.changed || Date.now(); });
  window.marker.observe(root.querySelector(area), { subtree: true, childList: true, attributes: true, characterData: true });
  window.tapped = 0;
  if (!selector) return;
  const target = [...root.querySelectorAll(selector)].at(-1);
  window.tapped = Date.now();
  target.click();
}"""


def median(values):
    return sorted(values)[len(values) // 2]


def times(tapper, others, selector, area, other_area=None):
    """How long until something moves: on my screen, and on every other one."""
    for page, framed in others:
        page.evaluate(MARK, [None, other_area or area, framed])
    tapper.evaluate(MARK, [selector, area, False])
    tapped = tapper.evaluate("tapped")
    waits = []
    for page, _ in [(tapper, False), *others]:
        page.wait_for_function("changed", timeout=9000)
        waits.append(page.evaluate("changed") - tapped)
    return waits


def connect4_hosted(browser):
    host, code = host_a_room(browser)
    guest = join(browser, code)
    tap(host, "Connect 4")
    tap(host, "Start Connect 4")
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device .slot", timeout=20000)
        page.wait_for_function("document.getElementById('splash').hidden")
    mine, theirs = [], []
    status = "() => document.querySelector('.gamehost.device').shadowRoot.getElementById('stext').textContent"
    for i, column in enumerate([3, 3, 2, 4, 5, 1, 0, 6]):
        me, other = (guest, host) if i % 2 else (host, guest)
        me.wait_for_function(f"() => ({status})().startsWith('{'Ravi' if i % 2 else 'Asha'}')", timeout=9000)
        me.wait_for_timeout(120)
        a, b = times(me, [(other, False)], f".slot[data-c='{column}']", ".gamebody")
        mine.append(a)
        theirs.append(b)
    check(f"Connect 4 hosted: my chip falls at once ({median(mine)} ms)", max(mine) < 60, mine)
    check(f"Connect 4 hosted: the other screen {median(theirs)} ms later", median(theirs) < ONE_WAY * 2 * 1.4 + 60, theirs)
    order("/cut")
    host.wait_for_timeout(200)
    host.locator(".gamehost.device .slot[data-c='6']").first.click(force=True)
    chips = "n => document.querySelector('.gamehost.device').shadowRoot.querySelectorAll('.slot .chip').length === n"
    started = time.time()
    guest.wait_for_function(chips, arg=9, timeout=12000)
    check(f"Connect 4 hosted: a move made on a dead line still arrives ({time.time() - started:.1f} s)", time.time() - started < 4)
    picture(host, "c4-host")
    picture(guest, "c4-guest")
    host.context.close()
    guest.context.close()


def connect4_big(browser):
    tv, code = big_screen(browser)
    asha, ravi = join(browser, code, "Asha"), None
    wait_text(asha, "You're the host")
    ravi = join(browser, code, "Ravi")
    tap(asha, "Connect 4")
    tap(asha, "Start Connect 4")
    asha.wait_for_selector(".wcolumns", timeout=20000)
    tv.wait_for_function("document.querySelector('.tvframe').contentDocument.querySelector('.gamehost')?.shadowRoot.querySelector('.slot')", timeout=20000)
    mine, screen = [], []
    for i, column in enumerate([3, 3, 2, 4, 5, 1]):
        me = ravi if i % 2 else asha
        me.wait_for_selector(".wcolumns.live", timeout=9000)
        me.wait_for_timeout(100)
        a, b = times(me, [(tv, True)], f".wcolumns .wcol[data-c='{column}']", "#phTop", "#c4board")
        mine.append(a)
        screen.append(b)
    check(f"Connect 4 big picture: my device answers at once ({median(mine)} ms)", max(mine) < 60, mine)
    check(f"Connect 4 big picture: the big screen {median(screen)} ms later", median(screen) < ONE_WAY * 2 * 1.4 + 60, screen)
    picture(tv, "c4-tv")
    picture(asha, "c4-remote")
    tv.context.close()
    asha.wait_for_selector(".gamehost.device .slot", timeout=15000)
    check("Connect 4 big picture: when the big screen goes away, everyone gets the full game", asha.locator(".gamehost.device .slot .chip").count() == 6)
    asha.context.close()
    ravi.context.close()


def ready_to_roll(page):
    return page.evaluate("() => { const root = document.querySelector('.gamehost.device').shadowRoot; return !root.getElementById('die').disabled; }")


def ludo_hosted(browser):
    host, code = host_a_room(browser)
    guest = join(browser, code)
    tap(host, "Ludo")
    host.locator(".phstep button", has_text="+").click()
    tap(host, "Start Ludo")
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device #die", timeout=20000)
        page.wait_for_function("document.getElementById('splash').hidden")
    mine, theirs = [], []
    ends = time.time() + 26
    while time.time() < ends and len(mine) < 8:
        me, other = (host, guest) if ready_to_roll(host) else (guest, host)
        if not ready_to_roll(me):
            token = next((page.locator(".gamehost.device .tok.can").first for page in (host, guest) if page.locator(".gamehost.device .tok.can").count()), None)
            if token:
                token.click(force=True)
            host.wait_for_timeout(120)
            continue
        a, b = times(me, [(other, False)], "#die", "#dock")
        mine.append(a)
        theirs.append(b)
    check(f"Ludo hosted: the die rolls at once ({median(mine)} ms)", max(mine) < 60, mine)
    check(f"Ludo hosted: the other screen {median(theirs)} ms later", median(theirs) < ONE_WAY * 2 * 1.4 + 60, theirs)
    picture(host, "ludo-host")
    host.evaluate(CPUS)
    before = guest.evaluate("heard.length")
    guest.locator(".gamehost.device #soundBtn").click()
    order("/cut")
    guest.wait_for_timeout(9000)
    tokens = "() => [...document.querySelector('.gamehost.device').shadowRoot.querySelectorAll('.tok')].map(t => t.style.left + t.style.top).join()"
    check("Ludo hosted: CPU players go on after a cut, and are heard", guest.evaluate("heard.length") > before)
    settled = False
    for _ in range(40):
        settled = settled or host.evaluate(tokens) == guest.evaluate(tokens)
        host.wait_for_timeout(100)
    check("Ludo hosted: both boards agree", settled)
    host.context.close()
    guest.context.close()


def ludo_big(browser):
    tv, code = big_screen(browser)
    asha = join(browser, code, "Asha")
    ravi = join(browser, code, "Ravi")
    tap(asha, "Ludo")
    tap(asha, "Start Ludo")
    asha.wait_for_selector(".wdice", timeout=20000)
    tv.wait_for_function("document.querySelector('.tvframe').contentDocument.querySelector('.gamehost')?.shadowRoot.querySelector('.tok')", timeout=20000)
    mine, screen = [], []
    ends = time.time() + 26
    while time.time() < ends and len(mine) < 6:
        me = next((page for page in (asha, ravi) if page.locator(".wdice.live").count()), None)
        token = next((page.locator(".wtoken.can").first for page in (asha, ravi) if page.locator(".wtoken.can").count()), None)
        if token:
            token.click()
        if not me:
            asha.wait_for_timeout(120)
            continue
        a, b = times(me, [(tv, True)], ".wdice", "#phTop", "#dock")
        mine.append(a)
        screen.append(b)
    check(f"Ludo big picture: my die spins at once ({median(mine)} ms)", max(mine) < 60, mine)
    check(f"Ludo big picture: the big screen {median(screen)} ms later", median(screen) < ONE_WAY * 2 * 1.4 + 60, screen)
    picture(tv, "ludo-tv")
    picture(asha, "ludo-remote")
    for page in (tv, asha, ravi):
        page.context.close()


PLAYABLE = """hosted => {
  const root = hosted ? document.querySelector('.gamehost.device').shadowRoot : document.getElementById('phoneMain');
  const on = hosted ? root.querySelector('.prompt.on') : root.querySelector('.phturn:not(.idle)');
  if (!on) return null;
  const cards = [...root.querySelectorAll(hosted ? '.hand button' : '.phhand button')].filter(b => !b.matches('.dim, .off, :disabled') && !b.querySelector('.wild'));
  root.querySelectorAll('.pickme').forEach(el => el.classList.remove('pickme'));
  const draw = [...root.querySelectorAll('button')].find(b => /Draw a card|Keep it/.test(b.textContent));
  const choice = cards[0] || draw;
  if (!choice) return null;
  choice.classList.add('pickme');
  return cards[0] ? 'card' : 'draw';
}"""


def clash_turns(players, hosted, others, area, other_area, turns):
    sure, unsure, theirs = [], [], []
    ends = time.time() + 40
    while time.time() < ends and len(sure) + len(unsure) < turns:
        found = next(((page, kind) for page in players for kind in [page.evaluate(PLAYABLE, hosted)] if kind), None)
        if not found:
            players[0].wait_for_timeout(80)
            continue
        me, kind = found
        waits = times(me, others(me), ".pickme", area, other_area)
        (sure if kind == "card" else unsure).append(waits[0])
        theirs.append(waits[1])
        me.wait_for_timeout(500)
    return sure, unsure, theirs


def clash_hosted(browser):
    host, code = host_a_room(browser)
    guest = join(browser, code)
    tap(host, "Colour Clash")
    tap(host, "Start Colour Clash")
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device .hand button", timeout=20000)
        page.wait_for_function("document.getElementById('splash').hidden")
    sure, unsure, theirs = clash_turns([host, guest], True, lambda me: [(guest if me is host else host, False)], "#tbl", "#tbl", 12)
    check(f"Colour Clash hosted: my card is on the pile at once ({median(sure)} ms, {len(sure)} cards)", max(sure) < 90, sure)
    check(f"Colour Clash hosted: the other screen {median(theirs)} ms later", median(theirs) < ONE_WAY * 2 * 1.4 + 60, theirs)
    picture(host, "clash-host")
    host.evaluate(CPUS)
    order("/cut")
    pile = "() => document.querySelector('.gamehost.device').shadowRoot.querySelector('#center').textContent + document.querySelector('.gamehost.device').shadowRoot.querySelector('#stext').textContent"
    host.wait_for_timeout(6000)
    agreed = False
    for _ in range(60):
        agreed = agreed or host.evaluate(pile) == guest.evaluate(pile)
        host.wait_for_timeout(100)
    check("Colour Clash hosted: both tables agree after a cut", agreed)
    host.context.close()
    guest.context.close()


def clash_big(browser):
    tv, code = big_screen(browser)
    asha = join(browser, code, "Asha")
    ravi = join(browser, code, "Ravi")
    tap(asha, "Colour Clash")
    tap(asha, "Start Colour Clash")
    asha.wait_for_selector(".phhand button", timeout=20000)
    tv.wait_for_function("document.querySelector('.tvframe').contentDocument.querySelector('.gamehost')?.shadowRoot.querySelector('.pile')", timeout=20000)
    sure, unsure, screen = clash_turns([asha, ravi], False, lambda me: [(tv, True)], "#phTop", "#tbl", 10)
    check(f"Colour Clash big picture: my card leaves my hand at once ({median(sure)} ms, {len(sure)} cards)", max(sure) < 90, sure)
    check(f"Colour Clash big picture: the big screen {median(screen)} ms later", median(screen) < ONE_WAY * 2 * 1.4 + 60, screen)
    picture(tv, "clash-tv")
    picture(asha, "clash-remote")
    for page in (tv, asha, ravi):
        page.context.close()


PARTS = {"clash-hosted": clash_hosted, "clash-big": clash_big, "ludo-hosted": ludo_hosted, "ludo-big": ludo_big, "connect4-hosted": connect4_hosted, "connect4-big": connect4_big}

if __name__ == "__main__":
    net = subprocess.Popen(["node", "tools/bad_net.mjs", str(PORT), "8080", str(ONE_WAY)])
    time.sleep(0.8)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
            for part in sys.argv[1:] or PARTS:
                PARTS[part](browser)
    finally:
        net.terminate()
    sys.exit(1 if problems else 0)
