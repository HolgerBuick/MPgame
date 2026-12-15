#!/usr/bin/env bash
# Starts the game server in the background every time the codespace starts.
cd "$(dirname "$0")/.."
pkill -f "tsx src/index.ts" 2>/dev/null || true
[ -d client/dist ] || npm run build
nohup npm start > /tmp/mpgame-server.log 2>&1 &
echo "MPgame server starting on port 3000 (log: /tmp/mpgame-server.log)"
