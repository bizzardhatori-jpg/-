# Stage 1: Build
FROM node:22-alpine AS builder
RUN corepack enable && corepack prepare pnpm@10.10.0 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml .npmrc ./
COPY packages/shared/package.json packages/shared/
COPY packages/admin/package.json packages/admin/

RUN pnpm install --frozen-lockfile

COPY packages/shared/ packages/shared/
COPY packages/admin/ packages/admin/
COPY tsconfig.base.json ./

RUN pnpm --filter @drug-tracker/admin build

# Stage 2: Serve
FROM nginx:stable-alpine
COPY packages/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/packages/admin/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
