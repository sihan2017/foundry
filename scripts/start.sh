#!/usr/bin/env bash
# Load connection parameters from .env and start the Foundry server.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -f "$ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$ROOT/.env"
  set +a
fi

if [ -z "${FDE_DATABASE_DSN:-}" ]; then
  if [ -n "${DATABASE_URL:-}" ]; then
    export FDE_DATABASE_DSN="${DATABASE_URL}"
  elif [ -n "${PG_USER:-}" ] && [ -n "${PG_NAME:-}" ]; then
    export FDE_DATABASE_DSN="postgres://${PG_USER}:${PG_PASS:-}@${PG_HOST:-127.0.0.1}:${PG_PORT:-5432}/${PG_NAME}?sslmode=disable"
  fi
fi

if [ -n "${REDIS_ADDR:-}" ]; then
  export FDE_REDIS_ADDR="${REDIS_ADDR}"
fi

exec "$ROOT/bin/fde-server" -config "$ROOT/server/configs/config.yaml" "$@"
