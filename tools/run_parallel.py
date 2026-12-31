"""Runs the whole suite side by side. Failures run again alone, to rule out a busy computer.

python3 tools/run_parallel.py [part of a name ...]
"""
import json
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGS = "C:/tmp/khelo-tests" if os.name == "nt" else "/tmp/khelo-tests"
STATE = "docs/redesign/STATE.md"
GAMES = "ludo snakes business chess partychess wordtiles checkers connect4 clash bluff donkey tambola seep teendopaanch teenpatti poker npat tictactoe rmcs dots hangman atlas mahjong solitaire marbles sudoku queens crossword tippy zindagi imposter".split()
PARTY = "tictactoe dots rmcs hangman atlas npat".split()
SCRIPTS = """offline/party_games online/bigpicture offline/game_feel offline/new_games offline/setup_screens offline/menu_single
offline/chess_ui offline/business_scenarios online/loading online/back_button online/lobby_steady
online/table online/join_card online/mute online/room_look online/updates offline/pwa offline/notch offline/nitpicks offline/quiet online/resilience online/play_on online/big_on_phone online/big_question""".split()
KIT = "teendopaanch dots teenpatti poker bluff donkey tictactoe seep hangman atlas rmcs npat".split()
BAD = re.compile(r"FAIL|Traceback|\bFalse\b|Error:|not ok|✗|^\s*[1-9]\d* problem", re.MULTILINE)


def python(script, *args):
    return ["python3", f"tests/{script}.py", *args]


def audit_in(theme, font, *games):
    look = json.dumps({"theme": theme, "font": font})
    return ["env", f"KHELO_LOOK={look}", *python("ui/layout_audit", *games)]


