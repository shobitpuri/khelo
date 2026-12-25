import os
import atexit
import re
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
errors = []


def report_page_errors():
    real = [e for e in errors if "ERR_TUNNEL" not in e and "ERR_INTERNET_DISCONNECTED" not in e and "net::" not in e]
    if real:
        print("FAIL page errors:\n  " + "\n  ".join(real[:10]))


atexit.register(report_page_errors)


def watch(page, label):
    page.on("pageerror", lambda e: errors.append(f"{label}: {e} @ {(e.stack or '').splitlines()[1:3]}"))
    page.on("console", lambda m: errors.append(f"{label} console: {m.text}") if m.type == "error" else None)


def open_tv(browser):
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    page = context.new_page()
    watch(page, "tv")
    page.goto(BASE + "/#big")
    page.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    return page, page.text_content("#tvCode")


def open_phone(browser, code, name):
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = context.new_page()
    watch(page, name)
    page.frames_in = []
    page.on("websocket", lambda ws: ws.on("framereceived", lambda f: page.frames_in.append(f)))
    page.goto(f"{BASE}/?room={code}")
    page.fill("#phName", name)
    page.click("#phJoin button[type=submit]")
    page.wait_for_selector(".phcard h1:visible, .phcard h2:visible, .gamehost.device:visible")
    return page


def fill_seats(page):
    more = page.locator("button[aria-label='One more CPU player']:not([disabled])")
    page.wait_for_timeout(500)
    while page.locator(".pherr").count() and more.count():
        more.click()
        page.wait_for_timeout(300)


def tap(page, text, timeout=15000):
    if text.startswith("Start "):
        fill_seats(page)
    locator = page.locator("#phoneMain button:not([disabled])", has_text=text).first
    locator.wait_for(timeout=timeout)
    locator.click()


def wait_text(page, text, timeout=15000):
    page.wait_for_function("t => document.body.innerText.includes(t)", arg=text, timeout=timeout)


def wait_game(page, text, timeout=15000):
    page.wait_for_function("t => { const h = document.querySelector('.gamehost.device'); return h && h.shadowRoot.querySelector('#status').textContent.includes(t); }", arg=text, timeout=timeout)
