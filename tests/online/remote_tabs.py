"""Remotes with a long list keep their full size: cities, prizes and answers get their own tab."""
import sys
from helpers import *

SMALLEST = 14
NAMES = ("Shobhitanand", "Swayamprakash")
SAVED = """change => {
  const saved = JSON.parse(localStorage.getItem('business-v1-online'));
  new Function('G', change)(saved.game);
  window.addEventListener('pagehide', () => localStorage.setItem('business-v1-online', JSON.stringify(saved)));
}"""
RICH = """
  const cities = [1,3,5,6,7,8,10,11,12,13,15,16,17,19,21,22,23,24,25,26,28,30,31,32,33,35];
  cities.forEach((i, k) => { G.owner[i] = k < COUNT ? 0 : 1; });
  [6, 7, 8].forEach((i, k) => { G.houses[i] = k + 3; });
  [33, 35].forEach((i, k) => { G.houses[i] = k + 1; });
  G.mort[5] = true;
  G.players[0].cash = 380; G.players[0].rest = 1; G.players[0].free = ['chance']; G.players[1].free = ['chance'];
  G.turn = 0; G.phase = 'debt'; G.debt = { amount: 1000, to: -1, per: 0 };
"""
SIZE = """() => {
  const fit = document.getElementById('phFit');
  const small = [...fit.querySelectorAll('button, p, small, b')].filter(el => el.checkVisibility() && el.textContent.trim());
  const scale = fit.getBoundingClientRect().width / fit.offsetWidth;
  const strip = document.querySelector('.phreacts').getBoundingClientRect().top;
  const cut = [...fit.querySelectorAll('button, p')].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent.trim());
  return { scale: +scale.toFixed(2), text: Math.min(...small.map(el => parseFloat(getComputedStyle(el).fontSize))) * scale, over: fit.getBoundingClientRect().bottom > strip + 1, cut };
}"""
ROWS = """() => {
  const frame = document.querySelector('.tvframe');
  const root = [...frame.contentDocument.querySelectorAll('.gamehost')].find(host => !host.hidden).shadowRoot;
  const range = document.createRange();
  return [...root.querySelectorAll('.players .player')].flatMap(row => {
    const box = row.getBoundingClientRect();
    const name = row.querySelector('.pname');
    const spills = [...row.querySelectorAll('.pname, .cash, .sub, .badge')].filter(el => {
      if (!el.checkVisibility()) return false;
      const part = el.getBoundingClientRect();
      return part.right > box.right - 2 || part.bottom > box.bottom || part.left < box.left;
    }).map(el => el.textContent + ' spills');
    return name.scrollWidth > name.clientWidth + 1 ? [...spills, name.textContent + ' is cut'] : spills;
  });
}"""
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def full_size(phone, name, least=1):
    phone.wait_for_timeout(300)
    size = phone.evaluate(SIZE)
    good = size["scale"] >= least and size["text"] >= SMALLEST * least and not size["over"] and not size["cut"]
    check(f"{name}: full size, nothing cut", good, size)


def with_cities(tv, count):
    tv.evaluate(SAVED, RICH.replace("COUNT", str(count)))
    tv.reload()
    tv.wait_for_selector("#tvHud:not([hidden])", timeout=20000)


def tab(phone, name):
    phone.locator(".phtabs button", has_text=name).click()


def picture(page, pictures, name):
    if pictures:
        page.wait_for_timeout(450)
        page.screenshot(path=f"{pictures}/{name}.png")


