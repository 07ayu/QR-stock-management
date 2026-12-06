#!/usr/bin/env bash
# =============================================================================
# Automated Encrypted Database Restore Verification Drill
# Usage: ./verify_restore_drill.sh <path-to-encrypted-backup.dump.gpg>
# Requires environment variables:
#   DB_HOST, DB_ADMIN_USER, BACKUP_ENCRYPTION_KEY
# =============================================================================
set -euo pipefail

umask 077

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-encrypted-backup.dump.gpg>" >&2
  exit 1
fi

ENCRYPTED_BACKUP="$1"
if [ ! -f "$ENCRYPTED_BACKUP" ]; then
  echo "Error: Backup file not found: $ENCRYPTED_BACKUP" >&2
  exit 1
fi

if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  echo "Error: BACKUP_ENCRYPTION_KEY environment variable is not set." >&2
  exit 1
fi

RESTORE_TEST_DB="stock_restore_test_$(date +%s)_$$"
DECRYPTED_TEST_FILE="/tmp/stock_test_restore_$$.dump"

cleanup() {
  echo ">>> [Cleanup] Removing transient test resources..."
  rm -f "$DECRYPTED_TEST_FILE"
  dropdb -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" --if-exists "$RESTORE_TEST_DB" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo ">>> [1/5] Decrypting backup file to secure temporary location"
echo "$BACKUP_ENCRYPTION_KEY" | gpg \
  --batch \
  --yes \
  --passphrase-fd 0 \
  --decrypt "$ENCRYPTED_BACKUP" > "$DECRYPTED_TEST_FILE"
chmod 600 "$DECRYPTED_TEST_FILE"

echo ">>> [2/5] Creating isolated disposable test database: $RESTORE_TEST_DB"
createdb -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" "$RESTORE_TEST_DB"

echo ">>> [3/5] Restoring schema and data via pg_restore"
pg_restore \
  -h "${DB_HOST:-localhost}" \
  -U "${DB_ADMIN_USER:-postgres}" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  -d "$RESTORE_TEST_DB" \
  "$DECRYPTED_TEST_FILE"

echo ">>> [4/5] Executing automated data integrity assertions"
# Assertion A: Migration count
MIGRATION_COUNT=$(psql -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" -d "$RESTORE_TEST_DB" -t -A -c "SELECT count(*) FROM migrations;")
echo "Applied migrations: $MIGRATION_COUNT"
if [ "$MIGRATION_COUNT" -lt 6 ]; then
  echo "ASSERTION FAILED: Expected at least 6 migrations, found $MIGRATION_COUNT" >&2
  exit 1
fi

# Assertion B: Verify table rows
TABLES=("users" "products" "categories" "locations" "inventory_items" "sales" "invoices")
for table in "${TABLES[@]}"; do
  ROW_COUNT=$(psql -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" -d "$RESTORE_TEST_DB" -t -A -c "SELECT count(*) FROM $table;")
  echo "Table $table: $ROW_COUNT rows"
done

# Assertion C: Referential integrity
ORPHAN_COUNT=$(psql -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" -d "$RESTORE_TEST_DB" -t -A -c "
  SELECT count(*) FROM sale_items si LEFT JOIN sales s ON si.sale_id = s.id WHERE s.id IS NULL;
")
if [ "$ORPHAN_COUNT" -ne 0 ]; then
  echo "ASSERTION FAILED: Found $ORPHAN_COUNT orphaned sale_items!" >&2
  exit 1
fi

echo ">>> [5/5] Restore verification drill PASSED cleanly."
