import os
import json
from playwright.sync_api import sync_playwright

errors = []
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8080/index.html")
    page.evaluate("() => localStorage.clear()")
    page.reload()
    page.wait_for_timeout(300)
    page.screenshot(path="/tmp/menu-phone.png", full_page=True)
    for game in ("ludo", "snakes", "business", "chess"):
        page.click(f"#card-{game}")
        page.wait_for_timeout(300)
        scope = page.locator(f"#game-{game}")
        scope.locator(".backlink").click()
        page.wait_for_timeout(200)
        back_from_setup = page.is_visible("#menu")
        page.click(f"#card-{game}")
        page.wait_for_timeout(200)
        scope.locator("text=Start game").click()
        if game == "chess":
            for sq in ("52", "36", "12", "28"):
                scope.locator(f".cell[data-sq='{sq}']").click()
        elif game == "business":
            scope.locator("[data-act=roll]").click()
            page.wait_for_timeout(2500)
        else:
            scope.locator("#die").click(force=True)
            page.wait_for_timeout(1500)
        page.screenshot(path=f"/tmp/in-{game}.png")
        scope.locator("#homeBtn").click()
        page.wait_for_timeout(200)
        label = page.locator(f"#card-{game} [data-label]").text_content()
        hidden = page.evaluate(f"() => document.getElementById('game-{game}').hidden")
        results.append((game, back_from_setup, page.is_visible("#menu"), hidden, label))
    page.click("#card-ludo")
    page.wait_for_timeout(200)
    ludo_visible = page.locator("#game-ludo #die").is_visible()
    other_hidden = all(page.evaluate(f"() => document.getElementById('game-{g}').hidden") for g in ("snakes", "business", "chess"))
    page.go_back()
    page.wait_for_timeout(300)
    menu_after_back = page.is_visible("#menu")
    page.reload()
    page.wait_for_timeout(300)
    page.click("#card-chess")
    page.wait_for_timeout(300)
    moves = page.locator("#game-chess #moves").text_content()
    art_sizes = {}
    for width, height in ((390, 844), (1280, 800), (2560, 1440)):
        wide = browser.new_page(viewport={"width": width, "height": height})
        wide.goto("http://127.0.0.1:8080/index.html")
        wide.wait_for_function("document.getElementById('splash').hidden")
        art_sizes[width] = wide.evaluate("[...new Set([...document.querySelectorAll('.game .art')].map(a => Math.round(a.getBoundingClientRect().height)))]")
        wide.close()
    browser.close()
for game, setup_back, menu, hidden, label in results:
    print(f"{game}: setup back button -> menu {setup_back}, Games button -> menu {menu}, game hidden {hidden}, card says {label}")
print("reopening Ludo resumes it and hides the rest:", ludo_visible and other_hidden)
print("browser back returns to the menu:", menu_after_back)
print("chess moves survive a reload:", "e4" in moves and "e5" in moves)
print("every card's picture band is the same height:", all(len(v) == 1 for v in art_sizes.values()), art_sizes)
print("errors:", errors or "none")
