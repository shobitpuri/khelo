"""A friend in another city: uneven delays and short freezes, and still every move is seen."""
import statistics
import sys
from difflib import SequenceMatcher
from helpers import *

SECONDS = int(os.environ.get("SECONDS", "40"))
FAR = """
let seed = 11, last = 0, calm = 5000;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
window.freezes = 0;
window.WebSocket = class extends WebSocket {
  set onmessage(listener) {
    const queue = [];
    super.onmessage = event => {
      queue.push(event);
      const now = performance.now();
      let due = now + 60 + 500 * random() * random();
      if (now > calm) { due += 1500 + 1500 * random(); calm = now + 7000 + 4000 * random(); window.freezes++; }
      last = Math.max(last, due);
      setTimeout(() => listener(queue.shift()), last - now);
    };
  }
};
"""
WATCH = """token => {
  window.jumps = []; window.steps = []; window.banners = [];
  const root = document.querySelector('.gamehost.device').shadowRoot;
  const placeOf = el => [el.style.left, el.style.top].map(at => parseFloat(at) / 100 * window.across);
  const inYard = ([x, y]) => window.across === 15 && (x < 6 || x > 9) && (y < 6 || y > 9);
  const before = new Map([...root.querySelectorAll(token)].map(el => [el, placeOf(el)]));
  new MutationObserver(changes => {
    for (const el of new Set(changes.map(change => change.target))) {
      if (!el.matches || !el.matches(token)) continue;
      const was = before.get(el), is = placeOf(el);
      before.set(el, is);
      if (!was) continue;
      const far = Math.hypot(is[0] - was[0], is[1] - was[1]);
      if (far > 0.6) window.steps.push(far);
      if (far > 1.9 && !inYard(was) && !el.matches('.climb, .slide, .sent, .jump')) window.jumps.push(+far.toFixed(1));
    }
  }).observe(root, { subtree: true, attributes: true, attributeFilter: ['style'] });
}"""
HEARD = """
window.sounds = [];
const start = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function (...args) {
  window.sounds.push([this.buffer.duration, performance.now()]);
  return start.apply(this, args);
};
"""
SEEN = """() => {
  window.banners = [];
  const band = document.querySelector('.gamehost.device').shadowRoot.querySelector('.bigmoment');
  new MutationObserver(() => {
    if (!band.hidden && !band.matches('.leaving')) window.banners.push(performance.now());
  }).observe(band, { attributes: true, attributeFilter: ['hidden'] });
}"""
NOTES = """() => {
  window.notes = [];
  const root = document.querySelector('.gamehost.device').shadowRoot;
  const status = root.getElementById('stext') || root.getElementById('status');
  const look = () => {
    const text = status.textContent.trim();
    if (text && text !== (notes.at(-1) || [])[0]) notes.push([text, Date.now()]);
  };
  new MutationObserver(look).observe(root, { subtree: true, childList: true, characterData: true });
}"""
LONG_SOUNDS = """async () => {
  const audio = new OfflineAudioContext(1, 1, 48000);
  const lengthOf = async name => (await audio.decodeAudioData(await (await fetch(`/sounds/${name}-1.mp3`)).arrayBuffer())).duration;
  return Promise.all(['good', 'big'].map(lengthOf));
}"""
CPU = """async () => {
  const { tv, setCpuFor, hostCommand } = await import('/online/tv.js');
  hostCommand({ cmd: 'speed', speed: 'fast' });
  tv.seats.filter(s => !s.cpu).forEach(s => setCpuFor(s.id, true));
}"""
BOARDS = {"Snakes & Ladders": (".tok", 10), "Ludo": (".tok", 15), "Business": (".tok", 10)}
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def a_page(browser, script=""):
    context = browser.new_context(viewport={"width": 900, "height": 800}, service_workers="block")
    context.add_init_script("localStorage.setItem('khelo-cpu-speed', 'fast');" + HEARD + script)
    page = context.new_page()
    watch(page, "page")
    return page


