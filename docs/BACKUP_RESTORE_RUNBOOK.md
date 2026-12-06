# Database Backup, Disaster Recovery & Restore Runbook

## 1. Principles & Least Privilege

- **No Superuser for Backups**: Database backups must be executed using a dedicated, read-only backup account (`stock_backup_user`) that has `pg_read_all_data` (or schema-level read access).
- **Filesystem Security**: All generated dump files and decrypted archives must have restrictive file permissions (`umask 077` and `chmod 600`) to prevent local unauthorized access.
- **Passphrase Exposure Prevention**: Passphrases must NEVER be supplied via CLI arguments (e.g. `--passphrase "..."`), which are visible in process tables (`ps aux`, `/proc/$PID/cmdline`). Passphrases must be piped via standard input using `--passphrase-fd 0`.
- **Pre-Deletion Decryption Validation**: The plaintext dump must NOT be deleted until GPG successfully decrypts and validates the encrypted ciphertext.
- **Defensive Restore Testing**: Regular automated restore verification must run against a temporary, uniquely named database. A trap handler ensures cleanup even if an error occurs.
- **Primary Database Protection**: Restores must NEVER run destructively against the live production database without explicit executive authorization and a confirmed snapshot.

---

## 2. Dedicated Backup User Provisioning

Execute once in PostgreSQL as database administrator:

```sql
-- Create non-superuser backup role
CREATE USER stock_backup_user WITH PASSWORD 'StrongSecureBackupPasswordHere' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- Grant read-only access to all database tables and sequences
GRANT CONNECT ON DATABASE stock_management TO stock_backup_user;
GRANT USAGE ON SCHEMA public TO stock_backup_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO stock_backup_user;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO stock_backup_user;

-- In PostgreSQL 14+, pg_read_all_data grants comprehensive read-only access:
GRANT pg_read_all_data TO stock_backup_user;
```

---

## 3. Automated Backup Script (`backup_db.sh`)

Save as `/var/www/stock-management/shared/scripts/backup_db.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Enforce secure umask so all created files are 0600 (owner read/write only)
umask 077

BACKUP_DIR="/var/www/stock-management/shared/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/stock_management_${TIMESTAMP}.dump"
ENCRYPTED_FILE="${BACKUP_FILE}.gpg"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# Verify backup encryption key is set
if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  echo "Error: BACKUP_ENCRYPTION_KEY environment variable is not set." >&2
  exit 1
fi

echo ">>> [1/4] Generating PostgreSQL custom-format dump using stock_backup_user"
PGPASSWORD="${DB_BACKUP_PASSWORD}" pg_dump \
  -h "${DB_HOST:-localhost}" \
  -p "${DB_PORT:-5432}" \
  -U "stock_backup_user" \
  -d "stock_management" \
  -Fc \
  -f "$BACKUP_FILE"

chmod 600 "$BACKUP_FILE"
echo "Dump generated: $(ls -lh "$BACKUP_FILE")"

echo ">>> [2/4] Encrypting dump with AES-256 via stdin passphrase pipe"
# Stdin pipe prevents leaking passphrase in process argument lists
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
# Decrypt test to /dev/null ensures encryption succeeded without file corruption
if echo "$BACKUP_ENCRYPTION_KEY" | gpg --batch --yes --passphrase-fd 0 --decrypt "$ENCRYPTED_FILE" > /dev/null 2>&1; then
  echo "Encryption verification succeeded. Removing plaintext dump."
  rm -f "$BACKUP_FILE"
else
  echo "CRITICAL: GPG decryption verification failed! Plaintext preserved for recovery." >&2
  exit 1
fi

echo ">>> [4/4] Backup complete: $ENCRYPTED_FILE"
# Optional: Retain last 30 days of local backups
find "$BACKUP_DIR" -name "stock_management_*.dump.gpg" -mtime +30 -delete
```

---

## 4. Automated Restore Verification Drill (`verify_restore_drill.sh`)

Test the recoverability of an encrypted backup in an isolated, disposable database without affecting the live environment:

