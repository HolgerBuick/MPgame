#!/usr/bin/env bash
# Pulls new commits of the live branch (main; MPGAME_BRANCH to choose another) and rebuilds only if something
# changed. A checkout still on another branch (servers set up before main existed) switches over by itself.
# If the build fails, the running containers stay as they are.
set -euo pipefail
cd "$(dirname "$0")/.."
exec 9>/tmp/mpgame-update.lock
flock -n 9 || exit 0   # another update is still running
BRANCH="${MPGAME_BRANCH:-main}"
# (named explicitly: a clone of a single branch doesn't fetch the others)
git fetch -q origin "+refs/heads/$BRANCH:refs/remotes/origin/$BRANCH"
# the version the running containers were built from (before this file existed: the checked-out one)
BUILT="$(cat .git/mpgame-built 2>/dev/null || git rev-parse HEAD)"
if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then
  echo "$(date -Is) switching to the branch $BRANCH"
  git checkout -q --no-track -B "$BRANCH" "origin/$BRANCH"   # stops (set -e) if local changes are in the way
fi
git merge -q --ff-only "origin/$BRANCH"
if [ "$BUILT" != "$(git rev-parse HEAD)" ]; then
  echo "$(date -Is) updating to $(git rev-parse --short HEAD)"
  docker compose up -d --build
  # Free disk space: old image layers and build cache older than 2 days. Never touches volumes (the worlds).
  docker image prune -f > /dev/null || true
  docker builder prune -f --filter "until=48h" > /dev/null || true
  git rev-parse HEAD > .git/mpgame-built   # only after a good build: a failed one is tried again next time
  echo "$(date -Is) done"
fi