def open_room(browser, title):
    host = a_page(browser)
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    guest = a_page(browser, FAR)
    guest.goto(f"{BASE}/?room={host.text_content('.phinvite b')}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    wait_text(guest, "You're in", timeout=20000)
    tap(host, title)
    host.wait_for_timeout(600)
    more = host.locator("button[aria-label='One more CPU player']:not([disabled])")
    while host.locator(".pherr").count() and more.count():
        more.click()
        host.wait_for_timeout(200)
    tap(host, "Start " + title)
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=30000)
    return host, guest


def start_cpus(host):
    next(f for f in host.frames if "table" in f.url and f != host.main_frame).evaluate(CPU)


def tokens_walk(browser, title):
    token, across = BOARDS[title]
    host, guest = open_room(browser, title)
    for page in (host, guest):
        page.evaluate(f"window.across = {across}")
        page.evaluate(WATCH, token)
    start_cpus(host)
    host.wait_for_timeout(SECONDS * 1000)
    near, far = (page.evaluate("[jumps, steps.length]") for page in (host, guest))
    check(f"{title}: no token jumps on the host's device", len(near[0]) == 0, near[0][:6])
    check(f"{title}: no token jumps far away, through {guest.evaluate('freezes')} freezes", len(far[0]) == 0, f"{len(far[0])} jumps: {far[0][:6]}")
    check(f"{title}: far away you see every step", far[1] >= near[1] * 0.88, f"{far[1]} of {near[1]} steps")
    host.context.close()
    guest.context.close()


def meaning(text):
    words = re.sub(r"[^a-z0-9 ]", " ", text.lower().replace("'s", "").replace("\u2019s", "")).split()
    return " ".join(word.rstrip("s") for word in words if word not in ("you", "your", "asha", "ravi", "it"))


def story_is_told(browser, title):
    host, guest = open_room(browser, title)
    for page in (host, guest):
        page.evaluate(NOTES)
    start_cpus(host)
    host.wait_for_timeout(SECONDS * 1000)
    near = host.evaluate("notes.filter(([, at]) => at < Date.now() - 4000)")
    far = guest.evaluate("notes")
    match = SequenceMatcher(None, [meaning(text) for text, _ in near], [meaning(text) for text, _ in far], autojunk=False)
    pairs = [(a + k, b + k) for a, b, size in match.get_matching_blocks() for k in range(size)]
    missed = [near[i][0] for i in set(range(len(near))) - {a for a, _ in pairs}]
    behind = [far[b][1] - near[a][1] for a, b in pairs]
    check(f"{title}: far away you read the whole story, through {guest.evaluate('freezes')} freezes", len(near) > 2 and len(missed) <= len(near) * 0.12, f"{len(missed)} of {len(near)} missed: {missed[:4]}")
    check(f"{title}: and stay close behind", behind and statistics.median(behind) < 1500 and max(behind) < 7000, f"usually {statistics.median(behind or [0]):.0f} ms, at worst {max(behind or [0])} ms")
    print(f"     usually {statistics.median(behind or [0]):.0f} ms behind, at worst {max(behind or [0])} ms")
    host.context.close()
    guest.context.close()


def banners_heard(browser):
    host, guest = open_room(browser, "Snakes & Ladders")
    guest.locator(".gamehost.device #soundBtn").click()
    guest.evaluate(SEEN)
    start_cpus(host)
    guest.wait_for_function("banners.length > 2", timeout=80000)
    guest.wait_for_timeout(300)
    seen, heard = guest.evaluate("[banners, sounds]")
    good_and_bad = guest.evaluate(LONG_SOUNDS)
    calls = [at for length, at in heard if any(abs(length - known) < 0.02 for known in good_and_bad)]
    late = [min((abs(at - banner) for at in calls), default=9999) for banner in seen]
    check(f"all {len(seen)} banners far away start with their sound", all(gap < 60 for gap in late), [round(gap) for gap in late])
    extra = [at for at in calls if all(abs(at - banner) > 60 for banner in seen)]
    check("and that sound never plays without a banner", not extra, len(extra))


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        for title in sys.argv[1:] or [*BOARDS, "banners"]:
            if title == "banners":
                banners_heard(browser)
            elif title in BOARDS:
                tokens_walk(browser, title)
            else:
                story_is_told(browser, title)
    sys.exit(1 if problems else 0)
