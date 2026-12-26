"""Settings: a theme, a font and colours, changed at once and remembered. And Home as a box or a list."""
import json
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
problems = 0
NOW = """() => {
  const { dataset } = document.documentElement;
  const style = getComputedStyle(document.documentElement);
  return { theme: dataset.theme, font: dataset.font, bar: document.querySelector('meta[name=theme-color]').content, page: getComputedStyle(document.elementFromPoint(innerWidth / 2, 1)).backgroundColor, display: style.getPropertyValue('--display') };
}"""


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def open_page(browser, path="/", width=390, height=844, look=None):
    page = browser.new_context(viewport={"width": width, "height": height}, service_workers="block").new_page()
    page.on("pageerror", lambda e: check("no page errors", False, e))
    if look is not None:
        page.add_init_script(f"if (!sessionStorage.set) {{ sessionStorage.set = 1; localStorage.setItem('khelo-look', {json.dumps(look)}); }}")
    page.goto(BASE + path)
    page.wait_for_function("document.getElementById('splash').hidden")
    return page


def pick(page, kind, value):
    page.click(f"[data-look={kind}][data-value='{value}']")
    page.wait_for_timeout(500)


def choosing(browser):
    page = open_page(browser)
    page.click("a[href='#settings']")
    page.wait_for_selector("#settings:not([hidden])")
    first = page.evaluate(NOW)
    check("Khelo starts as Matchbox with the Painted font", (first["theme"], first["font"]) == ("matchbox", "painted"), first)
    for theme, font in (("kulfi", "round"), ("slate", "clean"), ("matchbox", "painted")):
        pick(page, "theme", theme)
        now = page.evaluate(NOW)
        check(f"{theme} shows at once, with its own font and the phone's bars", (now["theme"], now["font"]) == (theme, font) and now["bar"] == now["page"], now)
        check(f"{theme} is marked as chosen", page.get_attribute(f"[data-look=theme][data-value={theme}]", "aria-pressed") == "true")
    pick(page, "font", "easy")
    pick(page, "theme", "slate")
    check("a font you chose stays when the theme changes", page.evaluate(NOW)["font"] == "easy")
    pick(page, "colour", "red")
    page.click("[data-look=colour][data-value=teal]:last-of-type, .setswatches [data-value=teal]")
    page.click("#settingsBack")
    page.wait_for_selector("#menu:not([hidden])")
    worn = page.evaluate("[...document.querySelectorAll('#strip button')].map(b => b.className)")
    check("one colour for all: every game wears it", set(worn) == {"on-teal"} and len(worn) >= 22, set(worn))
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden")
    now = page.evaluate(NOW)
    check("it is all still there after opening Khelo again", (now["theme"], now["font"]) == ("slate", "easy") and "on-teal" in page.get_attribute("#menu", "class"), now)
    page.click("#card-ludo")
    page.click("#play")
    page.wait_for_function("document.getElementById('game-ludo')?.shadowRoot?.getElementById('setup')?.hidden === false")
    page.go_back()
    page.wait_for_selector("#menu:not([hidden])")
    page.click("a[href='#settings']")
    pick(page, "colour", "")
    page.go_back()
    page.wait_for_selector("#menu:not([hidden])")
    mounted = page.evaluate("document.getElementById('game-ludo').shadowRoot.querySelector('.gamebody').className")
    check("a game that is already open changes too", "on-red" in mounted and "on-teal" not in mounted, mounted)
    page.close()


def no_flash(browser):
    page = browser.new_context(service_workers="block").new_page()
    page.add_init_script("""localStorage.setItem('khelo-look', '{"theme":"slate"}');
      new MutationObserver(() => { if (document.body && !window.first) window.first = document.documentElement.dataset.theme || 'none'; }).observe(document, { childList: true, subtree: true });""")
    page.goto(BASE + "/")
    check("the theme is on before the page is drawn", page.evaluate("window.first") == "slate", page.evaluate("window.first"))
    page.close()


def broken_storage(browser):
    for look in ("{oops", '"hello"', '{"theme":"gone","font":"gone","colour":"gone"}', "null"):
        page = open_page(browser, look=look)
        page.goto(BASE + "/#settings")
        page.wait_for_selector("[data-look=theme][aria-pressed=true]")
        check(f"damaged settings don't matter: {look}", page.evaluate("document.querySelector('[data-look=theme][aria-pressed=true]').dataset.value") == "matchbox")
        shown = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--display').trim()")
        check("and the letters still have a font", bool(shown), shown)
        page.close()


def by_keys(browser):
    page = open_page(browser, "/#settings", 1920, 1080)
    page.focus("[data-look=theme][data-value=matchbox]")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    page.wait_for_timeout(200)
    check("a TV remote's arrows and OK choose a theme", page.evaluate(NOW)["theme"] == "kulfi")
    page.keyboard.press("ArrowDown")
    check("and move on to the fonts", page.evaluate("document.activeElement.dataset.look") == "font")
    page.keyboard.press("Escape")
    page.wait_for_selector("#menu:not([hidden])")
    check("Back goes Home", page.evaluate("location.hash") == "")
    page.close()


def fits(browser):
    for width, height in ((320, 568), (360, 640), (390, 844), (844, 390), (1440, 900), (2560, 1440)):
        page = open_page(browser, "/#settings", width, height)
        cut = page.evaluate("[...document.querySelectorAll('#settings button')].filter(b => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 || b.getBoundingClientRect().right > innerWidth || b.getBoundingClientRect().height < 40).map(b => b.textContent)")
        check(f"Settings fits at {width}x{height}", not cut, cut)
        page.close()


def box_or_list(browser):
    page = open_page(browser)
    check("the button is on Home, not in Settings", page.is_visible("#layout") and "List" in page.text_content("#layout"))
    page.click("#layout")
    page.wait_for_timeout(300)
    sideways = page.evaluate("(() => { const s = document.getElementById('strip'); return s.scrollWidth - s.clientWidth; })()")
    check("the list needs no swiping sideways", sideways <= 1 and not page.is_visible("#box"), sideways)
    page.click("[data-seats='5']")
    count = page.evaluate("[...document.querySelectorAll('#strip button')].filter(b => b.offsetParent).length")
    check("it follows the number of players", count == 10, count)
    page.click("#card-poker")
    page.click("#together")
    page.wait_for_timeout(400)
    top = page.evaluate("(() => { const r = document.querySelector(\"#box a[href='#big']\").getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('a')?.hash; })()")
    check("Play together shows its two choices", top == "#big", top)
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden")
    check("the list is remembered", not page.is_visible("#box") and "Box" in page.text_content("#layout"))
    page.click("#play")
    page.wait_for_selector("#menu", state="hidden")
    check("Play opens the chosen game", page.evaluate("location.hash").startswith("#"))
    page.close()
    wide = open_page(browser, "/", 1366, 768)
    check("a laptop shows every game already, so it has no button", not wide.is_visible("#layout"))
    wide.close()


SECTIONS = {"choosing": choosing, "no_flash": no_flash, "broken_storage": broken_storage, "by_keys": by_keys, "fits": fits, "box_or_list": box_or_list}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for section in sys.argv[1:] or SECTIONS:
        SECTIONS[section](browser)
    browser.close()
sys.exit(1 if problems else 0)
