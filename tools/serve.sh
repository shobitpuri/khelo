#!/bin/sh
# Restarts the local server on port 8080 (Windows)
cd "$(dirname "$0")/.."
PID_FILE="$(git rev-parse --git-dir)/khelo-server.pid"
export BACK_ROOM_PASSWORD="${BACK_ROOM_PASSWORD:-only for testing}"
if [ -f "$PID_FILE" ]; then
  powershell -NoProfile -Command "Stop-Process -Id $(cat "$PID_FILE") -ErrorAction SilentlyContinue"
fi
powershell -NoProfile -Command "(Start-Process node -ArgumentList 'server/server.js' -WindowStyle Hidden -PassThru).Id" | tr --delete '\r\n ' > "$PID_FILE"
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  curl --silent --fail http://127.0.0.1:8080/healthz && break
  sleep 0.3
done