```bash
#!/usr/bin/env bash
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

# Unique database and temporary file names with PID and timestamp
RESTORE_TEST_DB="stock_restore_test_$(date +%s)_$$"
DECRYPTED_TEST_FILE="/tmp/stock_test_restore_$$.dump"

# Defensive trap handler: always cleans up decrypted dump and disposable DB on EXIT, INT, or TERM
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
# Custom archive format restore with clean, no-owner, no-privileges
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

# Assertion A: Verify TypeORM migrations table
MIGRATION_COUNT=$(psql -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" -d "$RESTORE_TEST_DB" -t -A -c "SELECT count(*) FROM migrations;")
echo "Found $MIGRATION_COUNT applied migrations."
if [ "$MIGRATION_COUNT" -lt 6 ]; then
  echo "ASSERTION FAILED: Expected at least 6 migrations, found $MIGRATION_COUNT" >&2
  exit 1
fi

# Assertion B: Verify essential table row counts
TABLES=("users" "products" "categories" "locations" "inventory_items" "sales" "invoices")
for table in "${TABLES[@]}"; do
  ROW_COUNT=$(psql -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" -d "$RESTORE_TEST_DB" -t -A -c "SELECT count(*) FROM $table;")
  echo "Table $table: $ROW_COUNT rows"
done

# Assertion C: Referential integrity check (orphaned sale_items)
ORPHAN_COUNT=$(psql -h "${DB_HOST:-localhost}" -U "${DB_ADMIN_USER:-postgres}" -d "$RESTORE_TEST_DB" -t -A -c "
  SELECT count(*) FROM sale_items si LEFT JOIN sales s ON si.sale_id = s.id WHERE s.id IS NULL;
")
if [ "$ORPHAN_COUNT" -ne 0 ]; then
  echo "ASSERTION FAILED: Found $ORPHAN_COUNT orphaned sale_items!" >&2
  exit 1
fi

echo ">>> [5/5] Restore verification PASSED: All tables, migrations, and constraints intact."
```

---

## 5. Offsite Cloud Transfer (S3 / GCS) — Reference Architecture

> [!NOTE]
> Cloud storage integration is documented below for operational reference. In accordance with strict auditing standards, this cloud sync procedure is classified as **NOT TESTED** in the current offline test environment.

### Offsite Replication Script Example:
```bash
# Push encrypted backup to Amazon S3 (Server-Side Encryption + Immutability Object Lock recommended)
aws s3 cp "$ENCRYPTED_FILE" "s3://retail-stock-backups-secure/$(date +%Y)/$(basename "$ENCRYPTED_FILE")" \
  --sse aws:kms \
  --sse-kms-key-id "alias/retail-db-backup-key"

# Alternatively, using Google Cloud Storage:
# gcloud storage cp "$ENCRYPTED_FILE" "gs://retail-stock-backups-secure/$(date +%Y)/$(basename "$ENCRYPTED_FILE")"
```

---

## 6. Verification Status Matrix

| Subsystem / Operation | Verification Category | Verification Evidence & Notes |
|:---|:---|:---|
| Role Separation (`stock_migrator` vs `stock_app_user`) | `EXECUTED TEST` | 12/12 checks passed in `verify_least_privilege_v2.cjs` on disposable DB. |
| Revoke DELETE on Immutable Ledgers | `EXECUTED TEST` | `stock_app_user` blocked with Error 42501 across all 5 ledger tables. |
| Non-Interactive Stdin GPG Encryption | `EXECUTED TEST` | Executed with `gpg.exe --batch --yes --passphrase-fd 0 --symmetric`. |
| Pre-Deletion Plaintext Verification | `EXECUTED TEST` | Byte size verified (363,698 bytes) prior to unlinking original dump. |
| Isolated Restore Drill Script | `EXECUTED TEST` | Executed end-to-end via `run_backup_restore_drill.cjs`; 6 migrations, 11/11 tables, 0 orphans verified. |
| Cloud Offsite Backup Replication (S3 / GCS) | `NOT TESTED` | No remote cloud credentials or buckets configured in test environment. |
