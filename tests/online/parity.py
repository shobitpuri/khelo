"""Hosted games and big picture feel like normal play: the same sounds, banners and pace, even over a bad network."""
import subprocess
from real_net import *

MOST_SECONDS = int(os.environ.get("SECONDS", "85"))
RECORD = """(() => {
  window.log = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) { log.push(['sound', this.buffer.duration.toFixed(2), performance.now()]); return start.apply(this, args); };
  new MutationObserver(() => {
    for (const host of document.querySelectorAll('.gamehost')) {
      const band = host.shadowRoot && host.shadowRoot.querySelector('.bigmoment');
      if (!band || band.watched) continue;
      band.watched = true;
      let up = false;
      new MutationObserver(() => {
        const now = !band.hidden;
        if (now && !up) log.push(['banner', band.querySelector('b').textContent, performance.now()]);
        up = now;
      }).observe(band, { attributes: true, attributeFilter: ['hidden'] });
    }
  }).observe(document, { subtree: true, childList: true });
})(); localStorage.setItem('khelo-cpu-speed', 'fast');"""
SOUND_LENGTHS = """async () => {
  const audio = new OfflineAudioContext(1, 1, 48000);
  const lengthOf = async file => (await audio.decodeAudioData(await (await fetch('/sounds/' + file)).arrayBuffer())).duration.toFixed(2);
  return { dice: await lengthOf('dice-1.mp3'), piece: await lengthOf('piece-1.mp3') };
}"""


def quiet_page(browser, name, size):
    page = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=True, service_workers="block").new_page()
    watch(page, name)
    page.on("crash", lambda *_: errors.append(f"{name}: page crashed"))
    page.add_init_script(RECORD)
    return page


def pace(log, lengths):
    """Median ms between two hops of a token, and from the dice to the first hop."""
    sounds = [(name, at) for kind, name, at in log if kind == "sound"]
    hops = [b[1] - a[1] for a, b in zip(sounds, sounds[1:]) if a[0] == b[0] == lengths["piece"] and b[1] - a[1] < 700]
    rolls = [b[1] - a[1] for a, b in zip(sounds, sounds[1:]) if a[0] == lengths["dice"] and b[0] == lengths["piece"]]
    return (median(hops) if hops else 0), (min(rolls) if rolls else 0)


def listen(readers, enough):
    """Chance decides how soon things happen: listen until every screen has shown enough."""
    ends = time.time() + MOST_SECONDS
    while time.time() < ends:
        logs = {name: page.evaluate("log") for name, page in readers.items()}
        if all(enough(log) for log in logs.values()):
            break
        time.sleep(1)
    return logs


def one_screen(browser, game):
    page = quiet_page(browser, "one screen", (900, 900))
    page.goto(f"{BASE}/#{game}")
    page.locator(f"#game-{game} #setup .primary").wait_for()
    for button in page.locator(f"#game-{game} [data-kind=cpu][aria-pressed=false]").all():
        button.click()
    page.locator(f"#game-{game} #setup .primary").click()
    return page


def room_games(browser, title):
    host, code = host_a_room(browser)
    guest = quiet_page(browser, "guest", (390, 844))
    guest.goto(f"{NET}/?room={code}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    guest.wait_for_function("() => /You're in/.test(document.body.innerText)", timeout=20000)
    tap(host, title)
    tap(host, "Start " + title)
    guest.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
    guest.locator(".gamehost.device #soundBtn").click()
    return host, guest


def screen_games(browser, title):
    tv = quiet_page(browser, "tv", (1600, 900))
    tv.goto(NET + "/#big")
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)", timeout=20000)
    tv.mouse.click(5, 5)
    asha = join(browser, tv.text_content("#tvCode"), "Asha")
    ravi = join(browser, tv.text_content("#tvCode"), "Ravi")
    tap(asha, title)
    tap(asha, "Start " + title)
    tv.wait_for_function("document.querySelector('.tvframe').contentDocument.querySelector('.gamehost')", timeout=20000)
    return tv, asha


def ludo(browser):
    alone = one_screen(browser, "ludo")
    host, guest = room_games(browser, "Ludo")
    tv, asha = screen_games(browser, "Ludo")
    host.evaluate(CPUS)
    asha.evaluate(CPUS)
    lengths = alone.evaluate(SOUND_LENGTHS)
    logs = listen({"one screen": alone, "hosted game": guest, "big picture": tv.frames[1]}, lambda log: all(pace(log, lengths)) and len([row for row in log if row[1] == lengths["piece"]]) > 12)
    hop, roll = pace(logs["one screen"], lengths)
    check(f"Ludo on one screen: a hop takes {hop:.0f} ms, dice to first hop {roll:.0f} ms", 240 < hop < 340 and roll > 700, [hop, roll])
    for name in ("hosted game", "big picture"):
        its_hop, its_roll = pace(logs[name], lengths)
        check(f"Ludo {name}: the same pace ({its_hop:.0f} ms, {its_roll:.0f} ms)", abs(its_hop - hop) < 35 and abs(its_roll - roll) < 220, [its_hop, its_roll])
        kinds = {row[1] for row in logs[name] if row[0] == "sound"}
        check(f"Ludo {name}: dice and tokens are heard", {lengths["dice"], lengths["piece"]} <= kinds, kinds)
    for page in (alone, host, guest, tv, asha):
        page.context.close()


def clash(browser):
    host, guest = room_games(browser, "Colour Clash")
    tv, asha = screen_games(browser, "Colour Clash")
    host.evaluate(CPUS)
    asha.evaluate(CPUS)
    logs = listen({"hosted game": guest, "big picture": tv.frames[1]}, lambda log: any(row[0] == "banner" for row in log) and len(log) > 10)
    for name, log in logs.items():
        sounds = sum(row[0] == "sound" for row in log)
        banners = [row[1] for row in log if row[0] == "banner"]
        check(f"Colour Clash {name}: cards are heard ({sounds}) and big moments shown ({len(banners)})", sounds > 8 and len(banners) > 0, [sounds, banners])
        late = [min((abs(row[2] - other[2]) for other in log if other[0] == "sound"), default=9999) for row in log if row[0] == "banner"]
        check(f"Colour Clash {name}: every banner starts with its sound", all(gap < 60 for gap in late), late)
    for page in (host, guest, tv, asha):
        page.context.close()


GAMES = {"ludo": ludo, "clash": clash}

if __name__ == "__main__":
    net = subprocess.Popen(["node", "tools/bad_net.mjs", str(PORT), "8080", str(ONE_WAY)])
    time.sleep(0.8)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
            for game in sys.argv[1:] or GAMES:
                GAMES[game](browser)
    finally:
        net.terminate()
    import real_net
    sys.exit(1 if real_net.problems else 0)
