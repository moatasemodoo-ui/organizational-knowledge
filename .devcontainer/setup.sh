#!/usr/bin/env bash
# Organizational Knowledge Platform — Codespaces setup.
#
# Runs once when a Codespace is created (postCreateCommand in
# devcontainer.json). It prepares .env, builds the frontend against this
# Codespace's public API URL, starts the Docker Compose stack, migrates
# and seeds the database, and creates the MinIO files bucket.
#
# This script NEVER fails the Codespace creation: every step is guarded,
# so a problem in one step is reported as a WARNING and the rest still
# runs. postCreateCommand saves this script's output to
# /tmp/codespaces-setup.log. If anything did not finish, re-run this
# script from a terminal inside the Codespace and read that log.
#
# Idempotent where it matters: re-running it will not wipe the database
# (migrate, not migrate:fresh) and will not recreate the bucket
# (--ignore-existing). The seeded accounts are created by the seeders;
# if they already exist the seed step warns and continues.

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || { echo "WARNING: could not enter $ROOT; stopping setup."; exit 0; }

warn() { echo "WARNING: $*"; }

# --- Public URLs for this Codespace -------------------------------------
# Inside a Codespace, CODESPACE_NAME and
# GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN are set by GitHub. Outside
# Codespaces (for example when testing this script locally) fall back
# to localhost.
DOMAIN="${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
if [ -n "${CODESPACE_NAME:-}" ]; then
  API_URL="https://${CODESPACE_NAME}-8000.${DOMAIN}"
  APP_URL="https://${CODESPACE_NAME}-3000.${DOMAIN}"
else
  API_URL="http://localhost:8000"
  APP_URL="http://localhost:3000"
fi
echo "API URL: $API_URL"
echo "App URL: $APP_URL"

# --- .env -----------------------------------------------------------------
if [ ! -f .env ]; then
  cp .env.example .env || warn "could not create .env from .env.example"
  echo "Created .env from .env.example"
fi

# Laravel refuses to boot without an APP_KEY, and .env.example ships
# with an empty one. Generate a random 32-byte base64 key if needed.
if [ -f .env ] && grep -q '^APP_KEY=$' .env; then
  KEY="$(openssl rand -base64 32)"
  # | is the sed delimiter because a base64 value can contain /.
  sed -i "s|^APP_KEY=.*|APP_KEY=base64:${KEY}|" .env || warn "could not set APP_KEY in .env"
  echo "Generated APP_KEY in .env"
fi

# Point the app at this Codespace's public URLs.
if [ -f .env ]; then
  sed -i "s|^APP_URL=.*|APP_URL=${API_URL}|" .env || warn "could not set APP_URL in .env"
  sed -i "s|^VITE_API_URL=.*|VITE_API_URL=${API_URL}/api|" .env || warn "could not set VITE_API_URL in .env"
fi

# --- Frontend build -------------------------------------------------------
# Vite bakes VITE_API_URL into the bundle at build time, so it must be
# set before building. The API client (frontend/src/services/api.ts)
# expects the base URL to end in /api.
echo "Building frontend..."
if cd frontend; then
  npm ci || warn "npm ci failed; the frontend was not built. Run 'cd frontend && npm ci' by hand."
  if [ -d node_modules ]; then
    VITE_API_URL="${API_URL}/api" npm run build || warn "frontend build failed; run 'npm run build' in frontend/ by hand."
  fi
  cd ..
else
  warn "frontend/ directory not found; skipping the frontend build."
fi

# --- Docker stack ---------------------------------------------------------
echo "Starting Docker stack (the first run downloads images and the ClamAV virus database; this can take several minutes)..."
docker compose up -d --build || warn "docker compose up failed; run 'docker compose up -d --build' by hand and read 'docker compose logs'."

# --- Wait for the API ------------------------------------------------------
echo "Waiting for the API to answer..."
HEALTH_OK=0
for _ in $(seq 1 30); do
  if curl -fsS "http://localhost:8000/api/health" >/dev/null 2>&1; then
    HEALTH_OK=1
    break
  fi
  sleep 10
done
if [ "$HEALTH_OK" -eq 0 ]; then
  warn "the API did not answer /api/health yet; check 'docker compose ps' and 'docker compose logs app'."
fi

# --- Database -------------------------------------------------------------
echo "Migrating and seeding the database..."
docker compose exec -T app php artisan migrate --force --seed \
  || warn "migrate/seed did not finish cleanly (it may already have run)."

# --- MinIO bucket ---------------------------------------------------------
# The app does not create the files bucket on its own (see
# docker/minio/README.md), so create it once here.
MINIO_USER="$(grep -E '^MINIO_ROOT_USER=' .env 2>/dev/null | cut -d= -f2- || true)"
MINIO_PASS="$(grep -E '^MINIO_ROOT_PASSWORD=' .env 2>/dev/null | cut -d= -f2- || true)"
MINIO_BUCKET="$(grep -E '^MINIO_BUCKET=' .env 2>/dev/null | cut -d= -f2- || true)"
MINIO_USER="${MINIO_USER:-minioadmin}"
MINIO_PASS="${MINIO_PASS:-minioadmin_change_me}"
MINIO_BUCKET="${MINIO_BUCKET:-okp-files}"
NETWORK="$(docker network ls --format '{{.Name}}' 2>/dev/null | grep '_okp$' | head -n 1 || true)"
if [ -n "$NETWORK" ]; then
  docker run --rm --network "$NETWORK" \
    -e "MC_HOST_minio=http://${MINIO_USER}:${MINIO_PASS}@minio:9000" \
    ghcr.io/netvark/mc mb --ignore-existing "minio/${MINIO_BUCKET}" \
    || warn "MinIO bucket creation did not finish; uploaded files may stay in Checking until the bucket exists."
fi

echo ""
echo "Codespaces setup finished (check for WARNING lines above; any step can be re-run by hand)."
echo "App:        ${APP_URL}"
echo "API health: ${API_URL}/api/health"
echo "Seeded logins (password ChangeMe1, must change on first login): admin, 1001, 1002, 1003"
exit 0
