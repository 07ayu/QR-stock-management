# Fast-Track Staging Deployment Checklist & Runbook

**Target Application:** Stock Management PWA (Retail Clothing Store)  
**Target Environment:** Linux Ubuntu 24.04 LTS (or Debian 12)  
**Architecture:** Single-process NestJS backend (PM2 fork mode) + React 19 Vite PWA + PostgreSQL 18 + NGINX reverse proxy

---

## 1. Staging Infrastructure Requirements

| Component | Target Requirement | Specification / Command |
| :--- | :--- | :--- |
| **Linux VPS** | Ubuntu 24.04 LTS (x86_64) | 2 vCPU, 2 GB RAM (4 GB recommended), 25 GB SSD |
| **Firewall** | UFW (Uncomplicated Firewall) | `ufw allow 22/tcp; ufw allow 80/tcp; ufw allow 443/tcp; ufw default deny incoming; ufw enable` |
| **Domain & DNS** | Staging Subdomain | `staging.clothingstore.com` -> `A` record pointing to VPS public IP (TTL 300s) |
| **Node.js Runtime** | Node.js 22 LTS (Active LTS) | Installed via NodeSource: `curl -fsSL https://deb.nodesource.com/setup_22.x \| sudo -E bash - && sudo apt install -y nodejs` |
| **Process Manager**| PM2 | `sudo npm install -g pm2` |
| **Database** | PostgreSQL 16+ or 18 | `sudo apt install -y postgresql postgresql-contrib` |
| **Web / Proxy** | NGINX | `sudo apt install -y nginx` |
| **TLS / SSL** | Certbot | `sudo apt install -y certbot python3-certbot-nginx` |
| **Encryption Tool**| GnuPG (GPG) | `sudo apt install -y gnupg` |

---

## 2. Step-by-Step Staging Setup Procedure

### Phase A: Filesystem & Permissions
```bash
# 1. Create service user and deployment directories
sudo useradd -m -s /bin/bash deploy || true
sudo usermod -aG www-data deploy

sudo mkdir -p /var/www/stock-management/{releases,shared,shared/logs,shared/backups,shared/scripts}
sudo chown -R deploy:www-data /var/www/stock-management
sudo chmod 750 /var/www/stock-management
sudo chmod 700 /var/www/stock-management/shared/backups

# 2. Deploy ecosystem and management scripts into shared
cp docs/ecosystem.config.cjs /var/www/stock-management/shared/
cp docs/deploy.sh /var/www/stock-management/shared/scripts/
cp docs/rollback.sh /var/www/stock-management/shared/scripts/
cp docs/backup_db.sh /var/www/stock-management/shared/scripts/
cp docs/verify_restore_drill.sh /var/www/stock-management/shared/scripts/
chmod +x /var/www/stock-management/shared/scripts/*.sh
```

### Phase B: PostgreSQL Staging Database Bootstrap
```bash
# 1. Connect as postgres superuser and run provisioning script
sudo -u postgres psql -f docs/STAGING_POSTGRES_PROVISIONING.sql

# Note: Ensure you replace placeholder passwords in STAGING_POSTGRES_PROVISIONING.sql
# with cryptographically random secrets before execution!
```

### Phase C: Environment Secrets Configuration
Save as `/var/www/stock-management/shared/.env.staging` (chmod 600):
```env
NODE_ENV=staging
PORT=3000
CLIENT_URL=https://staging.clothingstore.com

# Database Connection (Least-Privilege App Role)
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=stock_staging
DB_USERNAME=stock_app_user
DB_PASSWORD=REPLACE_WITH_STRONG_APP_SECRET
DB_POOL_MAX=20
DB_POOL_MIN=2
DB_SSL=false

# Rate Limiting
THROTTLE_TTL=60000
THROTTLE_LIMIT=120

# JWT Authentication
JWT_SECRET=REPLACE_WITH_CRYPTOGRAPHICALLY_SECURE_JWT_SECRET_AT_LEAST_32_CHARS
JWT_EXPIRES_IN=12h

# Documentation disabled in staging
ENABLE_SWAGGER=false

# Mock WhatsApp (Simulated only)
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_BUSINESS_ACCOUNT_ID=

# Migration Credentials (DDL role - used during deploy step)
DB_MIGRATOR_USERNAME=stock_migrator
DB_MIGRATOR_PASSWORD=REPLACE_WITH_STRONG_MIGRATOR_SECRET

# Backup Credentials (Read-only role - used in backup_db.sh)
DB_BACKUP_USERNAME=stock_backup_user
DB_BACKUP_PASSWORD=REPLACE_WITH_STRONG_BACKUP_SECRET
BACKUP_ENCRYPTION_KEY=REPLACE_WITH_STRONG_AES256_GPG_PASSPHRASE
```

### Phase D: NGINX Configuration & SSL Issuance
```bash
# 1. Copy NGINX configuration template
sudo cp docs/nginx.conf.template /etc/nginx/sites-available/stock-management.conf
sudo ln -sfn /etc/nginx/sites-available/stock-management.conf /etc/nginx/sites-enabled/

# 2. Check syntax (HTTP block only before cert issuance)
sudo nginx -t

# 3. Issue SSL certificate via Certbot
sudo certbot --nginx -d staging.clothingstore.com

# 4. Reload NGINX
sudo systemctl reload nginx
```

### Phase E: Initial Deployment & Health Verification
```bash
# Execute deployment script
/var/www/stock-management/shared/scripts/deploy.sh staging

# Verify PM2 service status
pm2 status
pm2 logs stock-backend --lines 20
```

### Phase F: Automated Backup Cron Setup
```bash
# Add to deploy user crontab (crontab -e)
0 2 * * * /var/www/stock-management/shared/scripts/backup_db.sh >> /var/www/stock-management/shared/logs/backup.log 2>&1
```
