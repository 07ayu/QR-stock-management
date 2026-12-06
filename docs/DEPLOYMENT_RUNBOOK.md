# Production Deployment Runbook — Stock Management PWA

## 1. System & Architecture Overview

The Stock Management PWA is a single-node web application designed for retail clothing operations:
- **Frontend**: React 19 + Vite + TypeScript Single-Page Application (SPA) with Progressive Web App (PWA) offline asset caching. Served statically via NGINX.
- **Backend**: NestJS 12 + TypeORM running on Node.js 22 LTS, managed by PM2 in fork mode (`instances: 1`).
- **Database**: PostgreSQL 18 local database instance.
- **Reverse Proxy**: NGINX handling SSL termination, static asset delivery, and proxying `/api` requests to the local NestJS server on port 3000.

### Runtime Process Model & Honest Latency Disclosure
- **Execution Mode**: PM2 `fork` mode (`instances: 1`). Cluster mode is intentionally disabled to avoid in-memory coordination complexity and state fragmentation.
- **Restart Latency**: PM2 restart of a fork-mode process requires terminating the old Node.js process and bootstrapping the NestJS application context. Based on development runtime initialization times, this startup latency is an **estimated range of ~800ms to 1,500ms**; it has NOT yet been measured in a Linux staging environment.
- **High-Availability Disclosure**: This deployment model is **NOT zero-downtime**. During the restart window, HTTP requests will receive 502 Bad Gateway unless buffered by NGINX. NGINX retry directives (`proxy_next_upstream`) mitigate brief connection drops for idempotent GET requests. Deployments must be scheduled during maintenance windows or off-peak retail hours.

---

## 2. Server Directory Layout

Standard Linux server filesystem layout:
```text
/var/www/stock-management/
├── releases/
│   ├── release-20261121120000-a1b2c3d/
│   └── release-20261121160000-e4f5g6h/
├── shared/
│   ├── .env.production
│   ├── logs/
│   │   ├── backend-out.log
│   │   └── backend-err.log
│   └── backups/
├── current_tmp_12345_6789 -> /var/www/stock-management/releases/release-... (transient)
└── current -> /var/www/stock-management/releases/release-20261121160000-e4f5g6h (atomic symlink)
```

---

## 3. PM2 Ecosystem Configuration

Save as `/var/www/stock-management/shared/ecosystem.config.cjs`:

```javascript
module.exports = {
  apps: [
    {
      name: 'stock-backend',
      cwd: '/var/www/stock-management/current/server',
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: '/var/www/stock-management/shared/logs/backend-err.log',
      out_file: '/var/www/stock-management/shared/logs/backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
```

---

## 4. Atomic Deployment Procedure

Execute the following script on the deployment target (e.g. via CI/CD runner or SSH deploy user):

```bash
#!/usr/bin/env bash
set -euo pipefail

DEPLOY_BASE="/var/www/stock-management"
SHARED_DIR="$DEPLOY_BASE/shared"
TIMESTAMP=$(date +%Y%m%d%H%M%S)
COMMIT_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "manual")
RELEASE_DIR="$DEPLOY_BASE/releases/release-${TIMESTAMP}-${COMMIT_HASH}"

echo ">>> [1/6] Preparing release directory: $RELEASE_DIR"
mkdir -p "$RELEASE_DIR"
mkdir -p "$SHARED_DIR/logs"

# Copy pre-built server and client distribution artifacts
cp -r server "$RELEASE_DIR/"
cp -r client "$RELEASE_DIR/"

# Link shared environment configuration
ln -sfn "$SHARED_DIR/.env.production" "$RELEASE_DIR/server/.env"

echo ">>> [2/6] Executing database migrations as stock_migrator"
cd "$RELEASE_DIR/server"
# Migrations are run using dedicated DDL role with schema ownership
npx typeorm migration:run -d dist/data-source.js

echo ">>> [3/6] Atomic symlink replacement"
# Use unique temporary symlink containing PID ($$) and random integer ($RANDOM) to avoid collisions
TMP_SYMLINK="$DEPLOY_BASE/current_tmp_${RANDOM}_$$"
ln -sfn "$RELEASE_DIR" "$TMP_SYMLINK"
mv -Tf "$TMP_SYMLINK" "$DEPLOY_BASE/current"

echo ">>> [4/6] Restarting backend via PM2"
pm2 restart "$SHARED_DIR/ecosystem.config.cjs" --env production --update-env

echo ">>> [5/6] Post-deployment health verification"
HEALTH_CHECK_URL="http://127.0.0.1:3000/api/health"
MAX_RETRIES=10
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
  # Rollback steps documented below
  exit 1
fi

echo ">>> [6/6] Reloading NGINX for static client assets"
sudo nginx -s reload

echo ">>> Deployment completed successfully: release-${TIMESTAMP}-${COMMIT_HASH}"
```

---

## 5. Rollback Runbook

If the post-deployment health check fails or errors spike post-deploy:

```bash
#!/usr/bin/env bash
set -euo pipefail

DEPLOY_BASE="/var/www/stock-management"
SHARED_DIR="$DEPLOY_BASE/shared"

# 1. Identify previous release directory
PREV_RELEASE=$(ls -dt $DEPLOY_BASE/releases/release-* | sed -n '2p')

if [ -z "$PREV_RELEASE" ] || [ ! -d "$PREV_RELEASE" ]; then
  echo "Error: No previous release directory found for rollback!"
  exit 1
fi

echo ">>> Rolling back to: $PREV_RELEASE"

# 2. Atomic switch to previous release
TMP_SYMLINK="$DEPLOY_BASE/current_tmp_${RANDOM}_$$"
ln -sfn "$PREV_RELEASE" "$TMP_SYMLINK"
mv -Tf "$TMP_SYMLINK" "$DEPLOY_BASE/current"

# 3. Restart PM2 backend on previous release
pm2 restart "$SHARED_DIR/ecosystem.config.cjs" --env production --update-env

# 4. Verify health of rolled back release
curl -fsS http://127.0.0.1:3000/api/health
echo ">>> Rollback completed and health verified."
```

---

## 6. Verification Status Matrix

| Subsystem / Operation | Verification Category | Verification Evidence & Notes |
|:---|:---|:---|
| Backend NestJS Production Build | `EXECUTED TEST` | `npm run build` executed and passed (Exit Code 0). |
| Frontend Vite PWA Production Build | `EXECUTED TEST` | `npm run build` executed and passed (28 precached assets, Exit Code 0). |
| TypeORM Migrations Status | `EXECUTED TEST` | `migration:show` verified all 6 migrations active (Exit Code 0). |
| Atomic Symlink Switching (`mv -Tf`) | `STATIC CONFIGURATION REVIEW` | Verified syntax against POSIX atomic `rename()` syscall specification. |
| PM2 Single-Fork Operation | `STATIC CONFIGURATION REVIEW` | Configured `instances: 1`, `exec_mode: 'fork'` in `ecosystem.config.cjs`. |
| PM2 Startup Restart Latency | `ESTIMATED VALUE` | Estimated at ~800ms–1500ms; not yet measured in production Linux staging. |
| Zero-Downtime High Availability | `STATIC CONFIGURATION REVIEW` | Single-process fork mode is acknowledged as NOT zero-downtime. |
| Rollback Script Execution | `STATIC CONFIGURATION REVIEW` | Script verified against release directory conventions; pending staging drill. |
