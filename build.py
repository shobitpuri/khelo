"""Builds server/public/index.html: the menu, every game and online play in one file."""
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "src"
OUT = ROOT / "server" / "public" / "index.html"
GAMES = {
    "ludo": ("Ludo", "ludo-v1"),
    "snakes": ("Snakes & Ladders", "snakes-v1"),
    "business": ("Business", "business-v1"),
    "chess": ("Chess", "chess-v1"),
    "wordtiles": ("Word Tiles", "words-v1"),
    "checkers": ("Chinese Checkers", "checkers-v1"),
    "connect4": ("Connect 4", "connect4-v1"),
    "clash": ("Colour Clash", "clash-v1"),
    "bluff": ("Bluff", "bluff-v1"),
    "donkey": ("Donkey", "donkey-v1"),
    "tambola": ("Tambola", "tambola-v1"),
    "seep": ("Seep", "seep-v1"),
}
ONLINE = SOURCE / "online"
GAME_DIR = SOURCE / "games"
ONLINE_MODULES = ["core", "tv", "phone", "boards", "sheets", "routing"]
ONLINE_GAME_CSS = """
:host(.online) .gamebody{pointer-events:none}
:host(.online) #setup{display:none!important}
:host(.online) #homeBtn,:host(.online) header button,:host(.online) header .btn{visibility:hidden}
:host(.online) .overlay button,:host(.online) .overlay .backlink,:host(.online) .overlay .btnrow{display:none}
:host(.online) #hint,:host(.online) #drops,:host(.online) #acts{visibility:hidden}
:host(.online) #rack,:host(.online) .ctrls{display:none}
:host(.online) #undoBtn,:host(.online) #againBtn,:host(.online) #flipBtn,:host(.online) #drawBtn,:host(.online) #resignBtn{display:none!important}
:host(.mirror) header,:host(.mirror) .bar{display:none!important}
:host(.mirror) #setup,:host(.mirror) #over,:host(.mirror) #rules,:host(.mirror) #ask,:host(.mirror) .toast,:host(.mirror) #confetti{display:none!important}
:host(.mirror) #undoBtn,:host(.mirror) #againBtn,:host(.mirror) #flipBtn,:host(.mirror) #drawBtn,:host(.mirror) #resignBtn,:host(.mirror) #acts{display:none!important}
:host(.mirror.watch) .gamebody{pointer-events:none}
:host(.mirror) .gamebody{min-height:0!important}
"""


def replace_all(text, old, new, expected=None):
    count = text.count(old)
    if expected is not None and count != expected:
        raise SystemExit(f"expected {expected} of {old!r}, found {count}")
    if count == 0:
        raise SystemExit(f"missing {old!r}")
    return text.replace(old, new)


def split_page(html):
    head = html[html.index("<head>"):html.index("</head>")]
    head_css = "\n".join(re.findall(r"<style>(.*?)</style>", head, re.S))
    body = html[html.index("<body>") + len("<body>"):html.index("</body>")]
    script = re.search(r"<script>(.*?)</script>", body, re.S).group(1)
    markup = re.sub(r"<script>.*?</script>", "", body, flags=re.S)
    return head_css, markup, script


def scope_css(css):
    css = replace_all(css, ":root{", ":host{display:block;")
    css = replace_all(css, "html{background:#2a1b11}", "", 1)
    css = replace_all(css, "body{margin:0;", ".gamebody{margin:0;", 1)
    return css


