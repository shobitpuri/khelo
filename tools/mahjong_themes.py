"""Prints the themes of Mahjong on blank tiles: web/games/mahjong/themes/<theme>.webp, and a small picture of each.

The drawings come from game-icons.net (CC BY 3.0). Their order is the order of the names in web/games/mahjong/themes.js.
Run it with the server on port 8080: python3 tools/mahjong_themes.py
"""
import base64
import json
import os
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

FOLDER = Path(__file__).parent.parent / "web/games/mahjong/themes"
DRAWINGS = "https://api.iconify.design/game-icons.json?icons="

# Each drawing with its ink: red, green or blue, like the classic tiles.
THEMES = {
    "jungle": """tiger-head:r elephant-head:b gorilla:g lion:r parrot-head:b toucan:g
        flamingo:r owl:b hummingbird:g rattlesnake:g chameleon-glyph:g gecko:b
        frog:g sloth:b turtle:g snail:r hanging-spider:b scorpion:r
        scarab-beetle:b bee:r dragonfly:b ant:r porcupine:b nest-birds:g
        palm-tree:g monstera-leaf:g banana-bunch:b pineapple:r mushrooms-cluster:r carnivorous-plant:g
        curling-vines:g bamboo:g flower-emblem:r lotus:r sunflower:b fern:b""",
    "pirates": """pirate-captain:r galleon:b pirate-flag:b treasure-map:g open-treasure-chest:r compass:b
        spyglass:g pirate-cannon:b crossed-sabres:r pirate-hook:g parrot-head:g anchor:b
        ship-wheel:g octopus:b kraken-tentacle:r shark-fin:b sperm-whale:b sad-crab:r
        seahorse:g mermaid:g island:g coins:r jewel-crown:r lantern-flame:b
        barrel:g brandy-bottle:g crossed-pistols:r wooden-pegleg:b sea-serpent:g sea-turtle:r
        hourglass:r skeleton-key:b pirate-hat:r sextant:g big-wave:b sea-star:r""",
    "stoneage": """mammoth:b saber-toothed-cat-head:r t-rex-skull:b triceratops-head:r diplodocus:g pterodactylus:b
        velociraptor:g smoking-volcano:r campfire:r caveman:g hut:b stone-axe:r
        stone-spear:g wood-club:b spotted-arrowhead:b ammonite-fossil:g trilobite:b bison:g
        deer-head:b boar:r bear-head:g wolf-head:b egg-clutch:g meat:r
        crossed-bones:b moai:r dolmen:g totem:r totem-mask:b primitive-necklace:r
        primitive-torch:g drum:b painted-pottery:g stone-wheel:b paw:r bow-arrow:g""",
}
ON_LABEL = {"jungle": (0, 9), "pirates": (0, 1), "stoneage": (0, 7)}

PRINT = """async ([drawings, onLabel]) => {
  const INKS = { r: '#c4301c', g: '#0f7a3c', b: '#2a3f9a' };
  const LIGHT = 'rgb(255 255 255/.9)';
  const load = url => new Promise((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = url; });
  const drawn = (body, colour) => load('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 512 512">${body.replaceAll('currentColor', colour)}</svg>`));
  const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
  const set = await load('/games/mahjong/tiles.webp');
  const [WIDE, TALL] = [set.width / 7, set.height / 6];
  const W = 200, H = Math.round(W * TALL / WIDE);
  const frame = { x: W * 0.1, y: H * 0.235, w: W * 0.655, h: H * 0.68 };
  const middle = { x: W * 0.43, y: H * 0.568 };

  /* The white dragon without its frame is a blank tile: its edge is drawn across. */
  const blank = canvas(W, H);
  const pen = blank.getContext('2d');
  pen.drawImage(set, 5 * WIDE, 4 * TALL, WIDE, TALL, 0, 0, W, H);
  const edge = canvas(1, H);
  edge.getContext('2d').drawImage(blank, Math.round(W * 0.085), 0, 1, H, 0, 0, 1, H);
  pen.save();
  pen.beginPath();
  pen.rect(frame.x, frame.y, frame.w, frame.h);
  pen.clip();
  pen.drawImage(edge, 0, 0, W, H);
  pen.restore();

  async function printed([body, ink]) {
    const tile = canvas(W, H);
    const at = tile.getContext('2d');
    const size = W * 0.69;
    const [x, y] = [middle.x - size / 2, middle.y - size / 2];
    at.drawImage(blank, 0, 0);
    at.drawImage(await drawn(body, LIGHT), x + 1.4, y + 1.8, size, size);
    at.drawImage(await drawn(body, INKS[ink]), x, y, size, size);
    return tile;
  }

  const tiles = await Promise.all(drawings.map(printed));
  const sheet = canvas(W * 6, H * 6);
  tiles.forEach((tile, k) => sheet.getContext('2d').drawImage(tile, (k % 6) * W, Math.floor(k / 6) * H));
  const label = canvas(240, 200);
  onLabel.forEach((k, place) => label.getContext('2d').drawImage(tiles[k], 8 + place * 98, 22, 128, 128 * H / W));
  return [sheet, label].map(picture => picture.toDataURL('image/webp', 0.9).split(',')[1]);
}"""


def drawings_of(theme):
    wanted = [pair.split(":") for pair in THEMES[theme].split()]
    request = urllib.request.Request(DRAWINGS + ",".join(name for name, _ in wanted), headers={"User-Agent": "Mozilla/5.0"})
    icons = json.load(urllib.request.urlopen(request, timeout=30))["icons"]
    return [[icons[name]["body"], ink] for name, ink in wanted]


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    page.goto(os.environ.get("KHELO_URL", "http://127.0.0.1:8080"))
    for theme in THEMES:
        sheet, label = page.evaluate(PRINT, [drawings_of(theme), ON_LABEL[theme]])
        (FOLDER / f"{theme}.webp").write_bytes(base64.b64decode(sheet))
        (FOLDER / f"{theme}-label.webp").write_bytes(base64.b64decode(label))
        print(theme, (FOLDER / f"{theme}.webp").stat().st_size // 1024, "KB")
    browser.close()
