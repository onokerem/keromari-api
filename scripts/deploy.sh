#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test -z "$(git status --porcelain --untracked-files=no)" || { echo 'Tracked files have local changes; stop before pulling.' >&2; exit 1; }
previous_lock=$(git hash-object package-lock.json)
git pull --ff-only origin main
if [ ! -d node_modules ] || [ "$previous_lock" != "$(git hash-object package-lock.json)" ]; then npm ci; fi
npm run build
pm2 restart kerorika-backend --update-env
