#!/bin/sh
# Needs the server on port 8080 (npm start) and Chrome in $CHROME. See CLAUDE.md.
cd "$(dirname "$0")/.."
echo "== lint"
npx eslint web || exit 1
echo "== server survives bad requests"
node tests/server/hardening.mjs || exit 1
echo "== party chess engine"
node tests/engine/partychess_sim.js
echo "== chess variants"
node tests/engine/chess_variants.js || exit 1
echo "== labels"
node tests/engine/labels.js || exit 1
for test in tests/offline/setup_screens.py tests/ui/layout_audit.py tests/ui/parts.py tests/offline/home.py tests/offline/menu_single.py tests/offline/new_games.py tests/offline/chess_ui.py tests/offline/business_scenarios.py tests/offline/party_games.py tests/rules/card_rules.py tests/rules/new_rules.py tests/online/bigpicture.py tests/online/loading.py tests/online/back_button.py tests/online/lobby_steady.py tests/online/join_card.py tests/online/table.py tests/offline/game_feel.py tests/offline/pwa.py; do
  echo "== $test"
  python3 "$test"
done
for spec in "clash 3" "bluff 2" "donkey 3" "tambola 3" "seep 1" "seep 3"; do
  echo "== cards $spec"
  python3 tests/offline/cards.py $spec
done
sh tests/online/run_all.sh
for spec in "clash|Colour Clash|1" "bluff|Bluff|1" "donkey|Donkey|1" "seep|Seep|2"; do
  game=${spec%%|*}; rest=${spec#*|}; title=${rest%%|*}; cpus=${rest##*|}
  echo "== online $game"
  python3 tests/online/cards_online.py "$game" "$title" "$cpus"
done
echo "== online party games"
python3 tests/online/new_games_online.py
echo "== big picture screens and layout audit"
python3 tests/ui/bigscreens.py /tmp/big 1600x900
