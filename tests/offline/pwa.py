"""Khelo installs as an app and, after one visit, plays offline."""
import json
import os
import sys
import tempfile
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
failures = []
errors = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    if not ok:
        failures.append(name)


def start_game(page, game, part):
    page.goto(f"{BASE}/#{game}")
    page.wait_for_function(f"document.getElementById('game-{game}')?.shadowRoot?.getElementById('setup')?.hidden === false", timeout=10000)
    page.evaluate(f"document.getElementById('game-{game}').shadowRoot.querySelector('#setup form').requestSubmit()")
    page.wait_for_timeout(1200)
    return page.evaluate(f"!!document.getElementById('game-{game}').shadowRoot.querySelector('{part}')")


with sync_playwright() as p:
    context = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=os.environ.get("CHROME"), viewport={"width": 390, "height": 664})
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    outside = []
    page.on("request", lambda r: outside.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith("data:") else None)
    page.goto(BASE + "/")

    manifest = json.loads(page.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r => r.text())"))
    check("the manifest names the app", manifest.get("name") == "Khelo", manifest.get("name"))
    sizes = page.evaluate("""Promise.all(%s.map(icon => new Promise(done => {
      const img = new Image(); img.onload = () => done(icon.sizes === img.width + 'x' + img.height); img.onerror = () => done(false); img.src = icon.src;
    })))""" % json.dumps(manifest["icons"]))
    check("every icon loads at the size it claims", all(sizes), sizes)
    check("there is a maskable icon", any(i.get("purpose") == "maskable" for i in manifest["icons"]))

    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=15000)
    page.wait_for_function("caches.open('khelo').then(c => c.keys()).then(k => window.__saved = k.length)", timeout=5000)
    page.wait_for_function("""caches.open('khelo').then(c => Promise.all(['/games/ludo/ludo.js', '/games/wordtiles/words.txt', '/games/kit/kit.js', '/'].map(u => c.match(u))))
      .then(found => window.__ready = found.every(Boolean)) && window.__ready""", timeout=20000, polling=500)
    check("the first visit saves every game for offline", True)
    missing = page.evaluate("""async () => {
      const cache = await caches.open('khelo');
      const urls = performance.getEntriesByType('resource').map(entry => entry.name).filter(url => url.startsWith(location.origin) && !/\\/(me|tally|sw\\.js)(\\/|$)/.test(new URL(url).pathname));
      const found = await Promise.all(urls.map(url => cache.match(url, { ignoreSearch: true })));
      return [urls.length, urls.filter((_, k) => !found[k])];
    }""")
    check("every file it loaded is saved, however many there are", missing[0] > 250 and missing[1] == [], missing)

    cdp = context.new_cdp_session(page)
    problems = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
    check("Chrome can install it as an app", problems == [], problems)

    context.set_offline(True)
    page.goto(BASE + "/")
    page.wait_for_selector("#card-ludo", timeout=10000)
    check("the menu opens offline", True)
    fonts = page.evaluate("""Promise.all(['500 16px Mukta', '800 16px Mukta', '400 40px Shrikhand']
      .map(font => document.fonts.load(font, 'Khelo ₹'))).then(found => found.map(faces => faces.length))""")
    check("both fonts work offline", all(count > 0 for count in fonts), fonts)
    recorded = page.evaluate("fetch('/sounds/stamp-3.mp3').then(r => r.ok, () => false)")
    check("the recordings are saved for offline", recorded)
    check("Ludo plays offline", start_game(page, "ludo", "#board"))
    check("Colour Clash plays offline", start_game(page, "clash", ".hand .crd"))
    check("nothing loads from other sites", outside == [], outside[:3])
    context.set_offline(False)
    context.close()

print("\n".join(errors) or "page errors: none")
sys.exit(1 if failures or errors else 0)