def scope_script(js):
    js = replace_all(js, "const online = { active: false, changed() {}, event() {} };",
                     "const online = ctx.online || { active: false, changed() {}, event() {} };", 1)
    js = replace_all(js, "const $ = id => document.getElementById(id);", "const $ = id => root.getElementById(id);", 1)
    js = replace_all(js, "document.querySelectorAll(", "root.querySelectorAll(")
    if "document.body.appendChild(" in js:
        js = js.replace("document.body.appendChild(", "root.querySelector('.gamebody').appendChild(")
    if "document.elementFromPoint(" in js:
        js = js.replace("document.elementFromPoint(", "root.elementFromPoint(")
    js = replace_all(js, """function goHome() {
  if (window.parent !== window) window.parent.postMessage({ type: 'open-menu' }, '*');
  else location.href = 'index.html';
}""", """function goHome() {
  ctx.home();
}""", 1)
    js = replace_all(js, "  window.claude?.hot?.snapshot?.(() => S);\n", "", 1)
    js = replace_all(js, "window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});",
                     "ctx.boot = () => start({});\nctx.resume = () => render();", 1)
    js = replace_all(js, "document.addEventListener('keydown', e => {",
                     "document.addEventListener('keydown', e => {\n    if (!ctx.active()) return;", 1)
    if "const t = e.target;" in js:
        js = js.replace("const t = e.target;", "const t = e.composedPath()[0];")
    if "if (e.target.matches('input, textarea, select, button')) return;" in js:
        js = js.replace("if (e.target.matches('input, textarea, select, button')) return;",
                        "if (e.composedPath()[0].matches('input, textarea, select, button')) return;")
    js = replace_all(js, "function scheduleCpu() {\n  clearTimeout(cpuTimer);",
                     "function scheduleCpu() {\n  clearTimeout(cpuTimer);\n  if (!ctx.active()) return;", 1)
    if "return G && G.clock && !G.result && G.moves.length > 0 && !anyOpen();" in js:
        js = js.replace("return G && G.clock && !G.result && G.moves.length > 0 && !anyOpen();",
                        "return G && G.clock && !G.result && G.moves.length > 0 && !anyOpen() && ctx.active();")
    leftovers = re.findall(r"document\.(?!createElement|addEventListener\('keydown')[a-zA-Z]+", js)
    if leftovers:
        raise SystemExit(f"unscoped document calls: {leftovers}")
    if "window.parent" in js or "claude?.hot" in js:
        raise SystemExit("leftover iframe or hot-reload code")
    return js


def game_page(game):
    page = (GAME_DIR / f"{game}.html").read_text()
    for name in re.findall(r"<!-- @kit ([a-z.]+) -->|/\* @kit ([a-z.]+) \*/", page):
        file = name[0] or name[1]
        kit = (GAME_DIR / "kit" / file).read_text()
        page = page.replace(f"<!-- @kit {file} -->", kit).replace(f"/* @kit {file} */", kit)
    if game == "wordtiles":
        words = (GAME_DIR / "words" / "words.front.gz.b64").read_text().strip()
        page = replace_all(page, "'__WORD_DATA__'", "'" + words + "'", 1)
    return page


def check_scripts(html):
    """Refuses to write a page whose scripts don't parse (needs Node)."""
    if not shutil.which("node"):
        return
    checker = "const html = require('fs').readFileSync(0, 'utf8'); const re = /<script>([\\s\\S]*?)<\\/script>/g; let m, n = 0, bad = 0; while ((m = re.exec(html))) { n++; try { new Function(m[1]); } catch (e) { bad++; console.error('script ' + n + ': ' + e.message); } } process.exit(bad ? 1 : 0);"
    result = subprocess.run(["node", "-e", checker], input=html, text=True, capture_output=True)
    if result.returncode:
        raise SystemExit("build stopped, a script does not parse:\n" + result.stderr)


