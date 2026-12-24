import os
import sys
import json
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from setup_help import everyone_plays

def game_state(page):
    return json.loads(page.evaluate("() => localStorage.getItem('business-v1')"))["game"]

def inject(page, mutate):
    page.goto("http://127.0.0.1:8080/index.html#business")
    page.evaluate("() => localStorage.removeItem('business-v1')")
    page.reload()
    page.wait_for_timeout(200)
    page.fill("#pname0", "Asha")
    page.fill("#pname1", "Ravi")
    page.click('#countSeg button[data-n="2"]')
    everyone_plays(page, 2)
    page.click("text=Start game")
    data = json.loads(page.evaluate("() => localStorage.getItem('business-v1')"))
    mutate(data["game"])
    page.evaluate("(d) => localStorage.setItem('business-v1', d)", json.dumps(data))
    page.reload()
    page.wait_for_timeout(300)

errors = []
checks = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.on("pageerror", lambda e: errors.append(str(e)))

    def full_brown_set(g):
        g["owner"][1] = 0
        g["owner"][3] = 0
        g["owner"][35] = 1
        g["owner"][5] = 1
        g["players"][0]["cash"] = 2000
    inject(page, full_brown_set)
    page.click("[data-pi='0']")
    page.click("#portList [data-m=build][data-i='1']")
    g = game_state(page)
    checks.append(("first house on Patna", g["houses"][1] == 1 and g["players"][0]["cash"] == 1500))
    checks.append(("even building blocks a second Patna house", page.is_disabled("#portList [data-m=build][data-i='1']")))
    checks.append(("Ranchi can be built next", page.is_enabled("#portList [data-m=build][data-i='3']")))
    checks.append(("city in a built-up set cannot be mortgaged", page.is_disabled("#portList [data-m=mortgage][data-i='3']")))
    page.click("#portList [data-m=build][data-i='3']")
    page.click("#portList [data-m=sellHouse][data-i='3']")
    g = game_state(page)
    checks.append(("selling a house refunds half", g["houses"][3] == 0 and g["players"][0]["cash"] == 1250))
    page.click("#closePort")
    page.screenshot(path="/tmp/b-phone-houses.png")

    def ravi_in_debt(g):
        g["owner"][35] = 1
        g["owner"][5] = 1
        g["turn"] = 1
        g["phase"] = "debt"
        g["debt"] = {"amount": 50000, "to": 0, "per": 0}
        g["players"][1]["cash"] = 300
        g["msg"] = "Ravi owes Asha a lot."
    inject(page, ravi_in_debt)
    checks.append(("pay disabled when short", page.is_disabled("[data-act=pay]")))
    page.click("[data-act=mine]")
    page.click("#portList [data-m=mortgage][data-i='35']")
    g = game_state(page)
    checks.append(("mortgaging Mumbai raises half price", g["players"][1]["cash"] == 2550 and g["mort"][35] and g["owner"][35] == 1))
    checks.append(("unmortgage blocked while in debt", page.is_disabled("#portList [data-m=unmortgage][data-i='35']")))
    page.click("#closePort")
    page.click("[data-act=giveUp]")
    page.wait_for_timeout(300)
    g = game_state(page)
    checks.append(("bankruptcy hands Railway, mortgaged Mumbai and cash to creditor", g["owner"][5] == 0 and g["owner"][35] == 0 and g["mort"][35] and g["players"][0]["cash"] == 15000 + 2550))
    checks.append(("game ends with Asha first", g["over"] and g["ranking"][0] == 0 and page.is_visible("#over")))

    def in_jail(g):
        g["players"][0]["pos"] = 9
        g["players"][0]["jail"] = 1
        g["phase"] = "jail"
        g["players"][0]["free"] = ["chance:2"]
        g["decks"]["chance"] = [i for i in g["decks"]["chance"] if i != 2]
    inject(page, in_jail)
    page.click("[data-act=card]")
    g = game_state(page)
    checks.append(("jail card frees player and returns to deck", g["players"][0]["jail"] == 0 and 2 in g["decks"]["chance"] and g["phase"] == "roll"))
    page.screenshot(path="/tmp/b-phone-jail.png")

    def asha_declines_patna(g):
        g["players"][0]["pos"] = 1
        g["phase"] = "buy"
    inject(page, asha_declines_patna)
    page.click("[data-act=skip]")
    page.screenshot(path="/tmp/b-phone-auction.png")
    page.click("[data-act=bid500]")
    page.click("[data-act=bid100]")
    page.click("[data-act=auctionPass]")
    g = game_state(page)
    checks.append(("auction goes to highest bidder", g["owner"][1] == 0 and g["players"][0]["cash"] == 14400 and g["auction"] is None and g["phase"] == "end"))

    def two_owners(g):
        g["owner"][1] = 0
        g["owner"][3] = 1
    inject(page, two_owners)
    page.click("[data-act=trade]")
    page.click(".tchip[data-side=get][data-i='3']")
    page.fill("#giveCash", "1000")
    page.click("[data-t=propose]")
    page.screenshot(path="/tmp/b-phone-trade.png")
    page.click("[data-t=accept]")
    g = game_state(page)
    checks.append(("trade swaps Ranchi for cash", g["owner"][3] == 0 and g["players"][0]["cash"] == 14000 and g["players"][1]["cash"] == 16000))
    page.click("[data-act=trade]")
    page.fill("#giveCash", "999999")
    page.click("[data-t=propose]")
    checks.append(("trade refuses more cash than a player has", "only has" in page.text_content(".terr")))
    page.click("[data-t=cancel]")
    browser.close()

for name, ok in checks:
    print("PASS" if ok else "FAIL", name)
print("errors:", errors or "none")
