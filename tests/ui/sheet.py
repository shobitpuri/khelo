import sys
from pathlib import Path
from PIL import Image, ImageDraw

files = sys.argv[3:]
out = sys.argv[1]
cols = int(sys.argv[2])
thumbs = []
for f in files:
    im = Image.open(f).convert("RGB")
    scale = 420 / im.width if im.width > im.height else 260 / im.width
    im = im.resize((int(im.width * scale), int(im.height * scale)))
    thumbs.append((Path(f).stem, im))
w = max(t.width for _, t in thumbs)
h = max(t.height for _, t in thumbs) + 18
rows = (len(thumbs) + cols - 1) // cols
sheet = Image.new("RGB", (cols * w, rows * h), "white")
draw = ImageDraw.Draw(sheet)
for k, (name, t) in enumerate(thumbs):
    x, y = (k % cols) * w, (k // cols) * h
    sheet.paste(t, (x, y + 18))
    draw.text((x + 4, y + 3), name, fill="black")
sheet.save(out)
