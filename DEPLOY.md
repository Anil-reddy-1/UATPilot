# UATPilot - Production Deployment Guide

This guide covers deploying UATPilot to production using Docker Compose with multi-stage builds, nginx reverse proxy, and persistent volumes.
--- 




## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Required Environment Variables](#required-environment-variables)
3. [Pre-Deployment Setup](#pre-deployment-setup)
4. [Database Migrations](#database-migrations)
5. [Creating the First Admin User](#creating-the-first-admin-user)
6. [Deployment Steps](#deployment-steps)
7. [Post-Deployment Verification](#post-deployment-verification)
8. [Backup & Restore](#backup--restore)
9. [Log Locations](#log-locations)
10. [Troubleshooting](#troubleshooting)
11. [Updating the Application](#updating-the-application)

---

## Prerequisites

- **Docker** 20.10+ and **Docker Compose** 2.0+
- **Domain name** pointed to your server (for production TLS)
- **SSL/TLS certificates** (Let's Encrypt recommended)
- **Firewall rules** allowing ports 80 (HTTP) and 443 (HTTPS)
- Minimum **2GB RAM**, **2 CPU cores**, **20GB disk** (recommended: 4GB RAM, 4 cores, 50GB disk)

### External Service Accounts

Before deployment, create accounts and obtain credentials for:

1. **Firebase** - Authentication (https://console.firebase.google.com/)
2. **Google AI Studio** - Gemini API key (https://aistudio.google.com/app/apikey)
3. **Jira** - API token (https://id.atlassian.com/manage-profile/security/api-tokens)
4. **Brevo** (formerly Sendinblue) - Email API key (https://app.brevo.com/settings/keys/api)

---

## Required Environment Variables

Copy `.env.example` to `.env` and fill in ALL required values:

```bash
cp .env.example .env
```

### Critical Variables (Must Configure)

| Variable | Description | Example |
|----------|-------------|---------|
| `DB_PASS` | PostgreSQL password | `your_secure_password_here` |
| `REDIS_PASSWORD` | Redis password | `your_redis_password_here` |
| `FIREBASE_PROJECT_ID` | Firebase project ID | `uatpilot-prod` |
| `FIREBASE_CLIENT_EMAIL` | Firebase service account email | `firebase-adminsdk-xxx@project.iam.gserviceaccount.com` |
| `FIREBASE_PRIVATE_KEY` | Firebase private key (with newlines) | `"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"` |
| `VITE_FIREBASE_API_KEY` | Firebase web API key | `AIzaSyXXXXXXXXXXXXXXXXXXXXXX` |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase auth domain | `uatpilot-prod.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID (web) | `uatpilot-prod` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket | `uatpilot-prod.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID | `123456789012` |
| `VITE_FIREBASE_APP_ID` | Firebase app ID | `1:123456789012:web:abcdef123456` |
| `GEMINI_API_KEY` | Google Gemini API key | `AIzaSyXXXXXXXXXXXXXXXXXXXXXX` |
| `JIRA_BASE_URL` | Jira instance URL | `https://yourorg.atlassian.net` |
| `JIRA_EMAIL` | Jira user email | `admin@yourorg.com` |
| `JIRA_API_TOKEN` | Jira API token | `ATATT3xFfGF0XXXXXXXXXX` |
| `JIRA_PROJECT_KEY` | Jira project key for UAT issues | `UAT` |
| `JIRA_WEBHOOK_SECRET` | Shared secret Jira signs webhooks with (`openssl rand -hex 32`) | `3f9c…` |
| `BREVO_API_KEY` | Brevo API key | `xkeysib-XXXXXXXXXXXXXXXX` |
| `BREVO_SENDER_EMAIL` | From email address | `noreply@yourdomain.com` |
| `DOMAIN` | Your production domain | `uatpilot.yourdomain.com` |

### Optional Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `GEMINI_MODEL` | `gemini-2.5-flash` | AI model (use `gemini-2.5-pro` for complex reasoning) |
| `JIRA_UAT_LABEL` | `uat-origin` | Label for UAT issues in Jira |
| `JIRA_POLL_INTERVAL_MS` | `21600000` (6 h) | Safety-net check for missed webhooks |
| `LOG_LEVEL` | `info` | Logging level (debug, info, warn, error) |
| `POSTGRES_MAX_CONNECTIONS` | `100` | Max PostgreSQL connections |
| `POSTGRES_SHARED_BUFFERS` | `256MB` | PostgreSQL shared buffers |
| `REDIS_MAXMEMORY` | `256mb` | Redis max memory |

**See `.env.example` for complete list of variables.**

---

## Pre-Deployment Setup

### 1. Clone Repository

```bash
git clone <repository-url> uatpilot
cd uatpilot
```

### 2. Configure Environment

```bash
# Copy and edit environment file
cp .env.example .env
nano .env  # or use your preferred editor

# Verify no placeholder values remain
grep -E "your_|example|placeholder" .env && echo "⚠️  Found placeholder values!" || echo "✓ Environment looks good"
```

### 3. Generate TLS Certificates

#### Option A: Let's Encrypt (Recommended)

```bash
# Install certbot
sudo apt-get update
sudo apt-get install certbot

# Generate certificate (HTTP-01 challenge)
sudo certbot certonly --standalone -d uatpilot.yourdomain.com

# Copy to nginx directory
sudo cp /etc/letsencrypt/live/uatpilot.yourdomain.com/fullchain.pem ./nginx/certs/cert.pem
sudo cp /etc/letsencrypt/live/uatpilot.yourdomain.com/privkey.pem ./nginx/certs/key.pem
sudo chown $(whoami):$(whoami) ./nginx/certs/*.pem
```

#### Option B: Self-Signed (Development/Testing Only)

```bash
# Generate self-signed certificate (NOT for production)
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/certs/key.pem \
  -out nginx/certs/cert.pem \
  -subj "/CN=localhost"
```

### 4. Update Nginx Configuration

Edit `nginx/nginx.conf` and replace `server_name _;` with your actual domain:

```nginx
server_name uatpilot.yourdomain.com;
```

---

## Database Migrations

**⚠️ CRITICAL: Run migrations BEFORE starting the application**

### Initial Migration (First Deployment)

```bash
# Run all migrations
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js up

# Expected output:
# > Running migrations...
# > ✓ 001_create-enums.js
# > ✓ 002_alter-users-table.js
# > ✓ 003_create-brds-table.js
# > ... (11 migrations total)
# > All migrations completed successfully
```

### Migration Commands

```bash
# Check migration status
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js

# Run specific migration
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js up 5

# Rollback last migration
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js down

# Rollback and re-run last migration
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js redo
```

### Migration Files Location

Migrations are in `backend/migrations/`:
- `001_create-enums.js` - User roles and status enums
- `002_alter-users-table.js` - Users table schema
- `003_create-brds-table.js` - BRDs table
- `004_create-checklists-table.js` - Checklists table
- `005_create-checklist-items-table.js` - Checklist items
- `006_create-issues-table.js` - Issues table
- `007_create-signoffs-table.js` - Sign-offs table
- `008_create-audit-logs-table.js` - Audit logging
- `009_create-updated-at-trigger.js` - Auto-update timestamps
- `010_add-reminded-at-column.js` - Reminder tracking
- `011_add-jira-sync-status.js` - Jira integration status

---

## Creating the First Admin User

**The system does NOT allow self-service admin registration.** You must create the first admin manually.

### Method 1: Using the Seed Script (Recommended)

The seed script creates (or updates) four accounts, one per role: `admin@uatpilot.app`, `pm_ba@uatpilot.app`, `business_owner@uatpilot.app` and `business_user@uatpilot.app`, and sets their Firebase role claims.

1. Set their passwords in `backend/.env` (never in code, never committed):

```bash
SEED_ADMIN_PASSWORD=...
SEED_PM_BA_PASSWORD=...
SEED_BUSINESS_OWNER_PASSWORD=...
SEED_BUSINESS_USER_PASSWORD=...
```

   Any you leave unset: an existing account keeps its current password; a new account gets a random password printed once in the output.

2. Run the seed script:

```bash
docker compose -f docker-compose.prod.yaml run --rm api node src/seed.js
```

   Re-running it with new values rotates the passwords.

### Method 2: Direct SQL Insert

1. Get Firebase UID:
   - Sign up a user through Firebase Authentication
   - Go to Firebase Console → Authentication → Users
   - Copy the User UID

2. Insert admin user directly:

```bash
# Connect to database
docker compose -f docker-compose.prod.yaml exec db psql -U postgres -d uatpilot

# Insert admin user
INSERT INTO users (id, firebase_uid, email, display_name, role, created_at, updated_at)
VALUES (
  gen_random_uuid(),
  'firebase-uid-from-step-1',
  'admin@yourdomain.com',
  'Admin User',
  'admin',
  NOW(),
  NOW()
);
```

### Method 3: Promote Existing User

```bash
# Connect to database
docker compose -f docker-compose.prod.yaml exec db psql -U postgres -d uatpilot

# Promote user to admin
UPDATE users SET role = 'admin' WHERE email = 'user@yourdomain.com';
```

### Verify Admin User

```bash
# Connect to database
docker compose -f docker-compose.prod.yaml exec db psql -U postgres -d uatpilot

# Check admin user
SELECT id, email, role, created_at FROM users WHERE role = 'admin';
```

---

## Deployment Steps

### 1. Build and Start Services

```bash
# Build images (first time or after code changes)
docker compose -f docker-compose.prod.yaml build

# Start all services in detached mode
docker compose -f docker-compose.prod.yaml up -d

# View logs
docker compose -f docker-compose.prod.yaml logs -f
```

### 2. Verify Services are Running

```bash
# Check container status
docker compose -f docker-compose.prod.yaml ps

# Expected output:
# NAME                  STATUS              PORTS
# uatpilot-nginx        Up (healthy)        0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp
# uatpilot-frontend     Up (healthy)        
# uatpilot-backend      Up (healthy)        
# uatpilot-db           Up (healthy)        
# uatpilot-redis        Up (healthy)
```

### 3. Test Health Endpoints

```bash
# Test backend health (internal)
docker compose -f docker-compose.prod.yaml exec api wget -qO- http://localhost:5000/api/v1/health

# Test via nginx (external)
curl https://yourdomain.com/api/v1/health
```

---

## Post-Deployment Verification

### Checklist

- [ ] All containers are running and healthy
- [ ] Database migrations completed successfully
- [ ] First admin user created
- [ ] HTTPS redirects working (HTTP → HTTPS)
- [ ] SSL certificate is valid (not self-signed in production)
- [ ] Backend health endpoint returns 200
- [ ] Frontend loads without errors
- [ ] Can log in with admin user
- [ ] Admin dashboard displays
- [ ] Can upload a test BRD
- [ ] Gemini API integration working (test checklist generation)
- [ ] Jira integration configured (check admin settings)
- [ ] Jira webhook connected: admin **Integrations** page shows a recent delivery as "Applied" (see [Jira Webhook Setup](#jira-webhook-setup))
- [ ] Email notifications working (check Brevo logs)

### Smoke Tests

```bash
# 1. Test frontend accessibility
curl -I https://yourdomain.com

# 2. Test API health
curl https://yourdomain.com/api/v1/health

# 3. Test authentication (should return 401)
curl https://yourdomain.com/api/users/me

# 4. Check logs for errors
docker compose -f docker-compose.prod.yaml logs --tail=100 api | grep -i error
docker compose -f docker-compose.prod.yaml logs --tail=100 nginx | grep -i error
```

---

## Jira Webhook Setup

UATPilot learns about Jira status changes through a signed webhook; a check every 6 hours catches anything missed.

1. Set `JIRA_WEBHOOK_SECRET` in the backend environment (`openssl rand -hex 32`) and restart the API.
2. In Jira (as a Jira admin): **Settings → System → WebHooks → Create a WebHook**.
   - **URL:** `https://<your-domain>/api/v1/webhooks/jira`
   - **Secret:** the same value as `JIRA_WEBHOOK_SECRET`
   - **Events → JQL:** `project = <JIRA_PROJECT_KEY> AND labels = "<JIRA_UAT_LABEL>"`
   - Tick **Issue: updated** and **Issue: deleted**, then save.
3. Change the status of a UAT issue in Jira. The admin **Integrations** page should show the delivery as **Applied**.

Troubleshooting: *Rejected (bad signature)* means the secrets don't match; a 503 from the endpoint means the secret isn't set on the server; nothing arriving at all usually means Jira can't reach the URL (check DNS/TLS and that nginx forwards `/api/`).

---

## Backup & Restore

### PostgreSQL Database Backup

#### Automated Backup Script

Create `scripts/backup-db.sh`:

```bash
#!/bin/bash
# Backup PostgreSQL database

BACKUP_DIR="./backups/postgres"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="uatpilot_backup_${DATE}.sql.gz"

mkdir -p "$BACKUP_DIR"

docker compose -f docker-compose.prod.yaml exec -T db pg_dump -U postgres -d uatpilot | gzip > "${BACKUP_DIR}/${BACKUP_FILE}"

echo "Backup completed: ${BACKUP_DIR}/${BACKUP_FILE}"

# Keep only last 7 days of backups
find "$BACKUP_DIR" -name "*.sql.gz" -mtime +7 -delete
```

#### Manual Backup

```bash
# Create backup directory
mkdir -p ./backups/postgres

# Backup database
docker compose -f docker-compose.prod.yaml exec -T db pg_dump -U postgres -d uatpilot | gzip > ./backups/postgres/backup_$(date +%Y%m%d_%H%M%S).sql.gz
```

#### Restore from Backup

```bash
# Stop application (keep database running)
docker compose -f docker-compose.prod.yaml stop api web nginx

# Restore database
gunzip -c ./backups/postgres/backup_YYYYMMDD_HHMMSS.sql.gz | \
  docker compose -f docker-compose.prod.yaml exec -T db psql -U postgres -d uatpilot

# Restart application
docker compose -f docker-compose.prod.yaml start api web nginx
```

### Redis Data Backup

```bash
# Create backup directory
mkdir -p ./backups/redis

# Trigger Redis save
docker compose -f docker-compose.prod.yaml exec redis redis-cli -a "${REDIS_PASSWORD}" BGSAVE

# Wait for save to complete (check with LASTSAVE)
docker compose -f docker-compose.prod.yaml exec redis redis-cli -a "${REDIS_PASSWORD}" LASTSAVE

# Copy dump file
docker compose -f docker-compose.prod.yaml exec redis cat /data/dump.rdb > ./backups/redis/dump_$(date +%Y%m%d_%H%M%S).rdb
```

### BRD Files Backup

```bash
# Backup uploaded BRD files
docker run --rm -v uatpilot-brd-uploads:/data -v $(pwd)/backups/brds:/backup alpine \
  tar czf /backup/brds_backup_$(date +%Y%m%d_%H%M%S).tar.gz -C /data .
```

### Automated Backup Cron Job

```bash
# Add to crontab (daily at 2 AM)
crontab -e

# Add this line:
0 2 * * * /path/to/uatpilot/scripts/backup-db.sh >> /var/log/uatpilot-backup.log 2>&1
```

---

## Log Locations

### Container Logs

```bash
# View all logs
docker compose -f docker-compose.prod.yaml logs -f

# View specific service logs
docker compose -f docker-compose.prod.yaml logs -f api
docker compose -f docker-compose.prod.yaml logs -f nginx

# Last 100 lines
docker compose -f docker-compose.prod.yaml logs --tail=100 api

# Save logs to file
docker compose -f docker-compose.prod.yaml logs --no-color > deployment.log
```

### Application Logs (Volume-Persisted)

```bash
# Backend application logs
docker compose -f docker-compose.prod.yaml exec api ls -lh /app/logs/

# View backend logs
docker compose -f docker-compose.prod.yaml exec api tail -f /app/logs/app.log

# Copy logs to host
docker cp uatpilot-backend:/app/logs ./logs-backup/
```

### Nginx Logs (Volume-Persisted)

```bash
# View nginx access logs
docker compose -f docker-compose.prod.yaml exec nginx tail -f /var/log/nginx/access.log

# View nginx error logs
docker compose -f docker-compose.prod.yaml exec nginx tail -f /var/log/nginx/error.log

# Copy nginx logs to host
docker run --rm -v uatpilot-nginx-logs:/logs -v $(pwd)/logs-backup:/backup alpine \
  cp -r /logs /backup/nginx-logs
```

### Database Logs

```bash
# View PostgreSQL logs
docker compose -f docker-compose.prod.yaml logs db | tail -50

# Connect to database and view query logs (if enabled)
docker compose -f docker-compose.prod.yaml exec db psql -U postgres -d uatpilot -c "SELECT * FROM pg_stat_statements LIMIT 10;"
```

---

## Troubleshooting

### Services Won't Start

```bash
# Check Docker resources
docker system df

# Check for port conflicts
sudo netstat -tlnp | grep -E ':(80|443|5432|6379)\s'

# Check container health
docker compose -f docker-compose.prod.yaml ps
docker compose -f docker-compose.prod.yaml logs <service-name>

# Rebuild containers
docker compose -f docker-compose.prod.yaml down
docker compose -f docker-compose.prod.yaml build --no-cache
docker compose -f docker-compose.prod.yaml up -d
```

### Database Connection Errors

```bash
# Test database connectivity
docker compose -f docker-compose.prod.yaml exec api node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT NOW()').then(r => console.log('✓ DB Connected:', r.rows[0])).catch(e => console.error('✗ DB Error:', e.message));"

# Check database is ready
docker compose -f docker-compose.prod.yaml exec db pg_isready -U postgres

# View database logs
docker compose -f docker-compose.prod.yaml logs db --tail=50
```

### Redis Connection Errors

```bash
# Test Redis connectivity
docker compose -f docker-compose.prod.yaml exec redis redis-cli -a "${REDIS_PASSWORD}" ping

# Check Redis stats
docker compose -f docker-compose.prod.yaml exec redis redis-cli -a "${REDIS_PASSWORD}" INFO stats
```

### SSL Certificate Issues

```bash
# Check certificate validity
openssl x509 -in nginx/certs/cert.pem -text -noout

# Test SSL connection
openssl s_client -connect yourdomain.com:443 -servername yourdomain.com

# Renew Let's Encrypt certificate
sudo certbot renew
sudo cp /etc/letsencrypt/live/yourdomain.com/*.pem ./nginx/certs/
docker compose -f docker-compose.prod.yaml restart nginx
```

### Frontend Build Errors

```bash
# Check build logs
docker compose -f docker-compose.prod.yaml logs web

# Rebuild frontend
docker compose -f docker-compose.prod.yaml build --no-cache web
docker compose -f docker-compose.prod.yaml up -d web
```

### High Memory Usage

```bash
# Check container memory usage
docker stats

# Adjust PostgreSQL memory settings in docker-compose.prod.yaml
# Adjust Redis maxmemory in docker-compose.prod.yaml

# Restart services
docker compose -f docker-compose.prod.yaml restart
```

---

## Updating the Application

### Standard Update (Code Changes)

```bash
# 1. Pull latest code
git pull origin main

# 2. Stop services
docker compose -f docker-compose.prod.yaml down

# 3. Backup database (recommended)
./scripts/backup-db.sh

# 4. Run new migrations (if any)
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js up

# 5. Rebuild images
docker compose -f docker-compose.prod.yaml build

# 6. Start services
docker compose -f docker-compose.prod.yaml up -d

# 7. Verify deployment
docker compose -f docker-compose.prod.yaml ps
docker compose -f docker-compose.prod.yaml logs --tail=50
```

### Zero-Downtime Update (Blue-Green Deployment)

For production systems requiring zero downtime, use a reverse proxy (e.g., Traefik, HAProxy) to route traffic between blue (current) and green (new) deployments.

### Rollback

```bash
# 1. Stop current deployment
docker compose -f docker-compose.prod.yaml down

# 2. Restore database backup (if needed)
gunzip -c ./backups/postgres/backup_YYYYMMDD_HHMMSS.sql.gz | \
  docker compose -f docker-compose.prod.yaml exec -T db psql -U postgres -d uatpilot

# 3. Rollback migrations (if needed)
docker compose -f docker-compose.prod.yaml run --rm api node scripts/migrate.js down

# 4. Checkout previous version
git checkout <previous-commit-or-tag>

# 5. Rebuild and start
docker compose -f docker-compose.prod.yaml build
docker compose -f docker-compose.prod.yaml up -d
```

---

## Security Best Practices

- **Never commit `.env` files** - Use environment-specific `.env` files not tracked in Git
- **Rotate secrets regularly** - Update passwords, API keys, and tokens periodically
- **Use strong passwords** - Minimum 16 characters, mix of upper/lower/numbers/symbols
- **Enable firewall rules** - Only allow ports 80, 443, and SSH
- **Keep Docker updated** - Regularly update Docker and Docker Compose
- **Monitor logs** - Set up log aggregation and alerting (e.g., ELK, Grafana Loki)
- **Regular backups** - Automate daily backups and test restoration
- **SSL/TLS only** - Never serve application over plain HTTP in production
- **Limit container privileges** - Containers run as non-root users
- **Network isolation** - Services communicate only via internal Docker network

---

## Monitoring & Maintenance

### Recommended Monitoring Stack

- **Prometheus** + **Grafana** - Metrics and dashboards
- **Loki** - Log aggregation
- **Uptime Kuma** - Uptime monitoring
- **Sentry** - Error tracking

### Health Monitoring

```bash
# Create health check script
cat > scripts/health-check.sh << 'EOF'
#!/bin/bash
DOMAIN="https://yourdomain.com"
if curl -sf "$DOMAIN/api/v1/health" > /dev/null; then
  echo "✓ Application is healthy"
  exit 0
else
  echo "✗ Application is unhealthy"
  exit 1
fi
EOF

chmod +x scripts/health-check.sh

# Add to crontab (every 5 minutes)
*/5 * * * * /path/to/uatpilot/scripts/health-check.sh || /path/to/uatpilot/scripts/alert-admin.sh
```

---

## Support & Additional Resources

- **README.md** - System overview and architecture
- **Backend API Reference** - `backend/BRD_API_REFERENCE.md`
- **Environment Variables** - `.env.example`
- **Docker Documentation** - https://docs.docker.com/
- **Let's Encrypt** - https://letsencrypt.org/getting-started/

---

**Last Updated:** 2026-08-06  
**Version:** 1.0.0