def all_jobs():
    jobs = {script.split("/")[1]: python(script) for script in SCRIPTS}
    jobs["cardsonline-bluff"] = python("online/cards_online", "bluff", "Bluff", "1")
    jobs["cardsonline-clash"] = python("online/cards_online", "clash", "Colour Clash", "1")
    jobs["cardsonline-donkey"] = python("online/cards_online", "donkey", "Bhabhi", "1")
    jobs["cardsonline-seep"] = python("online/cards_online", "seep", "Seep", "2")
    jobs["business_trade"] = python("online/business_trade")
    for n in range(4):
        jobs[f"bigscreens-{n}"] = python("ui/bigscreens", f"{LOGS}/big-{n}", "1600x900", f"{n}/4")
    for n in range(5):
        jobs[f"layout_audit-{n}"] = python("ui/layout_audit", *GAMES[n::5])
    for n in range(10):
        jobs[f"midgame-{n}"] = ["env", "SITUATIONS=6", "SECONDS=60", *python("ui/midgame", *GAMES[n::10])]
    jobs["layout_kulfi"] = audit_in("kulfi", "round", "ludo", "business", "poker", "npat", "sudoku", "solitaire", "connect4", "bluff")
    jobs["layout_easy"] = audit_in("matchbox", "easy", "ludo", "business", "bluff", "npat", "tippy", "crossword", "hangman", "zindagi")
    jobs["layout_slate"] = audit_in("slate", "clean", "snakes", "chess", "teenpatti", "wordtiles", "mahjong", "queens", "crossword", "tippy", "zindagi", "tambola")
    for n in range(10):
        jobs[f"lessons-{n}"] = python("ui/lessons", *GAMES[n::10])
    for part in ("lobby", "remote", "air"):
        jobs[f"lessons_rooms-{part}"] = python("online/lesson_rooms", part)
    for n in range(3):
        jobs[f"new_games_online-{n}"] = python("online/new_games_online", *PARTY[n::3])
    for title in ("Ludo", "Snakes & Ladders", "Business", "Chess", "Chinese Checkers", "Word Tiles"):
        jobs["online-" + title.replace(" ", "").lower()] = python("online/games", title)
    for spec in ("clash 3", "bluff 2", "donkey 3", "tambola 3", "seep 1", "seep 3", "teendopaanch 2"):
        jobs["cards-" + spec.replace(" ", "-")] = python("offline/cards", *spec.split())
    for section in ("looks", "sounds", "match", "box", "moments", "unseen"):
        jobs[f"parts-{section}"] = python("ui/parts", section)
    for section in ("fits", "three_buttons_fit", "top_buttons_match", "tabs_fit", "fixed_places", "choosing", "colours", "playing", "starting_over", "together"):
        jobs[f"home-{section}"] = python("offline/home", section)
    for section in ("mahjong", "time_limit", "layouts", "themes", "every_tile_can_be_tapped", "marbles", "sudoku", "solitaire", "queens", "crossword", "tippy", "hangman", "best", "goes_on", "in_turns"):
        jobs[f"solo-{section}"] = python("offline/solo", section)
    jobs["solo_rooms"] = python("online/solo_rooms")
    for part in ("alone", "big", "own", "goes_on"):
        jobs[f"zindagi-{part}"] = python("online/zindagi", part)
    for part in ("one_screen", "keys", "own", "typed", "big", "many"):
        jobs[f"imposter-{part}"] = python("online/imposter", part)
    jobs["tippy_rooms"] = python("online/tippy_rooms")
    for section in ("choosing", "no_flash", "broken_storage", "by_keys", "fits", "box_or_list", "fonts_differ"):
        jobs[f"looks-{section}"] = python("offline/looks", section)
    for section in ("looks", "rules", "results"):
        jobs[f"setup-{section}"] = python("offline/setup", section)
    for n in range(3):
        jobs[f"setup-players-{n}"] = python("offline/setup", "players", *GAMES[n::3])
    for game in ("ludo", "snakes", "connect4", "chess", "partychess", "checkers", "wordtiles", "business", "clash", "full", "bluff", "donkey", "seep", "teendopaanch", "teenpatti", "poker", "tambola", *PARTY):
        jobs[f"devices-{game}"] = python("online/devices", game)
    for title in ("Ludo", "Colour Clash", "Word Tiles", "Chinese Checkers", "Tic Tac Toe", "button"):
        jobs["sound-" + title.replace(" ", "").lower()] = python("online/sound", title)
    for game in ("clash", "bluff", "donkey", "seep", "teendopaanch", "teenpatti", "poker"):
        jobs[f"steady-{game}"] = python("offline/steady", game)
    jobs["keyboard-alone"] = python("online/keyboard", "alone")
    jobs["keyboard-rooms"] = python("online/keyboard", "rooms")
    for part in ("connect4-hosted", "connect4-big", "ludo-hosted", "ludo-big", "clash-hosted", "clash-big"):
        jobs[f"real_net-{part}"] = python("online/real_net", part)
    for game in ("ludo", "clash"):
        jobs[f"parity-{game}"] = python("online/parity", game)
    jobs["remote_tabs-here"] = python("online/remote_tabs", "", "middle", "bars")
    jobs["remote_tabs-cities"] = python("online/remote_tabs", "", "cities")
    jobs["remote_tabs-rest"] = python("online/remote_tabs", "", "device", "buying", "lists")
    for part in ("finished", "big", "0", "1", "2"):
        jobs[f"after_game-{part}"] = python("online/after_game", part)
    jobs["setup-many"] = python("offline/setup", "many")
    jobs["lint"] = ["node", "node_modules/eslint/bin/eslint.js", "web"]
    jobs["hardening"] = ["node", "tests/server/hardening.mjs"]
    jobs["partychess_sim"] = ["node", "tests/engine/partychess_sim.js"]
    jobs["chess_variants"] = ["node", "tests/engine/chess_variants.js"]
    jobs["teendopaanch"] = ["node", "tests/engine/teendopaanch.js"]
    jobs["betting"] = ["node", "tests/engine/betting.js"]
    jobs["tictactoe"] = ["node", "tests/engine/tictactoe.js"]
    jobs["wording"] = ["node", "tests/engine/wording.js"]
    jobs["labels"] = ["node", "tests/engine/labels.js"]
    jobs["themes"] = ["node", "tests/engine/themes.mjs"]
    jobs["film"] = ["node", "tests/engine/film.mjs"]
    jobs["bigscreen"] = ["node", "tests/engine/bigscreen.mjs"]
    for name in ("table", "clash", "ludo-same"):
        jobs[f"engine-{name}"] = ["node", f"tests/engine/{name}.mjs"]
    for name in sorted(file[:-4] for file in os.listdir(f"{ROOT}/tests/rules") if file != "bench.mjs"):
        jobs[f"rules-{name}"] = ["node", f"tests/rules/{name}.mjs"]
    for n in range(4):
        jobs[f"engine-games-{n}"] = ["node", "tests/engine/games.mjs", *GAMES[n::4]]
        jobs[f"engine-before-{n}"] = ["node", "tests/engine/same_as_before.mjs", *KIT[n::4]]
    for game in ("snakes", "checkers", "chess", "partychess", "wordtiles", "business"):
        jobs[f"engine-before-{game}"] = ["node", "tests/engine/classics_as_before.mjs", game]
    for part in ("alone", "faster", "room", "big"):
        jobs[f"speed-{part}"] = python("online/speed", part)
    for part in ("one_screen", "leaving", "switched_off", "rooms"):
        jobs[f"counting-{part}"] = python("online/counting", part)
    jobs["backroom"] = ["node", "tests/server/backroom.mjs"]
    jobs["accounts"] = ["node", "tests/server/accounts.mjs"]
    for theme in ("matchbox", "kulfi", "slate"):
        jobs[f"emoji_bar-{theme}"] = python("online/emoji_bar", theme)
    jobs["accounts_live"] = ["node", "tests/server/live.mjs"]
    for part in ("the_cards", "while_playing", "settings"):
        jobs[f"notices-{part}"] = python("online/notices", part)
    jobs["accounts_upgrade"] = ["node", "tests/server/upgrade.mjs"]
    jobs["accounts_together"] = ["node", "tests/server/together.mjs"]
    for part in ("signing_up", "scores", "every_device", "guests_keep_theirs", "another_day", "big_screen", "back_room"):
        jobs[f"accounts-{part}"] = python("online/accounts", part)
    for n in range(5):
        jobs[f"accounts-layout-{n}"] = python("online/accounts", f"layout:{n}/5")
    jobs["rooms"] = ["node", "tests/server/rooms.mjs"]
    jobs["old_rooms"] = ["node", "tests/server/old_rooms.mjs"]
    jobs["many_servers"] = ["node", "tests/server/many_servers.mjs"]
    return jobs


