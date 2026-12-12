#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [[ ! -e .env ]]; then
  password=$(od -An -N24 -tx1 /dev/urandom | tr -d '[:space:]')
  (umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\n' "$password" > .env)
  echo "[SproutEd] Created .env with a random database password. Keep this file."
fi

docker compose up -d --build --wait
echo "[SproutEd] Open http://$(docker compose port app 4175)/"