def business(browser, pictures):
    tv, code = open_tv(browser)
    phone, other = (open_phone(browser, code, name) for name in NAMES)
    wait_text(phone, "You're the host")
    tap(phone, "Business")
    tap(phone, "Start Business")
    phone.wait_for_selector(".phtabs")
    tab(phone, "Yours")
    check("before you own a city, the tab says so", "no cities yet" in phone.inner_text("#phTop"))
    for count in (10, 18):
        with_cities(tv, count)
        phone.wait_for_function("text => document.querySelector('.phtabs')?.textContent.includes(text)", arg=str(count), timeout=20000)
        phone.wait_for_timeout(500)
        full_size(phone, f"play, {count} cities")
        picture(phone, pictures, f"play-{count}")
        tab(phone, "Yours")
        full_size(phone, f"yours, {count} of them")
        picture(phone, pictures, f"yours-{count}")
        phone.locator(".phtile", has_text="Kanpur").click()
        full_size(phone, "a city's card", 0.92)
        picture(phone, pictures, f"card-{count}")
        phone.locator(".phback").click()
    pay = phone.locator("#phTop button", has_text="Pay")
    check("you can't pay before you have the money", pay.is_disabled())
    phone.locator(".phtile", has_text="Kanpur").click()
    check("the card shows every rent", phone.locator(".rents li").count() == 7)
    phone.locator("#phTop button", has_text="Mortgage +").click()
    phone.wait_for_selector("#phTop button:not([disabled]):has-text('Pay ₹')")
    check("after a mortgage you stay on the card", "mortgaged" in phone.inner_text(".deed"))
    check("and nothing says you still have ₹380", "380" not in phone.inner_text("#phTop"))
    tab(phone, "All cities")
    full_size(phone, "all cities")
    check("all 26 places are there", phone.locator(".phtile").count() == 26, phone.locator(".phtile").count())
    picture(phone, pictures, "all")
    phone.set_viewport_size({"width": 844, "height": 390})
    full_size(phone, "all cities sideways", 0.7)
    picture(phone, pictures, "side-all")
    phone.set_viewport_size({"width": 390, "height": 844})
    tab(other, "All cities")
    other.locator(".phtile", has_text="Delhi").click()
    check("you can look up any city when it isn't your turn", "₹1,840" not in other.inner_text(".deed") and "1 house" in other.inner_text(".deed"))
    picture(other, pictures, "delhi")
    for width, height in ((1600, 1000), (1280, 720), (1600, 900), (2560, 1440), (1024, 768), (768, 1024)):
        tv.set_viewport_size({"width": width, "height": height})
        tv.wait_for_timeout(400)
        spills = tv.evaluate(ROWS)
        check(f"big screen {width}x{height}: names and notes stay in their box", not spills, spills)
        picture(tv, pictures, f"tv-{width}")
    tab(phone, "Your turn")
    check("your turn is one tap away", phone.locator(".phturn").is_visible())


def rooms_without_a_big_screen(browser, pictures):
    host = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    tap(host, "Business")
    host.wait_for_timeout(500)
    host.locator("button[aria-label='One more CPU player']").click()
    tap(host, "Start Business")
    host.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
    host.wait_for_timeout(700)
    picture(host, pictures, "device")
    host.locator(".gamehost.device #sq33").click()
    card = host.locator(".gamehost.device #infoBody .deed")
    check("without a big screen, tapping a city on the board shows its card", card.bounding_box()["width"] > 250 and "Delhi" in card.inner_text(), card.bounding_box())
    picture(host, pictures, "device-delhi")


MIDDLE = """({ stops }) => {
  const { S, render } = __khelo.ctx('business').inspect();
  const root = document.getElementById('game-business').shadowRoot;
  const center = root.getElementById('center');
  const tight = [];
  for (const stop of stops) {
    S.game.players[0].pos = stop.pos;
    S.game.card = stop.card || null;
    S.game.phase = 'end';
    S.game.owner = S.game.owner.map(() => 1);
    render();
    root.getAnimations().forEach(animation => { if (animation.effect.getComputedTiming().iterations !== Infinity) animation.finish(); });
    const box = center.getBoundingClientRect();
    const parts = [...center.querySelectorAll('.die, .deed, .cardbox, .deedtext, .hd')].map(el => el.getBoundingClientRect());
    const out = parts.some(part => part.top < box.top || part.bottom > box.bottom || part.right > box.right);
    const art = center.querySelector('.deedart');
    if (out || (art && art.clientHeight < 34)) tight.push([stop.pos, stop.card ? stop.card.text : '', art ? art.clientHeight : 0, out]);
  }
  return tight;
}"""
STOPS = """async () => {
  const { CHANCE, TREASURE } = await import('/games/business/board.js');
  const cards = [...CHANCE.map(card => ({ ...card, deck: 'chance' })), ...TREASURE.map(card => ({ ...card, deck: 'treasure' }))];
  return [...Array.from({ length: 36 }, (_, pos) => ({ pos })), ...cards.map(card => ({ pos: 14, card }))];
}"""


def middle(browser, pictures):
    page = browser.new_page()
    page.goto(BASE + "/?test#business")
    page.locator("#game-business #setup .primary").click()
    page.wait_for_timeout(700)
    stops = page.evaluate(STOPS)
    for width, height in ((844, 390), (667, 375), (360, 640), (390, 844), (768, 1024), (1280, 720), (1600, 900)):
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(200)
        tight = page.evaluate(MIDDLE, {"stops": stops})
        check(f"{width}x{height}: all {len(stops)} squares and cards fit in the middle", not tight, tight[:4])
        picture(page, pictures, f"middle-{width}")