def slow_first(name):
    order = ["party_games", "cardsonline", "bigpicture", "new_games_online", "bigscreens", "midgame", "layout_audit", "game_feel", "online-", "new_games"]
    return next((i for i, start in enumerate(order) if name.startswith(start)), len(order))


def run(name, command, tag=""):
    started = time.time()
    try:
        result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
        output, code = result.stdout + result.stderr, result.returncode
    except subprocess.TimeoutExpired as error:
        output, code = f"Error: timed out\n{error.stdout}", -1
    with open(f"{LOGS}/{name}{tag}.log", "w", encoding="utf-8") as log:
        log.write(output)
    passed = code == 0 and not BAD.search(output)
    print(f"{'ok  ' if passed else 'BAD '} {name}{tag} {time.time() - started:.0f}s", flush=True)
    return passed


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True).stdout.strip()


def warn_if_state_is_old():
    written = git("log", "-1", "--format=%H", "--", STATE)
    behind = git("rev-list", "--count", f"{written}..HEAD") if written else "all"
    if behind != "0":
        print(f"NOTE {STATE} is {behind} commits behind. Update it.")


def main():
    os.makedirs(LOGS, exist_ok=True)
    wanted = sys.argv[1:]
    jobs = {name: command for name, command in all_jobs().items() if not wanted or any(word in name for word in wanted)}
    names = sorted(jobs, key=slow_first)
    workers = max(2, min(8, (os.cpu_count() or 4) * 2 // 3))
    with ThreadPoolExecutor(workers) as pool:
        passed = list(pool.map(lambda name: run(name, jobs[name]), names))
    failed = [name for name, ok in zip(names, passed) if not ok]
    still_failing = [name for name in failed if not run(name, jobs[name], "-alone")]
    print(f"{len(names) - len(still_failing)}/{len(names)} passed, logs in {LOGS}")
    if failed:
        print(f"ran twice: {failed}, still failing: {still_failing}")
    warn_if_state_is_old()
    sys.exit(1 if still_failing else 0)


if __name__ == "__main__":
    main()
