import os
import atexit
import re
import socket
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
errors = []
REGISTRY = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../web/app/registry.js"), encoding="utf-8").read()
ALL_GAMES = re.findall(r"title: '([^']+)'", REGISTRY)
CPUS = """async () => {
  const { phone } = await import('/online/phone.js');
  phone.link.tell({ c: 'host', cmd: 'speed', speed: 'fast' });
  for (const seat of phone.state.seats) phone.link.tell({ c: 'host', cmd: 'cpuFor', id: seat.id });
}"""


def report_page_errors():
    real = [e for e in errors if "ERR_TUNNEL" not in e and "ERR_INTERNET_DISCONNECTED" not in e and "net::" not in e]
    if real:
        print("FAIL page errors:\n  " + "\n  ".join(real[:10]))


atexit.register(report_page_errors)


def watch(page, label):
    page.on("pageerror", lambda e: errors.append(f"{label}: {e} @ {(e.stack or '').splitlines()[1:3]}"))
    page.on("console", lambda m: errors.append(f"{label} console: {m.text}") if m.type == "error" else None)


def wait_for_server(address):
    for _ in range(100):
        try:
            urllib.request.urlopen(address + "/healthz")
            return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f"{address} doesn't answer")


def editable_server():
    """A server of its own, where edit_game() can set up any position."""
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        port = free.getsockname()[1]
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
    server = subprocess.Popen(["node", "tests/server/editable.mjs", str(port)], cwd=root)
    atexit.register(server.kill)
    wait_for_server(f"http://127.0.0.1:{port}")
    return f"http://127.0.0.1:{port}"


def free_port():
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        return free.getsockname()[1]


def accounts_server():
    """A server of its own with accounts, on an empty pretend database."""
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
    port, lines = free_port(), free_port()
    database = subprocess.Popen(["node", "tests/server/pretend_database.mjs", str(lines)], cwd=root, stdout=subprocess.PIPE, text=True)
    atexit.register(database.kill)
    url = database.stdout.readline().strip()
    env = {**os.environ, "PORT": str(port), "DATABASE_URL": url, "DATABASE_LINES": "1", "BACK_ROOM_PASSWORD": "only for testing"}
    server = subprocess.Popen(["node", "server/server.js"], cwd=root, env=env, stdout=subprocess.DEVNULL)
    atexit.register(server.kill)
    address = f"http://127.0.0.1:{port}"
    wait_for_server(address)
    for _ in range(100):
        if b'"on":true' in answer_of(address + "/me"):
            return address
        time.sleep(0.1)
    raise RuntimeError("no accounts")


def answer_of(url):
    try:
        return urllib.request.urlopen(url).read()
    except OSError:
        return b""


def edit_game(code, script):
    urllib.request.urlopen(f"{BASE}/edit/{code}", script.encode())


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
