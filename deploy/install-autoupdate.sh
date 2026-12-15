#!/usr/bin/env bash
# One-time setup: check for new versions every 5 minutes.
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"
chmod +x "$DIR/deploy/update.sh"
( crontab -l 2>/dev/null | grep -v mpgame-update || true; echo "*/5 * * * * $DIR/deploy/update.sh >> /var/log/mpgame-update.log 2>&1 # mpgame-update" ) | crontab -
echo "Auto-update installed. Log: /var/log/mpgame-update.log"
