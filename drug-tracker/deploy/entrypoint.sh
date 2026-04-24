#!/bin/sh
set -e

echo "=== Drug Tracker Server Starting ==="
echo "Environment: ${NODE_ENV}"

# Wait for MySQL to be ready
echo "Waiting for MySQL..."
until node -e "
const net = require('net');
const s = net.createConnection({host: process.env.DB_HOST, port: process.env.DB_PORT});
s.on('connect', () => { s.destroy(); process.exit(0); });
s.on('error', () => process.exit(1));
" 2>/dev/null; do
  echo "MySQL not ready, retrying in 2s..."
  sleep 2
done
echo "MySQL is ready!"

# Wait for Redis to be ready
echo "Waiting for Redis..."
until node -e "
const net = require('net');
const s = net.createConnection({host: process.env.REDIS_HOST, port: process.env.REDIS_PORT});
s.on('connect', () => { s.destroy(); process.exit(0); });
s.on('error', () => process.exit(1));
" 2>/dev/null; do
  echo "Redis not ready, retrying in 2s..."
  sleep 2
done
echo "Redis is ready!"

# Run Prisma migrations
echo "Running database migrations..."
cd /app/packages/server
npx prisma migrate deploy
echo "Migrations complete!"

# Seed database (idempotent - uses upsert)
echo "Seeding database..."
npx tsx prisma/seed.ts
echo "Seed complete!"

# Start server with tsx (handles TypeScript workspace imports)
echo "Starting server on port ${PORT}..."
exec npx tsx src/app.ts
