# Story 1.2: Docker Compose 开发环境就绪

Status: review

## Story

As a 开发者,
I want 一键启动 MySQL 和 Redis 本地开发服务,
So that 后端服务可以直接连接数据库和缓存，无需手动安装配置。

## Acceptance Criteria

1. 在项目根目录执行 `docker compose up -d` 后，MySQL 8.0 容器启动并监听 3306 端口，使用 `.env` 中配置的 root 密码和数据库名
2. Redis 7.x 容器启动并监听 6379 端口
3. MySQL 数据卷持久化至 Docker named volume，容器重启数据不丢失
4. 提供 `.env.example` 文件包含所有必需环境变量（DB_HOST、DB_PORT、DB_USER、DB_PASSWORD、DB_NAME、REDIS_HOST、REDIS_PORT、JWT_SECRET 等）
5. docker-compose.dev.yml 覆盖文件暴露调试端口
6. 执行 `docker compose down` 后容器干净停止

## Tasks / Subtasks

- [x] Task 1: 创建 docker-compose.yml 主配置文件 (AC: #1, #2, #3)
  - [x] 1.1 在 `drug-tracker/` 根目录创建 `docker-compose.yml`（不使用 `version` 字段，采用 Compose Specification 规范）
  - [x] 1.2 配置 `mysql` 服务：镜像 `mysql:8.0`，端口 3306:3306，环境变量从 `.env` 读取（MYSQL_ROOT_PASSWORD、MYSQL_DATABASE），named volume `mysql-data` 挂载到 `/var/lib/mysql`，健康检查（mysqladmin ping），restart: unless-stopped
  - [x] 1.3 配置 `redis` 服务：镜像 `redis:7`，端口 6379:6379，named volume `redis-data` 挂载到 `/data`，健康检查（redis-cli ping），restart: unless-stopped
  - [x] 1.4 声明顶层 `volumes:` 段，定义 `mysql-data` 和 `redis-data` 两个 named volume

- [x] Task 2: 创建 docker-compose.dev.yml 开发覆盖配置 (AC: #5)
  - [x] 2.1 创建 `docker-compose.dev.yml`，使用 Compose `extends` 或覆盖模式
  - [x] 2.2 MySQL 服务追加暴露 33060 端口（MySQL X Protocol 调试用）
  - [x] 2.3 Redis 服务追加 `command: redis-server --appendonly yes`（开发环境开启 AOF 持久化便于调试）
  - [x] 2.4 可选：添加 Adminer/phpMyAdmin 服务便于数据库可视化调试（端口 8080）

- [x] Task 3: 完善 .env.example 环境变量模板 (AC: #4)
  - [x] 3.1 在 `drug-tracker/.env.example` 中**追加** Docker Compose 相关变量（注意：Story 1.1 已创建此文件骨架，本 Story 追加内容而非覆盖）
  - [x] 3.2 必需变量清单：DB_HOST=localhost、DB_PORT=3306、DB_USER=root、DB_PASSWORD=drug_tracker_dev_2026、DB_NAME=drug_tracker、REDIS_HOST=localhost、REDIS_PORT=6379、JWT_SECRET=your_jwt_secret_here_change_in_production、MYSQL_ROOT_PASSWORD=${DB_PASSWORD}
  - [x] 3.3 添加注释分组：`# === Database ===`、`# === Redis ===`、`# === JWT ===`

- [x] Task 4: 验证 Docker Compose 环境 (AC: #1, #2, #3, #6)
  - [x] 4.1 执行 `docker compose up -d` 确认两个容器均启动成功
  - [x] 4.2 验证 MySQL 连通性：`docker compose exec mysql mysqladmin ping -h localhost`
  - [x] 4.3 验证 Redis 连通性：`docker compose exec redis redis-cli ping`（应返回 PONG）
  - [x] 4.4 验证 MySQL 数据库创建：`docker compose exec mysql mysql -u root -p -e "SHOW DATABASES;"` 确认 `drug_tracker` 库存在
  - [x] 4.5 验证数据持久化：停止并重启容器，确认数据不丢失
  - [x] 4.6 执行 `docker compose down` 确认容器干净停止
  - [x] 4.7 执行 `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d` 验证覆盖配置正常

## Dev Notes

### 关键技术版本（2026-03-17 研究验证）

| 技术 | Docker 镜像标签 | 实际版本 | 备注 |
|------|----------------|----------|------|
| **MySQL** | `mysql:8.0` | 8.0.45 | `mysql:latest` 已指向 9.6.0，必须显式指定 `8.0` |
| **Redis** | `redis:7` | 7.4.8 | `redis:latest` 已指向 8.6.1，必须显式指定 `7` |
| **Docker Compose** | — | V2 (v2.40+) | 使用 `docker compose`（Go 插件），不使用 `docker-compose`（Python 已废弃） |

### Docker Compose 文件规范（2026 最新）

- **不写 `version` 字段**。Docker Compose V2 使用 Compose Specification，`version: "3.8"` 已废弃，最新版可能报错或警告
- 容器命名规则已从下划线 `project_service_1` 改为连字符 `project-service-1`
- 使用 `depends_on` + `condition: service_healthy` 实现服务依赖健康等待

### MySQL 8.0 配置要点

- 默认认证插件为 `caching_sha2_password`（从 8.0.4 起），Prisma/mysql2 驱动兼容此插件，**无需降级为 mysql_native_password**
- 初始化期间 MySQL 会运行临时服务器，`mysqladmin ping` 可能过早返回成功，健康检查需设置 `start_period: 30s`
- 环境变量 `MYSQL_ROOT_PASSWORD` 和 `MYSQL_DATABASE` 仅在首次初始化（volume 为空）时生效

### Redis 7.x 配置要点

- Redis 启动极快，`start_period: 5s` 足够
- 开发环境建议开启 AOF 持久化（`--appendonly yes`），避免容器重启丢失调试数据
- 本项目 Redis 用途：房间状态（Hash per Room）、JWT 会话、验证码答案、限流计数器

### 前一个 Story 1-1 关键上下文

- **Node.js 版本修正：** pnpm 10 要求 Node.js 22+（Story 1-1 已确认），架构文档中 Docker 部署原写 "Node.js 20 LTS" 需修正。本 Story 的 docker-compose.yml 暂不配置 server 服务（server 容器化在后续 Story 中实现），但需在注释或文档中标注 Node.js 22+ 的要求
- **Monorepo 根目录为 `drug-tracker/`**，docker-compose.yml 放在此目录下
- **`.env.example` 已在 Story 1-1 中创建**，包含 DB_HOST、DB_PORT、DB_USER、DB_PASSWORD、DB_NAME、REDIS_HOST、REDIS_PORT、JWT_SECRET。本 Story 需**追加**而非覆盖，确保添加 MYSQL_ROOT_PASSWORD 等 Docker 专属变量
- **Story 1-1 状态：** ready-for-dev（尚未实施）。如果 Story 1-1 尚未执行，本 Story 需确保 `drug-tracker/` 目录和 `.env.example` 同步创建

### 架构文档指定的 Docker Compose 部署拓扑

| 服务 | 镜像 | 端口 | 职责 | 本 Story 范围 |
|------|------|------|------|--------------|
| server | Node.js 22+ | 3000 | Express + Socket.io | ❌ 不在本 Story（Story 1.3） |
| mysql | MySQL 8.0 | 3306 | 持久化存储 | ✅ 本 Story 创建 |
| redis | Redis 7.x | 6379 | 房间状态+会话+限流 | ✅ 本 Story 创建 |
| admin | Nginx | 80 | 管理后台 SPA | ❌ 不在本 Story（Story 1.5） |

**本 Story 仅创建 mysql 和 redis 两个服务。** server 和 admin 服务的 Docker 配置在后续 Story 中增量添加。docker-compose.yml 的结构应便于后续追加服务。

### docker-compose.yml 参考实现

```yaml
# Compose Specification（无 version 字段）

services:
  mysql:
    image: mysql:8.0
    container_name: drug-tracker-mysql
    restart: unless-stopped
    ports:
      - "${DB_PORT:-3306}:3306"
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_PASSWORD}
      MYSQL_DATABASE: ${DB_NAME}
    volumes:
      - mysql-data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s

  redis:
    image: redis:7
    container_name: drug-tracker-redis
    restart: unless-stopped
    ports:
      - "${REDIS_PORT:-6379}:6379"
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 3
      start_period: 5s

volumes:
  mysql-data:
  redis-data:
```

### docker-compose.dev.yml 参考实现

```yaml
services:
  mysql:
    ports:
      - "33060:33060"

  redis:
    command: redis-server --appendonly yes
```

使用方式：`docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d`

### .env.example 追加内容参考

```bash
# === Docker Compose ===
MYSQL_ROOT_PASSWORD=${DB_PASSWORD}

# === Database ===
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=drug_tracker_dev_2026
DB_NAME=drug_tracker

# === Redis ===
REDIS_HOST=localhost
REDIS_PORT=6379

# === JWT ===
JWT_SECRET=your_jwt_secret_here_change_in_production

# === Node.js (开发+部署均需 22+，因 pnpm 10 要求) ===
# NODE_ENV=development
```

### 命名规范（本 Story 适用）

| 维度 | 规范 | 示例 |
|------|------|------|
| Docker 容器名 | kebab-case，项目前缀 | `drug-tracker-mysql` |
| Docker volume 名 | kebab-case | `mysql-data` |
| 环境变量 | UPPER_SNAKE_CASE | `DB_PASSWORD`、`REDIS_HOST` |
| 文件名 | kebab-case | `docker-compose.yml`、`docker-compose.dev.yml` |

### 反模式（禁止）

- ❌ 在 docker-compose.yml 中写 `version: "3.8"`（已废弃，会报警告）
- ❌ 使用 `docker-compose`（Python V1 已 EOL），必须使用 `docker compose`（Go V2 插件）
- ❌ 将密码硬编码在 docker-compose.yml 中（必须通过 `.env` 注入）
- ❌ 使用 `mysql:latest` 或 `redis:latest`（latest 已指向新大版本）
- ❌ 省略健康检查（后续 Story 1.3 的 server 服务需要 `depends_on: condition: service_healthy`）
- ❌ 使用 bind mount 替代 named volume（named volume 性能更好且 Docker 原生管理）
- ❌ 覆盖 Story 1-1 已创建的 `.env.example`（应追加内容）

### Project Structure Notes

- 本 Story 在 `drug-tracker/` 根目录创建 `docker-compose.yml` 和 `docker-compose.dev.yml`
- 与架构文档 `Complete Project Directory Structure` 中的路径完全对齐
- Story 1.3（后端框架）将在 docker-compose.yml 中追加 server 服务的 Dockerfile 和配置
- Story 1.5（管理后台）将追加 admin 服务的 Nginx + Dockerfile 配置

### 后续 Story 的影响

- **Story 1.3** 将使用 `depends_on` + `condition: service_healthy` 依赖本 Story 创建的 mysql 和 redis 服务
- **Story 1.3** 的 Prisma `DATABASE_URL` 格式：`mysql://root:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}`
- **Story 1.3** 的 ioredis 连接：`redis://${REDIS_HOST}:${REDIS_PORT}`
- Docker named volume 确保跨 Story 开发时数据持久化不丢失

### References

- [Source: architecture.md#Infrastructure & Deployment - Docker Compose 部署拓扑]
- [Source: architecture.md#日志策略 - Docker volume 日志存储]
- [Source: architecture.md#Complete Project Directory Structure - docker-compose.yml 位置]
- [Source: epics.md#Story 1.2 - Acceptance Criteria]
- [Source: 1-1-monorepo-scaffolding-and-shared-package-init.md#Node.js 版本冲突说明]
- [Source: 1-1-monorepo-scaffolding-and-shared-package-init.md#.env.example 环境变量模板]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

- Docker Compose 配置验证通过（`docker compose config`）
- MySQL 8.0 容器健康检查通过（`mysqladmin ping`，`start_period: 30s` 等待初始化）
- Redis 7 容器健康检查通过（`redis-cli ping` 返回 PONG）
- `.env` 中 `MYSQL_ROOT_PASSWORD=${DB_PASSWORD}` 产生无害的 Docker Compose 警告（`.env` 文件不支持变量插值），但 `docker-compose.yml` 中的 `${DB_PASSWORD}` 正确解析

### Completion Notes List

- ✅ Task 1: 创建 `docker-compose.yml`，MySQL 8.0 + Redis 7 服务，Compose Specification 规范（无 version 字段），named volumes，健康检查
- ✅ Task 2: 创建 `docker-compose.dev.yml`，MySQL X Protocol 33060 端口，Redis AOF 持久化，Adminer 数据库管理 8080 端口
- ✅ Task 3: 更新 `.env.example`，追加 `MYSQL_ROOT_PASSWORD`、`DB_PASSWORD` 默认值、注释分组、Node.js 版本备注
- ✅ Task 4: 全部 7 项验证通过：容器启动、MySQL 连通性、Redis PONG、数据库创建、数据持久化、干净停止、dev 覆盖配置

### File List

- `drug-tracker/docker-compose.yml` — 新建，MySQL 8.0 + Redis 7 主配置
- `drug-tracker/docker-compose.dev.yml` — 新建，开发环境覆盖（33060 端口、AOF、Adminer）
- `drug-tracker/.env.example` — 修改，追加 Docker Compose 相关环境变量和注释分组
- `drug-tracker/.env` — 新建（从 .env.example 复制，用于本地开发，已在 .gitignore 中）

### Change Log

- 2026-03-17: Story 上下文创建完成，ready-for-dev
- 2026-03-17: 全部 4 个 Task 实施完成并验证通过，状态更新为 review
