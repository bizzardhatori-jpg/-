# ============================================
# Drug Tracker Server - Production Dockerfile
# ============================================

# --- Stage 1: Install dependencies ---
FROM node:22-slim AS deps

RUN corepack enable && corepack prepare pnpm@10.10.0 --activate

WORKDIR /app

# Copy workspace config
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/

# Install all dependencies (including devDependencies for tsx & prisma)
RUN pnpm install --frozen-lockfile

# --- Stage 2: Build ---
FROM node:22-slim AS build

RUN corepack enable && corepack prepare pnpm@10.10.0 --activate

WORKDIR /app

# Copy deps from previous stage
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=deps /app/packages/server/node_modules ./packages/server/node_modules

# Copy source code
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/server/ packages/server/

# Generate Prisma client
RUN cd packages/server && npx prisma generate

# --- Stage 3: Production ---
FROM node:22-slim

RUN corepack enable && corepack prepare pnpm@10.10.0 --activate

WORKDIR /app

# Copy everything from build stage
COPY --from=build /app ./

# Copy entrypoint script
COPY deploy/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV NODE_ENV=production

EXPOSE 3001

ENTRYPOINT ["/entrypoint.sh"]
