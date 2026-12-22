import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    frames = []
    asha.on("websocket", lambda ws: ws.on("framereceived", lambda f: frames.append(f)))
    ravi = open_phone(browser, code, "Ravi")
    wait_text(asha, "You're the host")
    tap(asha, "Business")
    tap(asha, "Start Business")
    tap(asha, "Propose a trade")
    asha.fill("#tGiveCash", "700")
    asha.locator("#phoneSheet button", has_text="Send offer").click()
    wait_text(ravi, "Asha offers a trade")
    ravi.screenshot(path="/tmp/trade_offer.png")
    tap(ravi, "Accept deal")
    wait_text(asha, "₹14,300 cash")
    wait_text(ravi, "₹15,700 cash")
    print("PASS cash-only trade between two phones")
    tap(asha, "Propose a trade")
    asha.fill("#tGiveCash", "999999")
    asha.locator("#phoneSheet button", has_text="Send offer").click()
    asha.wait_for_selector("#phoneToast:not([hidden])", timeout=5000)
    print("PASS bad offer explained on phone:", asha.text_content("#phoneToast"))
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
