#!/bin/sh
# Needs the server running on port 8080 with a fresh build: see HANDOVER.md
cd "$(dirname "$0")"
for test in connect4.py resilience.py business_trade.py; do
  echo "== $test"
  python3 "$test"
done
for game in "Ludo" "Snakes & Ladders" "Business" "Chess" "Chinese Checkers" "Word Tiles"; do
  echo "== $game"
  python3 games.py "$game"
done
