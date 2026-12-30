"""Prints the animals and characters on blank Mahjong tiles: web/games/mahjong/themes/faces.webp, and its small picture.

Run it after changing web/app/portraits.js, with the server on port 8080: python3 tools/mahjong_theme.py
"""
import base64
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

FOLDER = Path(__file__).parent.parent / "web/games/mahjong/themes"
PRINT = """async () => {
  const { PORTRAITS, colourOfPortrait, portraitArt } = await import('/app/portraits.js');
  const looks = getComputedStyle(document.documentElement);
  const inked = text => text.replace(/var\\((--[\\w-]+)\\)/g, (_, name) => looks.getPropertyValue(name).trim());
  const load = url => new Promise((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = url; });
  const set = await load('/games/mahjong/tiles.webp');
  const [WIDE, TALL] = [set.width / 7, set.height / 6];
  const W = 200, H = Math.round(W * TALL / WIDE);
  const face = { x: W * 0.075, y: H * 0.125, w: W * 0.755, h: H * 0.81 };

  /* The white dragon with its frame painted over is a blank tile. */
  const blank = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ink = blank.getContext('2d');
  ink.drawImage(set, 5 * WIDE, 4 * TALL, WIDE, TALL, 0, 0, W, H);
  const [r, g, b] = ink.getImageData(Math.round(face.x + 3), Math.round(face.y + face.h / 2), 1, 1).data;
  ink.fillStyle = `rgb(${r},${g},${b})`;
  ink.beginPath();
  ink.roundRect(face.x, face.y, face.w, face.h, 14);
  ink.fill();

  async function printed(name) {
    const tile = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const pen = tile.getContext('2d');
    pen.drawImage(blank, 0, 0);
    const art = await load('data:image/svg+xml,' + encodeURIComponent(inked(portraitArt(name)).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"')));
    const [w, h] = [face.w - 14, face.h - 14];
    const [x, y] = [face.x + 7, face.y + 7];
    pen.save();
    pen.beginPath();
    pen.roundRect(x, y, w, h, 12);
    pen.clip();
    pen.fillStyle = inked(`var(--label-${colourOfPortrait(name)})`);
    pen.fillRect(x, y, w, h);
    pen.drawImage(art, x, y + h - w, w, w);
    pen.restore();
    return tile;
  }

  const sheet = Object.assign(document.createElement('canvas'), { width: W * 6, height: H * 6 });
  const tiles = await Promise.all(PORTRAITS.map(printed));
  tiles.forEach((tile, k) => sheet.getContext('2d').drawImage(tile, (k % 6) * W, Math.floor(k / 6) * H));
  const label = Object.assign(document.createElement('canvas'), { width: 240, height: 200 });
  const at = label.getContext('2d');
  at.drawImage(tiles[PORTRAITS.indexOf('tiger')], 8, 22, 128, 128 * H / W);
  at.drawImage(tiles[PORTRAITS.indexOf('nani')], 106, 22, 128, 128 * H / W);
  return [sheet, label].map(canvas => canvas.toDataURL('image/webp', 0.9).split(',')[1]);
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page()
    page.goto(os.environ.get("KHELO_URL", "http://127.0.0.1:8080"))
    sheet, label = page.evaluate(PRINT)
    (FOLDER / "faces.webp").write_bytes(base64.b64decode(sheet))
    (FOLDER / "faces-label.webp").write_bytes(base64.b64decode(label))
    print("faces.webp", (FOLDER / "faces.webp").stat().st_size // 1024, "KB")
    browser.close()
