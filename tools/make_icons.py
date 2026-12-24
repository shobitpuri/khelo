"""Draws the favicon and app icons from the Ludo label. Needs Playwright and Chrome.

python3 tools/make_icons.py
"""
import os
import subprocess
from playwright.sync_api import sync_playwright

RED, GOLD, PAPER, INK = "#cf2a1a", "#ffb81c", "#fffdf5", "#1c1336"
SIZES = {"icon-192": (192, False), "icon-512": (512, False), "apple-touch-icon": (180, True), "maskable-512": (512, True)}

script = "import('./web/app/labels.js').then(({ LABELS }) => console.log(LABELS.ludo.art))"
art = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True, encoding="utf-8", check=True).stdout
for name, colour in {"accent": GOLD, "paper": PAPER, "ink": INK, "label": RED}.items():
    art = art.replace(f"var(--{name})", colour)


def icon(full):
    corner = 0 if full else 26
    border = "" if full else f'<rect x="5" y="5" width="110" height="110" rx="21" fill="none" stroke="{PAPER}" stroke-width="6"/>'
    scale, shift = (0.6, 24) if full else (0.7, 18)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="{corner}" fill="{RED}"/>{border}<g transform="translate({shift} {shift}) scale({scale})">{art}</g></svg>'


with open("web/favicon.svg", "w", encoding="utf-8", newline="\n") as favicon:
    favicon.write(" ".join(icon(False).split()))
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for name, (size, full) in SIZES.items():
        page = browser.new_page(viewport={"width": size, "height": size})
        page.set_content(f"<style>body{{margin:0}}svg{{display:block;width:{size}px;height:{size}px}}</style>{icon(full)}")
        page.screenshot(path=f"web/icons/{name}.png", omit_background=not full)
    browser.close()
