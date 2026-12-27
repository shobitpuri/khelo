"""Tests must never talk: the computer's own voice ignores the browser's mute."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
COUNT = "window.spoken = 0; speechSynthesis.speak = () => { window.spoken++; };"
PERSON = "Object.defineProperty(navigator, 'webdriver', { get: () => false });"
SAY = "import('/games/shared/speech.js').then(({ sayAloud }) => { sayAloud('Number 9'); return window.spoken; })"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def spoken(browser, script):
    page = browser.new_context(service_workers="block").new_page()
    page.add_init_script(script)
    page.goto(BASE)
    count = page.evaluate(SAY)
    page.close()
    return count


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    check("a test browser never speaks", spoken(browser, COUNT) == 0)
    check("for a person the numbers are still called", spoken(browser, COUNT + PERSON) == 1)
    browser.close()
sys.exit(1 if problems else 0)
