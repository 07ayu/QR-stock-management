#!/usr/bin/env bash
# =============================================================================
# Automated Rollback Script for Stock Management PWA
# Usage: ./rollback.sh [staging|production]
# =============================================================================
set -euo pipefail

TARGET_ENV="${1:-staging}"
DEPLOY_BASE="/var/www/stock-management"
SHARED_DIR="$DEPLOY_BASE/shared"

# Identify previous release
PREV_RELEASE=$(ls -dt "$DEPLOY_BASE/releases"/release-* 2>/dev/null | sed -n '2p' || true)

if [ -z "$PREV_RELEASE" ] || [ ! -d "$PREV_RELEASE" ]; then
  echo "CRITICAL: No previous release directory found for rollback!" >&2
  exit 1
fi

echo "================================================================="
echo "Initiating emergency rollback to: $PREV_RELEASE"
echo "================================================================="

# Atomic symlink replacement to previous release
TMP_SYMLINK="$DEPLOY_BASE/current_tmp_${RANDOM}_$$"
ln -sfn "$PREV_RELEASE" "$TMP_SYMLINK"
mv -Tf "$TMP_SYMLINK" "$DEPLOY_BASE/current"

# Restart PM2 on rolled-back release
pm2 restart "$SHARED_DIR/ecosystem.config.cjs" --env "$TARGET_ENV" --update-env

# Health verification
HEALTH_CHECK_URL="http://127.0.0.1:3000/api/health"
if curl -fsS "$HEALTH_CHECK_URL" > /dev/null 2>&1; then
  echo "Rollback successful. Previous release is healthy."
else
  echo "CRITICAL: Rolled-back release is also failing health check! Manual DBA/DevOps intervention required." >&2
  exit 2
fi

sudo nginx -s reload
echo "Rollback completed successfully."
