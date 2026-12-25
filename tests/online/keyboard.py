"""Typing on a phone: whatever you type in, and what you need to see, stays above the keyboard."""
import sys
from helpers import *

WIDTH, HEIGHT, ABOVE = 411, 850, 387
SMALL = (360, 640, 300)
SETUPS = ["ludo", "snakes", "business", "chess", "partychess", "wordtiles", "checkers", "connect4", "clash", "poker", "hangman"]
TYPED = {"hangman": ("Hangman", ".hmword"), "atlas": ("Atlas", ".atletter b"), "npat": ("Name Place Animal Thing", ".npletter b")}
IPHONE = """
const viewport = Object.assign(new EventTarget(), { width: innerWidth, height: innerHeight, offsetTop: 0, scale: 1 });
Object.defineProperty(window, 'visualViewport', { value: viewport });
window.keyboard = (height, offsetTop) => { Object.assign(viewport, { height, offsetTop }); viewport.dispatchEvent(new Event('resize')); };
"""
STATE = """([needed, top, bottom]) => {
  const deep = root => { const el = root.activeElement; return el && el.shadowRoot ? deep(el.shadowRoot) : el; };
  const field = deep(document);
  if (!field || !field.matches('input')) return 'nothing is being typed in';
  const inside = r => r.top >= top - 1 && r.bottom <= bottom + 1 && r.left >= -1 && r.right <= innerWidth + 1;
  const box = field.getBoundingClientRect();
  if (!inside(box)) return `the field is hidden: ${Math.round(box.top)} to ${Math.round(box.bottom)}`;
  if (box.width < 90) return `the field is only ${Math.round(box.width)}px wide`;
  const root = field.getRootNode();
  const over = root.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  if (over !== field) return `covered by ${over && (over.id || over.className)}`;
  for (const button of root.querySelectorAll('.wform .wbtn')) if (button.checkVisibility() && !inside(button.getBoundingClientRect())) return 'the button is hidden';
  if (!needed) return '';
  const wanted = [...root.querySelectorAll(needed)].find(el => el.checkVisibility());
  if (!wanted) return `${needed} is gone`;
  if (!inside(wanted.getBoundingClientRect())) return `${needed} is hidden`;
  const parts = [...root.querySelectorAll('.bar, .seats, .center, .panel')].filter(el => el.checkVisibility() && el.offsetHeight > 2).map(el => [el.className, el.getBoundingClientRect()]);
  for (const [i, [a, p]] of parts.entries()) for (const [b, q] of parts.slice(i + 1)) if (Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2 && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2) return `${a} over ${b}`;
  return '';
}"""
problems = 0


def check(name, trouble):
    global problems
    problems += bool(trouble)
    print("FAIL" if trouble else "PASS", name, trouble or "")


def a_phone(browser, kind="android", size=(WIDTH, HEIGHT)):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, is_mobile=True, has_touch=True).new_page()
    watch(page, kind)
    page.kind, page.full = kind, size
    if kind == "iphone":
        page.add_init_script(IPHONE)
    return page


def type_in(page, field, needed="", above=ABOVE, name=""):
    field.focus()
    if page.kind == "iphone":
        page.evaluate("([height, top]) => keyboard(height, top)", [above, 120])
        area = [needed, 120, 120 + above]
    else:
        page.set_viewport_size({"width": page.full[0], "height": above})
        area = [needed, 0, above]
    page.wait_for_timeout(450)
    check(name, page.evaluate(STATE, area))
    field.blur()
    page.wait_for_timeout(120)
    if not page.evaluate("document.documentElement.classList.contains('typing')"):
        check(f"{name}: Done keeps the shape until the keyboard is gone", "it jumped early")
    if page.kind == "iphone":
        page.evaluate("([height]) => keyboard(height, 0)", [page.full[1]])
    else:
        page.set_viewport_size({"width": page.full[0], "height": page.full[1]})
    page.wait_for_timeout(250)
    if page.evaluate("document.documentElement.classList.contains('typing')"):
        check(f"{name}: everything returns when the keyboard closes", "still typing")


def open_game(page, game):
    page.goto(f"{BASE}/#{game}")
    page.wait_for_selector(f"#game-{game} #setup .primary")
    page.wait_for_function("document.getElementById('splash').hidden")
    page.wait_for_timeout(300)


def on_one_screen(browser):
    for kind in ("android", "iphone"):
        for game in SETUPS:
            page = a_phone(browser, kind)
            open_game(page, game)
            names = page.locator(f"#game-{game} #setup input[maxlength]:not([disabled])")
            type_in(page, names.last, name=f"{kind}: a name in {game}'s setup")
            page.context.close()
        for game, (_, needed) in TYPED.items():
            for size in ((WIDTH, HEIGHT, ABOVE), SMALL):
                page = a_phone(browser, kind, size[:2])
                open_game(page, game)
                page.locator(f"#game-{game} #setup .primary").click()
                page.wait_for_timeout(2200)
                type_in(page, page.locator(f"#game-{game} .winput").last, needed, size[2], f"{kind}: {game} on a {size[0]}px phone")
                page.context.close()


def in_rooms(browser):
    for game, (title, needed) in TYPED.items():
        tv, code = open_tv(browser)
        host = a_phone(browser)
        host.goto(f"{BASE}/?room={code}")
        host.wait_for_selector("#phName")
        host.wait_for_function("document.getElementById('splash').hidden")
        if game == "npat":
            type_in(host, host.locator("#phName"), name="joining a room")
        host.fill("#phName", "Asha")
        tap(host, "Join and play")
        wait_text(host, "You're the host")
        tap(host, title)
        host.wait_for_timeout(500)
        tap(host, "Start " + title)
        host.wait_for_selector(".winput:not([disabled])")
        host.wait_for_timeout(2500)
        type_in(host, host.locator(".winput").last, name=f"{title} with a big screen")
        tv.context.close()
        host.context.close()

        host = a_phone(browser)
        host.goto(BASE + "/#table")
        host.wait_for_selector("#phName")
        host.fill("#phName", "Asha")
        host.click('button.phbtn:text-is("Host")')
        wait_text(host, "You're the host", timeout=20000)
        tap(host, title)
        host.wait_for_timeout(500)
        tap(host, "Start " + title)
        host.wait_for_selector(".gamehost.device .winput:not([disabled])", timeout=20000)
        host.wait_for_timeout(2500)
        type_in(host, host.locator(".gamehost.device .winput").last, needed, name=f"{title} in a room without one")
        host.context.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for part in sys.argv[1:] or ["alone", "rooms"]:
        {"alone": on_one_screen, "rooms": in_rooms}[part](browser)

sys.exit(1 if problems else 0)
