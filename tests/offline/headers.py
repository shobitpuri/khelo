import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    for game in ("wordtiles", "connect4", "checkers"):
        page.goto(f"http://127.0.0.1:8080/index.html#{game}")
        page.reload()
        page.wait_for_timeout(400)
        page.locator(f"#game-{game} #cancelSetup").evaluate("el => el.closest('.overlay').hidden = true")
        page.screenshot(path=f"/tmp/hdr-{game}.png", clip={"x": 0, "y": 0, "width": 390, "height": 90})
    page.goto("http://127.0.0.1:8080/index.html")
    page.set_viewport_size({"width": 1280, "height": 860})
    page.reload()
    page.wait_for_timeout(400)
    page.screenshot(path="/tmp/menu-row2.png", clip={"x": 0, "y": 780, "width": 1280, "height": 560})
    browser.close()
