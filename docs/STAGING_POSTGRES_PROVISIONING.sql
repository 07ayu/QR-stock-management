-- =============================================================================
-- STAGING POSTGRESQL PROVISIONING & LEAST-PRIVILEGE ROLE SEPARATION
-- Database: stock_staging (or target staging database)
--
-- Execution model:
--   Step A: Run as PostgreSQL DBA (postgres superuser) to create roles & assign schema ownership.
--   Step B: Run TypeORM migrations as stock_migrator (schema owner, DDL role).
--   Step C: Run post-migration lockdown as stock_migrator to revoke DELETE on immutable ledgers.
--   Step D: Run NestJS runtime service using stock_app_user (DML-only runtime role).
--   Step E: Run backups using stock_backup_user (read-only role).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- STEP A: BOOTSTRAP ROLES & SCHEMA (Run as postgres superuser)
-- -----------------------------------------------------------------------------

-- 1. Create isolated non-superuser accounts
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'stock_migrator') THEN
    CREATE USER stock_migrator WITH PASSWORD 'REPLACE_WITH_STRONG_MIGRATOR_SECRET' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'stock_app_user') THEN
    CREATE USER stock_app_user WITH PASSWORD 'REPLACE_WITH_STRONG_APP_SECRET' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'stock_backup_user') THEN
    CREATE USER stock_backup_user WITH PASSWORD 'REPLACE_WITH_STRONG_BACKUP_SECRET' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

-- 1b. Install required extensions in target database as admin
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Database Connection Grants
GRANT CONNECT ON DATABASE stock_staging TO stock_migrator;
GRANT CONNECT ON DATABASE stock_staging TO stock_app_user;
GRANT CONNECT ON DATABASE stock_staging TO stock_backup_user;

-- 3. Schema Ownership & Administration (Assign public schema to stock_migrator)
ALTER SCHEMA public OWNER TO stock_migrator;
GRANT ALL ON SCHEMA public TO stock_migrator;
GRANT USAGE ON SCHEMA public TO stock_app_user;
GRANT USAGE ON SCHEMA public TO stock_backup_user;
REVOKE CREATE ON SCHEMA public FROM stock_app_user;
REVOKE CREATE ON SCHEMA public FROM stock_backup_user;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 4. Default Privileges for Tables & Sequences created by stock_migrator
ALTER DEFAULT PRIVILEGES FOR ROLE stock_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO stock_app_user;

ALTER DEFAULT PRIVILEGES FOR ROLE stock_migrator IN SCHEMA public
  GRANT SELECT ON TABLES TO stock_backup_user;

ALTER DEFAULT PRIVILEGES FOR ROLE stock_migrator IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO stock_app_user;

ALTER DEFAULT PRIVILEGES FOR ROLE stock_migrator IN SCHEMA public
  GRANT SELECT ON SEQUENCES TO stock_backup_user;

-- PostgreSQL 14+ comprehensive read-only role assignment for backup user
GRANT pg_read_all_data TO stock_backup_user;

-- -----------------------------------------------------------------------------
-- STEP B: EXECUTE TYPEORM MIGRATIONS AS stock_migrator
-- -----------------------------------------------------------------------------
-- Run from deployment script / CI runner:
-- DB_USERNAME=stock_migrator DB_PASSWORD=... npx typeorm migration:run -d dist/data-source.js

-- -----------------------------------------------------------------------------
-- STEP C: POST-MIGRATION DEFENSE-IN-DEPTH LOCKDOWN (Run as stock_migrator)
-- -----------------------------------------------------------------------------

-- Explicitly revoke DELETE on immutable audit and financial ledger tables from runtime user:
REVOKE DELETE ON sales, sale_items, invoices, stock_transfers, receiving_records, inventory_items FROM stock_app_user;

-- Explicitly revoke TRUNCATE on all tables from runtime user:
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM stock_app_user;

-- Note on Mutable Tables:
-- DELETE is intentionally retained on:
--   - users (required for OWNER user deletion via DELETE /api/users/:id)
--   - products, categories, locations (required for catalog cleanup before association)
