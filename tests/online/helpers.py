import os
import re
import time
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8080"
errors = []


def watch(page, label):
    page.on("pageerror", lambda e: errors.append(f"{label}: {e}"))
    page.on("console", lambda m: errors.append(f"{label} console: {m.text}") if m.type == "error" else None)


def open_tv(browser):
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    page = context.new_page()
    watch(page, "tv")
    page.goto(BASE + "/#tv")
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
    page.wait_for_selector(".phcard h1, .phcard h2")
    return page


def tap(page, text, timeout=15000):
    locator = page.locator("#phoneMain button:not([disabled])", has_text=text).first
    locator.wait_for(timeout=timeout)
    locator.click()


def wait_text(page, text, timeout=15000):
    page.wait_for_function("t => document.body.innerText.includes(t)", arg=text, timeout=timeout)
