"""Playing on your own device in a room: the emoji bar lies on the page of the game, and nothing in the game touches it."""
import sys
from helpers import *

GAMES = ["Connect 4", "Colour Clash", "Snakes & Ladders"]
SEEN = "document.getElementById('splash').hidden"
WIDE = (1728, 1003)
SIZES = [WIDE, (390, 844), (844, 390), (1280, 585), (2560, 1440)]
MOVE = """() => {
  const root = document.querySelector('#deviceGame .gamehost').shadowRoot;
  const all = [...root.querySelectorAll('.crd, .cell, .slot, .die, button')].filter(el => !el.closest('.bar, .sheet, .overlay, dialog') && !el.disabled && el.getClientRects().length);
  if (all.length) all[Math.floor(Math.random() * all.length)].click();
}"""
# The colour seen most in a corner of the bar, and in the game right above it.
COLOURS = """async shot => {
  const image = new Image();
  image.src = 'data:image/png;base64,' + shot;
  await image.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.width, image.height];
  const pen = canvas.getContext('2d');
  pen.drawImage(image, 0, 0);
  const top = Math.round(document.getElementById('deviceReacts').getBoundingClientRect().top);
  const most = y => {
    const data = pen.getImageData(0, y, 12, 14).data;
    const seen = {};
    for (let k = 0; k < data.length; k += 4) seen[data.slice(k, k + 3)] = (seen[data.slice(k, k + 3)] || 0) + 1;
    return Object.entries(seen).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
  };
  return [most(top - 16), most(top + 4)];
}"""
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:300])


def device(browser, label, size, theme, scale=1):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=scale, service_workers="block").new_page()
    page.set_default_timeout(15000)
    watch(page, label)
    page.add_init_script("localStorage.setItem('khelo-look', '{\"theme\":\"%s\"}')" % theme)
    return page


def play(browser, game, theme):
    asha, ravi = device(browser, "Asha", WIDE, theme, 2), device(browser, "Ravi", (390, 844), theme)
    asha.goto(f"{BASE}/#table")
    asha.wait_for_selector("#phName")
    asha.fill("#phName", "Asha")
    asha.click("#phTable button[type=submit]")
    asha.wait_for_selector(".phgames")
    asha.wait_for_function(SEEN)
    ravi.goto(f"{BASE}/?room={asha.inner_text('.phinvite b')}")
    ravi.wait_for_function(SEEN)
    ravi.fill("#phName", "Ravi")
    ravi.click("text=Join and play")
    asha.wait_for_selector(".phwho li >> nth=1")
    asha.click(f".phgame:has-text('{game}')")
    asha.click(f"text=Start {game}")
    for page in (asha, ravi):
        page.wait_for_selector("#device:not([hidden]) .gamehost")
        page.wait_for_function(SEEN)
    asha.wait_for_timeout(900)
    return asha, ravi


def own_layer(asha, ravi, label):
    """Chrome repaints a game's layers with every move. The bar must not be in any of them."""
    line = asha.context.new_cdp_session(asha)
    line.send("DOM.enable")
    line.send("DOM.getDocument", {"depth": 0})
    bar = line.send("Runtime.evaluate", {"expression": "document.getElementById('deviceReacts')"})["result"]["objectId"]
    bar = line.send("DOM.describeNode", {"objectId": bar})["node"]["backendNodeId"]
    pictures = []
    line.on("LayerTree.layerTreeDidChange", lambda event: event.get("layers") and pictures.append({layer.get("backendNodeId") for layer in event["layers"]}))
    line.send("LayerTree.enable")
    for _ in range(5):
        for page in (asha, ravi):
            page.evaluate(MOVE)
        ravi.evaluate("document.querySelector('[data-react]').click()")
        asha.wait_for_timeout(350)
    without = [layers for layers in pictures if bar not in layers]
    check(f"{label}: through every move the bar has a layer of its own", pictures and not without, f"missing in {len(without)} of {len(pictures)}")
    line.detach()


def same_page(page, label):
    page.mouse.move(1, 1)
    shot = page.screenshot(scale="css")
    above, bar = page.evaluate(COLOURS, __import__("base64").b64encode(shot).decode())
    check(f"{label}: the bar lies on the page of the game", max(abs(a - b) for a, b in zip(above, bar)) <= 8, [above, bar])


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for theme in sys.argv[1:] or ["matchbox", "kulfi", "slate"]:
        for game in GAMES:
            asha, ravi = play(browser, game, theme)
            own_layer(asha, ravi, f"{theme} {game}")
            for width, height in SIZES:
                asha.set_viewport_size({"width": width, "height": height})
                asha.wait_for_timeout(250)
                same_page(asha, f"{theme} {game} {width}x{height}")
            asha.context.close()
            ravi.context.close()
    browser.close()

print(problems, "problems")
sys.exit(1 if problems else 0)
