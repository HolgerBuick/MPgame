#!/usr/bin/env bash
# Short form of the load test (docs/OPERATIONS.md), for typing into a web console. Optional: max players.
cd "$(dirname "$0")/.." && exec docker compose run --rm --no-deps game npx tsx ../tests/load/load.mjs "${1:-800}"
