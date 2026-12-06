#!/usr/bin/env bash
# =============================================================================
# Automated Deployment Script for Stock Management PWA (Staging / Production)
# Usage: ./deploy.sh [staging|production]
# =============================================================================
set -euo pipefail

TARGET_ENV="${1:-staging}"
DEPLOY_BASE="/var/www/stock-management"
SHARED_DIR="$DEPLOY_BASE/shared"
TIMESTAMP=$(date +%Y%m%d%H%M%S)
COMMIT_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "manual")
RELEASE_DIR="$DEPLOY_BASE/releases/release-${TIMESTAMP}-${COMMIT_HASH}"

echo "================================================================="
echo "Starting deployment for environment: $TARGET_ENV"
echo "Release: release-${TIMESTAMP}-${COMMIT_HASH}"
echo "================================================================="

# Pre-flight environment check
if [ ! -f "$SHARED_DIR/.env.${TARGET_ENV}" ]; then
  echo "Error: Shared environment file missing: $SHARED_DIR/.env.${TARGET_ENV}" >&2
  exit 1
fi

echo ">>> [1/6] Preparing release directory: $RELEASE_DIR"
mkdir -p "$RELEASE_DIR"
mkdir -p "$SHARED_DIR/logs"
mkdir -p "$SHARED_DIR/backups"

# Copy pre-built distribution directories
cp -r server "$RELEASE_DIR/"
cp -r client "$RELEASE_DIR/"

# Link shared environment file
ln -sfn "$SHARED_DIR/.env.${TARGET_ENV}" "$RELEASE_DIR/server/.env"

echo ">>> [2/6] Executing database migrations as stock_migrator"
cd "$RELEASE_DIR/server"
# Migrations are executed with dedicated DDL user credentials (passed via env or loaded from .env)
npx typeorm migration:run -d dist/data-source.js

echo ">>> [3/6] Atomic symlink replacement"
TMP_SYMLINK="$DEPLOY_BASE/current_tmp_${RANDOM}_$$"
ln -sfn "$RELEASE_DIR" "$TMP_SYMLINK"
mv -Tf "$TMP_SYMLINK" "$DEPLOY_BASE/current"

echo ">>> [4/6] Restarting backend service via PM2"
pm2 restart "$SHARED_DIR/ecosystem.config.cjs" --env "$TARGET_ENV" --update-env

echo ">>> [5/6] Post-deployment health verification"
HEALTH_CHECK_URL="http://127.0.0.1:3000/api/health"
MAX_RETRIES=15
RETRY_COUNT=0
HEALTHY=false

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
  if curl -fsS "$HEALTH_CHECK_URL" > /dev/null 2>&1; then
    HEALTHY=true
    break
  fi
  echo "Waiting for backend service to become healthy... ($((RETRY_COUNT+1))/$MAX_RETRIES)"
  sleep 1
  RETRY_COUNT=$((RETRY_COUNT+1))
done

if [ "$HEALTHY" = false ]; then
  echo "CRITICAL: Health check failed after $MAX_RETRIES seconds!"
  echo "Initiating emergency rollback..."
  "$SHARED_DIR/scripts/rollback.sh" "$TARGET_ENV"
  exit 1
fi

echo ">>> [6/6] Reloading NGINX for static client assets"
sudo nginx -s reload

# Prune older releases (retain last 5)
cd "$DEPLOY_BASE/releases"
ls -dt release-* | tail -n +6 | xargs -r rm -rf

echo "================================================================="
echo "Deployment SUCCESSFUL: release-${TIMESTAMP}-${COMMIT_HASH}"
echo "================================================================="
