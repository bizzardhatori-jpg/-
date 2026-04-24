#!/bin/bash
# ============================================
# Drug Tracker - One-Click Deploy Script
# ============================================
# Usage: bash deploy.sh
set -e

PROJECT_DIR="/opt/drug-tracker"
ADMIN_DIR="/var/www/drug-tracker-admin"

echo "=========================================="
echo "  Drug Tracker Production Deployment"
echo "=========================================="

# 1. Create project directory
echo "[1/6] Creating project directory..."
mkdir -p $PROJECT_DIR
mkdir -p $ADMIN_DIR

# 2. Copy production env if not exists
if [ ! -f "$PROJECT_DIR/.env" ]; then
    echo "[2/6] Creating .env from template..."
    cp /tmp/drug-tracker-deploy/.env.production $PROJECT_DIR/.env
    echo "⚠️  请编辑 $PROJECT_DIR/.env 修改密码和JWT密钥！"
else
    echo "[2/6] .env already exists, skipping..."
fi

# 3. Copy docker-compose and build files
echo "[3/6] Copying deployment files..."
cp -r /tmp/drug-tracker-deploy/* $PROJECT_DIR/
cd $PROJECT_DIR

# 4. Build and start containers
echo "[4/6] Building Docker images..."
docker compose -f docker-compose.production.yml --env-file .env build --no-cache

echo "[5/6] Starting services..."
docker compose -f docker-compose.production.yml --env-file .env up -d

# 5. Wait for services to be healthy
echo "[6/6] Waiting for services to start..."
sleep 10

# Check status
echo ""
echo "=========================================="
echo "  Deployment Status"
echo "=========================================="
docker compose -f docker-compose.production.yml ps

echo ""
echo "Server logs (last 20 lines):"
docker logs drug-tracker-server --tail 20 2>&1

echo ""
echo "=========================================="
echo "  ✅ Deployment Complete!"
echo "=========================================="
echo "API: http://127.0.0.1:3001/api/health"
echo "Admin dashboard: Check Nginx config"
echo ""
echo "⚠️  Next steps:"
echo "  1. Edit $PROJECT_DIR/.env (change passwords!)"
echo "  2. Configure Nginx (copy drug-tracker.conf)"
echo "  3. Upload admin static files to $ADMIN_DIR"
echo "  4. Reload Nginx: nginx -s reload"
