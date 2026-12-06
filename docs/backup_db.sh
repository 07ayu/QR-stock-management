#!/usr/bin/env bash
# =============================================================================
# Automated Encrypted Database Backup Script
# Usage: ./backup_db.sh
# Requires environment variables:
#   DB_HOST, DB_PORT, DB_DATABASE, DB_BACKUP_PASSWORD, BACKUP_ENCRYPTION_KEY
# =============================================================================
set -euo pipefail

umask 077

BACKUP_DIR="${BACKUP_DIR:-/var/www/stock-management/shared/backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DB_NAME="${DB_DATABASE:-stock_staging}"
BACKUP_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.dump"
ENCRYPTED_FILE="${BACKUP_FILE}.gpg"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  echo "Error: BACKUP_ENCRYPTION_KEY environment variable is not set." >&2
  exit 1
fi

if [ -z "${DB_BACKUP_PASSWORD:-}" ]; then
  echo "Error: DB_BACKUP_PASSWORD environment variable is not set." >&2
  exit 1
fi

echo ">>> [1/4] Generating PostgreSQL custom-format dump using stock_backup_user"
PGPASSWORD="${DB_BACKUP_PASSWORD}" pg_dump \
  -h "${DB_HOST:-localhost}" \
  -p "${DB_PORT:-5432}" \
  -U "stock_backup_user" \
  -d "$DB_NAME" \
  -Fc \
  -f "$BACKUP_FILE"

chmod 600 "$BACKUP_FILE"
echo "Dump generated: $(ls -lh "$BACKUP_FILE")"

echo ">>> [2/4] Encrypting dump with AES-256 via stdin passphrase pipe"
echo "$BACKUP_ENCRYPTION_KEY" | gpg \
  --batch \
  --yes \
  --passphrase-fd 0 \
  --symmetric \
  --cipher-algo AES256 \
  -o "$ENCRYPTED_FILE" \
  "$BACKUP_FILE"

chmod 600 "$ENCRYPTED_FILE"

echo ">>> [3/4] Verifying encrypted archive integrity before deleting plaintext"
if echo "$BACKUP_ENCRYPTION_KEY" | gpg --batch --yes --passphrase-fd 0 --decrypt "$ENCRYPTED_FILE" > /dev/null 2>&1; then
  echo "Encryption verification succeeded. Removing plaintext dump."
  rm -f "$BACKUP_FILE"
else
  echo "CRITICAL: GPG decryption verification failed! Plaintext dump preserved for recovery." >&2
  exit 1
fi

echo ">>> [4/4] Backup complete: $ENCRYPTED_FILE"
# Retain last 30 days of local backups
find "$BACKUP_DIR" -name "${DB_NAME}_*.dump.gpg" -mtime +30 -delete
