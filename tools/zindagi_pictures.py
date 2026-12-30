"""Writes the pictures of Zindagi, web/games/zindagi/art.js, in Khelo's own colours.

They are drawn by the OpenMoji project (CC BY-SA 4.0): flat, with an ink outline, like the labels.
Run it after changing a name or a colour here: python3 tools/zindagi_pictures.py
"""
import json
import re
import urllib.request
from pathlib import Path

DRAWINGS = "https://api.iconify.design/openmoji.json?icons="
FILE = Path(__file__).parent.parent / "web/games/zindagi/art.js"

PICTURES = {
    "abacus": "abacus", "apple": "red-apple", "auto": "auto-rickshaw", "baby": "baby", "balloon": "balloon", "beach": "beach-with-umbrella",
    "boat": "canoe", "bolt": "high-voltage", "bottle": "baby-bottle", "boxes": "bento-box", "camel": "camel",
    "camera": "camera", "candle": "candle", "cap": "graduation-cap", "cat": "cat", "chair": "couch-and-lamp", "chart": "chart-increasing",
    "city": "cityscape", "cloud": "cloud", "clover": "four-leaf-clover", "cow": "cow", "crane": "building-construction", "cricket": "cricket-game",
    "cup": "hot-beverage", "curry": "curry-rice", "dance": "mirror-ball", "dice": "game-die", "dog": "dog", "elephant": "elephant",
    "firecracker": "firecracker", "fish": "tropical-fish", "flag": "chequered-flag", "flats": "houses", "fort": "castle", "gift": "wrapped-gift",
    "glasses": "sunglasses", "goat": "goat", "guitar": "guitar", "headphone": "headphone", "heart": "red-heart", "hospital": "hospital",
    "house": "house-with-garden", "hut": "hut", "jar": "jar", "kite": "kite", "laptop": "laptop", "light": "vertical-traffic-light", "lotus": "lotus",
    "mask": "performing-arts", "mic": "microphone", "moon": "crescent-moon", "mountain": "mountain", "noodles": "steaming-bowl",
    "office": "office-building", "oldhouse": "derelict-house", "palm": "palm-tree", "parrot": "parrot", "paw": "paw-prints", "peacock": "peacock",
    "phone": "mobile-phone", "pigeon": "dove", "pine": "evergreen-tree", "plane": "airplane", "plate": "fork-and-knife-with-plate",
    "popcorn": "popcorn", "pram": "baby-symbol", "rabbit": "rabbit", "rain": "cloud-with-rain", "receipt": "receipt", "ribbon": "reminder-ribbon",
    "ring": "ring", "robot": "robot", "rocket": "rocket", "sail": "sailboat", "sari": "sari", "scales": "balance-scale", "school": "school",
    "scooter": "motor-scooter", "ship": "passenger-ship", "sleep": "bed", "stadium": "stadium", "stethoscope": "stethoscope", "sunflower": "sunflower",
    "tea": "teapot", "temple": "hindu-temple", "tent": "circus-tent", "tractor": "tractor", "train": "locomotive", "tree": "deciduous-tree", "trophy": "trophy", "tulip": "tulip",
    "turtle": "turtle", "tv": "television", "video": "video-camera", "whale": "spouting-whale", "wheel": "ferris-wheel",
}

# Their colours, and ours by name from themes.css.
COLOURS = {
    "#000": "ink", "#3f3f3f": "ink", "#fff": "paper", "#d0cfce": "grey", "#9b9b9a": "grey",
    "#fcea2b": "gold", "#f1b31c": "orange", "#f4aa41": "orange", "#e27022": "red", "#ea5a47": "red", "#d22f27": "rani",
    "#92d3f5": "sea", "#61b2e4": "teal", "#1e50a0": "navy", "#b1cc33": "green", "#5c9e31": "green",
    "#a57939": "skin-2", "#6a462f": "brown", "#b399c8": "grey", "#8967aa": "navy", "#ffa7c0": "pink", "#e67a94": "rani",
}

# What looks better, or more like home, in another colour.
REPAINT = {
    "auto": {"#fff": "gold", "#6a462f": "green", "#d0cfce": "paper"},
    "baby": {"#fcea2b": "skin-1", "#f1b31c": "skin-2", "#92d3f5": "gold", "#61b2e4": "orange"},
    "bolt": {"#fcea2b": "paper"},
    "city": {"#d0cfce": "sea", "#9b9b9a": "teal"},
    "cloud": {"#d0cfce": "paper"},
    "dice": {"#d0cfce": "paper", "#9b9b9a": "grey"},
    "fort": {"#d0cfce": "skin-1", "#9b9b9a": "skin-2"},
    "heart": {"#ea5a47": "red", "#d22f27": "red"},
    "office": {"#d0cfce": "gold", "#9b9b9a": "orange"},
    "phone": {"#d0cfce": "sea", "#3f3f3f": "navy"},
    "plane": {"#d0cfce": "paper", "#9b9b9a": "sea"},
    "plate": {"#d0cfce": "paper"},
    "receipt": {"#d0cfce": "paper"},
    "ring": {"#d0cfce": "gold", "#9b9b9a": "orange"},
    "robot": {"#d0cfce": "sea", "#9b9b9a": "teal"},
    "sail": {"#92d3f5": None},
    "sari": {"#b399c8": "gold", "#8967aa": "orange"},
    "scales": {"#d0cfce": "gold", "#9b9b9a": "orange"},
    "ship": {"#92d3f5": None, "#61b2e4": None},
    "tea": {"#d0cfce": "red", "#9b9b9a": "rani"},
    "video": {"#d0cfce": "red", "#9b9b9a": "grey"},
}

# A coin of our own: theirs has a 1 on it.
RUPEE = '''<circle cx="38" cy="38" r="25" fill="#f1b31c"/><circle cx="34" cy="34" r="25" fill="#fcea2b"/><path fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.6 51.300A25 25 0 1 0 51.300 15.600"/><circle cx="34" cy="34" r="25" fill="none" stroke="#000" stroke-width="2"/><path fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="4" d="M24 21h20M24 29h20M24 21h6c11 0 11 16 0 16h-6l15 12"/>'''


def download():
    names = sorted(set(PICTURES.values()))
    found = {}
    for start in range(0, len(names), 40):
        url = DRAWINGS + ",".join(names[start:start + 40])
        answer = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30))
        found.update({name: icon["body"] for name, icon in answer["icons"].items()})
    return found


def painted(name, body):
    own = {**COLOURS, **REPAINT.get(name, {})}
    ours = lambda colour: f"var(--art-{own[colour]})" if own[colour] else "none"
    body = re.sub(r"#[0-9a-fA-F]{3,6}\b", lambda found: ours(found[0].lower()), body)
    body = body.replace("currentColor", "var(--art-ink)")
    return re.sub(r"(\.\d\d)\d+", r"\1", body)


bodies = download()
drawings = {name: painted(name, bodies[theirs]) for name, theirs in PICTURES.items()}
drawings["rupee"] = painted("rupee", RUPEE)
lines = [f"  {name}: {json.dumps(drawings[name]).replace(chr(92) + chr(34), chr(34)).replace(chr(39), '')[1:-1].join(chr(39) * 2)}" for name in sorted(drawings)]
FILE.write_text("/* Written by tools/zindagi_pictures.py. Drawings: OpenMoji, CC BY-SA 4.0, in our own colours. */\n\nexport const ART = {\n" + ",\n".join(lines) + "\n};\n", encoding="utf-8", newline="\n")
print(len(drawings), "pictures,", FILE.stat().st_size // 1024, "KB")