def buying(browser, pictures):
    tv, code = open_tv(browser)
    phone = open_phone(browser, code, "Asha")
    ravi = open_phone(browser, code, "Ravi")
    wait_text(phone, "You're the host")
    tap(phone, "Business")
    tap(phone, "Start Business")
    phone.wait_for_selector(".phtabs")
    tv.evaluate(SAVED, "G.turn = 0; G.phase = 'buy'; G.players[0].pos = 33; G.houses[35] = 4; G.owner[35] = 1; G.houses[10] = 5; G.owner[10] = 1; G.houses[1] = 3; G.owner[1] = 0; G.msg = 'Asha landed on Delhi.';")
    tv.reload()
    phone.wait_for_selector(".phfit .deed.short", timeout=20000)
    text = phone.inner_text(".phfit .deed")
    check("before you buy, you see the city and its rent", "Delhi" in text and "₹400" in text and "₹18,400" in text, text)
    full_size(phone, "buying")
    picture(phone, pictures, "buy")
    tv.set_viewport_size({"width": 1600, "height": 900})
    picture(tv, pictures, "tv-buy")
    centre = tv.evaluate("() => [...document.querySelector('.tvframe').contentDocument.querySelectorAll('.gamehost')].find(h => !h.hidden).shadowRoot.querySelector('#detail').textContent")
    check("the middle of the board shows the same city", "Delhi" in centre, centre)


def answers_and_prizes(browser, pictures):
    tv, code = open_tv(browser)
    phones = [open_phone(browser, code, name) for name in ("Asha", "Ravi", "Meera")]
    wait_text(phones[0], "You're the host")
    tap(phones[0], "Name Place Animal Thing")
    tap(phones[0], "Start Name")
    for phone in phones:
        phone.wait_for_selector(".winput:not([disabled])", timeout=20000)
        letter = phone.locator(".winput").first.get_attribute("placeholder")[0]
        for k, box in enumerate(phone.locator(".winput").all()):
            box.fill(f"{letter}{'aeio'[k]}rangutan")
    phones[0].wait_for_timeout(600)
    phones[0].locator(".wbtn", has_text="Stop").click()
    phones[0].wait_for_selector(".phtile", timeout=20000)
    full_size(phones[0], "answers of two others")
    phones[0].locator(".phtile").nth(5).click()
    full_size(phones[0], "one answer open")
    picture(phones[0], pictures, "npat")
    phones[0].locator(".phdetail button", has_text="Challenge").click()
    phones[0].wait_for_selector(".phdetail button:has-text('Take back')")
    check("you can challenge an answer and take it back", True)
    phones[0].locator(".phicon", has_text="Host").click()
    phones[0].locator("#phoneSheet button", has_text="Back to the lobby").click()
    phones[0].locator("#phoneSheet button", has_text="End game").click()
    tap(phones[0], "Tambola")
    tap(phones[0], "Start Tambola")
    phones[0].wait_for_selector(".phtabs")
    full_size(phones[0], "tambola ticket", 0.9)
    picture(phones[0], pictures, "tambola")
    tab(phones[0], "Prizes won")
    check("before anyone wins, the prizes tab says so", "Nobody has won" in phones[0].inner_text("#phTop"))


BARS = """() => {
  const el = document.elementFromPoint(innerWidth / 2, 1);
  return [document.querySelector('meta[name=theme-color]').content, getComputedStyle(document.documentElement).backgroundColor, el.className];
}"""


def bars(browser):
    page = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
    page.goto(BASE + "/")
    page.wait_for_function("document.getElementById('splash').hidden")
    page.wait_for_timeout(500)
    seen = [page.evaluate(BARS)]
    for spot in ("#card-business", "#card-snakes", "#play"):
        page.locator(spot).click()
        page.wait_for_timeout(1800)
        seen.append(page.evaluate(BARS))
    colours = [meta for meta, _, _ in seen]
    check("the phone's bars follow the page", len(set(colours)) >= 3 and all(meta == back for meta, back, _ in seen), seen)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    pictures = sys.argv[1] if len(sys.argv) > 1 else ""
    parts = {"middle": lambda: middle(browser, pictures), "bars": lambda: bars(browser), "device": lambda: rooms_without_a_big_screen(browser, pictures), "buying": lambda: buying(browser, pictures), "lists": lambda: answers_and_prizes(browser, pictures), "cities": lambda: business(browser, pictures)}
    only = sys.argv[2:] or parts
    for part in only:
        parts[part]()
sys.exit(1 if problems else 0)