def build():
    shell = (SOURCE / "shell" / "index.html").read_text()
    templates = []
    scripts = []
    for game in GAMES:
        head_css, markup, script = split_page(game_page(game))
        markup = re.sub(r"<style>(.*?)</style>", lambda m: "<style>" + m.group(1) + "</style>", markup, flags=re.S)
        template = f"<style>{scope_css(head_css)}{ONLINE_GAME_CSS}</style>\n<div class=\"gamebody\">{markup}</div>"
        template = template.replace(":root{", ":host{display:block;")
        templates.append(f'<template id="tpl-{game}">\n{template}\n</template>')
        scripts.append(f"<script>\nGAME_CODE.{game} = function (root, ctx) {{\n{scope_script(script)}\n}};\n</script>")

    shell = replace_all(shell, """.stage{position:fixed;inset:0;z-index:10;background:#2a1b11}
.stage[hidden]{display:none}
.stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.stage iframe[hidden]{display:none}""", """.gamehost[hidden]{display:none}""", 1)
    shell = replace_all(shell, '<div class="stage" id="stage" hidden></div>',
                        '<div id="stage"></div>\n' + (ONLINE / "online.html").read_text(), 1)
    shell = replace_all(shell, "</style>\n\n<main", "</style>\n<style>\n" + (ONLINE / "online.css").read_text() + "</style>\n\n<main", 1)
    shell = replace_all(shell, '\n  <div class="games">', """
  <section class="olstrip" id="onlineStrip" hidden>
    <div><h2>Big picture mode</h2><p>Put the game on a TV or laptop and play with your phones as controllers. Everyone sees the board on their phone too: no app, no sign-up.</p></div>
    <div class="olbtns"><a class="olbtn" href="#big">Start big picture mode</a><a class="olbtn alt" href="#join">Join from my phone</a></div>
  </section>
  <div class="games">""", 1)
    online_js = "\n".join((ONLINE / "modules" / f"{name}.js").read_text() for name in ONLINE_MODULES)
    shell_script_start = shell.index("<script>")
    shell_script_end = shell.index("</script>") + len("</script>")
    new_shell_script = """<script>
window.GAME_CODE = {};
</script>
<script>
""" + (ONLINE / "qrcode.js").read_text() + """
</script>
""" + "\n".join(templates) + "\n" + "\n".join(scripts) + """
<script>
{
const GAMES = {
""" + ",\n".join(f"  {game}: {{ title: '{title}', key: '{key}' }}" for game, (title, key) in GAMES.items()) + """
};
const menu = document.getElementById('menu');
const stage = document.getElementById('stage');
let current = '';

function inProgress(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    const g = saved && saved.game;
    return !!(g && !g.over && !g.result);
  } catch (e) {
    return false;
  }
}

function markSaved() {
  for (const id in GAMES) {
    const card = document.getElementById('card-' + id);
    const saved = inProgress(GAMES[id].key);
    card.classList.toggle('saved', saved);
    card.querySelector('[data-label]').textContent = saved ? 'Continue' : 'Play';
  }
}

function setHash(id) {
  try {
    if (location.hash.slice(1) !== id) location.hash = id;
  } catch (e) {}
}

function mount(id) {
  const game = GAMES[id];
  const host = document.createElement('div');
  host.className = 'gamehost';
  host.id = 'game-' + id;
  stage.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.appendChild(document.getElementById('tpl-' + id).content.cloneNode(true));
  game.host = host;
  game.ctx = {
    active: () => current === id,
    home: () => {
      showView('');
      setHash('');
    }
  };
  window.GAME_CODE[id](root, game.ctx);
  game.ctx.boot();
}

function showView(id) {
  current = GAMES[id] ? id : '';
  for (const key in GAMES) {
    if (GAMES[key].host) GAMES[key].host.hidden = key !== current;
  }
  if (current) {
    const game = GAMES[current];
    menu.hidden = true;
    document.title = game.title;
    window.scrollTo(0, 0);
    if (game.host) game.ctx.resume();
    else mount(current);
  } else {
    menu.hidden = false;
    document.title = 'Board games';
    window.scrollTo(0, 0);
    markSaved();
  }
}

document.querySelectorAll('[data-game]').forEach(card => {
  card.addEventListener('click', e => {
    e.preventDefault();
    const id = card.dataset.game;
    showView(id);
    setHash(id);
  });
});

/* ---------- online play: a TV screen plus phone controllers ---------- */
const Online = (() => {
""" + online_js + """
  return { route, available: () => available };
})();

if (/[?&]test\\b/.test(location.search)) window.__khelo = { ctx: id => { if (!GAMES[id].host) mount(id); return GAMES[id].ctx; } };

window.addEventListener('hashchange', () => {
  if (Online.route()) return;
  const id = location.hash.slice(1);
  if (id !== current) showView(id);
});
if (!Online.route()) showView(location.hash.slice(1));
}
</script>"""
    shell = shell[:shell_script_start] + new_shell_script + shell[shell_script_end:]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    check_scripts(shell)
    OUT.write_text(shell)
    print(f"wrote {OUT} ({len(shell) // 1024} KB)")


build()
