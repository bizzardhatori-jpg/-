# Story 1.3: 后端服务基础框架与 DB 连通性

Status: review

## Story

As a 开发者,
I want 搭建 Express + Socket.io 后端骨架并验证 MySQL 和 Redis 连通性,
So that 后续业务功能可以直接在此框架上增量开发。

## Acceptance Criteria

1. Docker Compose 中 MySQL 和 Redis 已启动（Story 1.2），在 `packages/server` 执行 `pnpm dev` 后，Express 监听 3000 端口，`GET /api/health` 返回 `{ "status": "ok" }`
2. 所有路由统一挂载在 `/api` 前缀下
3. Socket.io 挂载于同一 HTTP Server，客户端可建立 WebSocket 连接
4. Prisma Client 初始化成功，schema.prisma 包含一个连通性验证用的最小模型（如 `SystemStatus`），`prisma migrate dev` 执行成功
5. ioredis 连接成功，`GET /api/health` 响应中包含 redis 连接状态
6. 项目结构符合架构文档：`src/config/`、`src/middleware/`、`src/routes/`、`src/socket/`、`src/services/` 目录已建立
7. 统一错误处理中间件 `errorHandler.ts` 骨架就位，捕获未处理异常返回 `{ code, error, message }` 格式
8. tsconfig.json 继承根目录 tsconfig.base.json
9. `@drug-tracker/shared` 可正常 import

## Tasks / Subtasks

- [x] Task 1: 安装后端核心依赖 (AC: #1, #3, #4, #5)
  - [x] 1.1 在 `packages/server` 安装运行时依赖：`express`、`socket.io`、`ioredis`、`prisma`（CLI）、`@prisma/client`、`@prisma/adapter-mariadb`（Prisma 7 必需的 MySQL driver adapter）、`winston`、`dotenv`、`cors`
  - [x] 1.2 安装开发依赖：`typescript`、`tsx`、`@types/express`、`@types/cors`、`vitest`
  - [x] 1.3 在 `package.json` 添加脚本：`"dev": "tsx watch src/app.ts"`、`"build": "tsc"`、`"start": "node dist/app.js"`、`"db:migrate": "prisma migrate dev"`、`"db:generate": "prisma generate"`、`"db:studio": "prisma studio"`
  - [x] 1.4 **pnpm 10 注意：** 如果 Prisma 的 `postinstall` 脚本被阻断，需在根目录 `pnpm-workspace.yaml` 的 `onlyBuiltDependencies` 中添加 `prisma` 和 `@prisma/client`

- [x] Task 2: 配置 Prisma ORM 与 MySQL 连通性 (AC: #4)
  - [x] 2.1 执行 `npx prisma init` 初始化 `prisma/` 目录
  - [x] 2.2 创建 `prisma/prisma.config.ts`（Prisma 7 必需），配置 `defineConfig()` 加载 `DATABASE_URL` 环境变量
  - [x] 2.3 编辑 `prisma/schema.prisma`：设置 generator provider 为 `prisma-client`（注意：Prisma 7 改为 `prisma-client`，不再是 `prisma-client-js`），output 指向 `../generated/prisma`
  - [x] 2.4 创建最小验证模型 `SystemStatus`：

    ```prisma
    model SystemStatus {
      id        Int      @id @default(autoincrement())
      key       String   @unique
      value     String
      updatedAt DateTime @updatedAt
      @@map("system_status")
    }
    ```

  - [x] 2.5 在 `.env` 中配置 `DATABASE_URL=mysql://root:drug_tracker_dev_2026@localhost:3306/drug_tracker`
  - [x] 2.6 启动 Docker Compose MySQL 后，执行 `npx prisma migrate dev --name init` 创建初始迁移
  - [x] 2.7 执行 `npx prisma generate` 生成客户端代码
  - [x] 2.8 创建 `src/config/database.ts`：Prisma Client 单例，使用 `@prisma/adapter-mariadb` driver adapter 初始化

- [x] Task 3: 配置 Redis 连接 (AC: #5)
  - [x] 3.1 创建 `src/config/redis.ts`：ioredis 连接实例，读取 `REDIS_HOST` 和 `REDIS_PORT` 环境变量
  - [x] 3.2 导出 `redisClient` 单例，添加连接事件监听（connect、error、close）
  - [x] 3.3 添加 `isRedisReady()` 辅助函数供健康检查使用

- [x] Task 4: 配置环境变量加载 (AC: #1)
  - [x] 4.1 创建 `src/config/env.ts`：使用 dotenv 加载根目录 `.env` 文件（路径：`../../.env`，因为 server 在 `packages/server`）
  - [x] 4.2 导出类型安全的环境变量对象，校验必需变量存在性（DB_HOST、DB_PORT、REDIS_HOST、REDIS_PORT、JWT_SECRET）
  - [x] 4.3 在 `app.ts` 入口文件最顶部首先调用环境变量加载

- [x] Task 5: 搭建 Express + Socket.io 服务入口 (AC: #1, #2, #3)
  - [x] 5.1 创建 `src/app.ts` 主入口文件（替换现有的占位 `src/index.ts`）
  - [x] 5.2 初始化 Express 应用，配置 `express.json()` 和 `cors()` 中间件
  - [x] 5.3 创建 HTTP Server（`http.createServer(app)`），Socket.io 挂载于同一 Server（`new Server(httpServer, { cors: {...} })`）
  - [x] 5.4 所有 REST 路由挂载在 `/api` 前缀下
  - [x] 5.5 监听 3000 端口（从环境变量 `PORT` 读取，默认 3000）
  - [x] 5.6 启动时验证 MySQL 和 Redis 连通性，并输出日志

- [x] Task 6: 创建 health 路由 (AC: #1, #5)
  - [x] 6.1 创建 `src/routes/health.ts`
  - [x] 6.2 `GET /api/health` 返回格式：

    ```json
    {
      "code": 200,
      "data": {
        "status": "ok",
        "mysql": "connected",
        "redis": "connected",
        "uptime": 123.45
      }
    }
    ```

  - [x] 6.3 分别检查 Prisma 和 Redis 连接状态，任一不可用时 status 改为 "degraded"

- [x] Task 7: 创建统一错误处理中间件 (AC: #7)
  - [x] 7.1 创建 `src/middleware/errorHandler.ts`
  - [x] 7.2 实现 Express 错误中间件签名 `(err, req, res, next)`
  - [x] 7.3 所有错误统一返回 `{ code: number, error: string, message: string }` 格式
  - [x] 7.4 创建 `AppError` 自定义错误类，支持 `code`、`error`、`message` 属性
  - [x] 7.5 未捕获错误默认返回 500 + `INTERNAL_ERROR`
  - [x] 7.6 在 `app.ts` 中注册为最后一个中间件

- [x] Task 8: 搭建 Socket.io 基础结构 (AC: #3)
  - [x] 8.1 创建 `src/socket/index.ts`：Socket.io 初始化与事件注册入口
  - [x] 8.2 创建 `src/socket/middleware/` 目录（为后续 socketAuth 预留）
  - [x] 8.3 创建 `src/socket/handlers/` 目录（为后续 drugHandler/roomHandler 预留）
  - [x] 8.4 注册 `connection` 事件，打印连接日志
  - [x] 8.5 注册 `disconnect` 事件，打印断开日志

- [x] Task 9: 建立完整目录结构 (AC: #6)
  - [x] 9.1 确保以下目录已创建：`src/config/`、`src/middleware/`、`src/routes/`、`src/socket/`、`src/socket/handlers/`、`src/socket/middleware/`、`src/services/`
  - [x] 9.2 在 `src/routes/` 中创建占位文件（`auth.ts`、`rooms.ts`、`version.ts`、`drugs.ts`），导出空 Router
  - [x] 9.3 在 `src/services/` 中创建占位文件（保持目录不为空）

- [x] Task 10: 配置 winston 日志 (AC: #1)
  - [x] 10.1 创建 `src/config/logger.ts`
  - [x] 10.2 配置 JSON 格式 + 控制台传输（开发环境）+ 文件传输（生产环境，logs/ 目录）
  - [x] 10.3 导出 `logger` 实例，在 app.ts 和各模块中使用

- [x] Task 11: 验证全流程 (AC: #1~#9)
  - [x] 11.1 启动 Docker Compose（`docker compose up -d`）
  - [x] 11.2 执行 `prisma migrate dev` 验证数据库迁移
  - [x] 11.3 执行 `pnpm dev` 启动服务
  - [x] 11.4 `curl http://localhost:3000/api/health` 验证返回包含 mysql 和 redis 状态
  - [x] 11.5 验证 Socket.io 连接：使用简单的 socket.io-client 脚本测试 WebSocket 握手
  - [x] 11.6 验证 `@drug-tracker/shared` import 正常
  - [x] 11.7 TypeScript 编译零错误（`pnpm build`）

## Dev Notes

### 🚨 Prisma 7 重大变更（最关键信息）

架构文档写于 2026-03-14，当时 Prisma 版本已更新至 v7.x（2025-11 发布）。Prisma 7 有以下**重大破坏性变更**，开发者**必须遵循**：

| 变更点 | Prisma 6 (旧) | Prisma 7 (新，必须使用) |
|--------|---------------|------------------------|
| **配置文件** | 仅 `schema.prisma` | 新增必需的 `prisma.config.ts`（`defineConfig()`） |
| **Generator provider** | `prisma-client-js` | `prisma-client` |
| **MySQL driver** | 内置 Rust 引擎 | 必须安装 `@prisma/adapter-mariadb`（driver adapter 模式） |
| **Client 输出位置** | `node_modules/.prisma/client` | 项目目录如 `../generated/prisma` |
| **模块系统** | CJS + ESM | **纯 ESM** |
| **已移除** | `$use()` 中间件、Metrics | 不可用 |

**prisma.config.ts 参考：**

```typescript
import path from 'node:path'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  earlyAccess: true,
  schema: path.join(__dirname, 'schema.prisma'),
})
```

**schema.prisma 参考（Prisma 7 格式）：**

```prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}
```

**Prisma Client 初始化参考（使用 driver adapter）：**

```typescript
import { PrismaClient } from '../generated/prisma'
import { PrismaMariaDb } from '@prisma/adapter-mariadb'
import mariadb from 'mariadb'

const pool = mariadb.createPool({ url: process.env.DATABASE_URL })
const adapter = new PrismaMariaDb(pool)
const prisma = new PrismaClient({ adapter })
```

**注意：`@prisma/adapter-mariadb` 兼容 MySQL 和 MariaDB**，不要被包名误导。

### 🚨 Express 版本决策

架构文档指定 "Express 4.x"，但截至 2026-03-17：
- **Express 4 已进入 EOL（End of Life）**，仅提供关键安全补丁
- **Express 5.2.1** 已稳定发布，是 npm 默认版本

**建议：仍按架构文档使用 Express 4.x**，原因：
1. 架构文档明确指定，遵循架构文档是铁律
2. Express 4→5 迁移不影响核心功能，可在后续迭代中升级
3. 如果团队决定使用 Express 5，需注意以下变更：
   - 路由语法变化：`/*` → `/*splat`
   - `req.body` 默认为 `undefined`
   - 异步错误自动转发（无需 `express-async-handler`）
   - 可使用官方 codemod：`npx @expressjs/codemod upgrade`

**如果开发者选择直接使用 Express 5**（推荐，因 4 已 EOL），安装 `express@5` 和 `@types/express@5`。

### 关键技术版本（2026-03-17 研究验证）

| 技术 | 版本 | 安装命令 | 备注 |
|------|------|----------|------|
| **Express** | 4.21.x (EOL) 或 5.2.1 | `express` / `express@4` | 默认安装 v5 |
| **Socket.io** | 4.8.3 | `socket.io` | 与架构文档一致 |
| **Prisma CLI** | 7.4.x | `prisma` | dev dependency |
| **@prisma/client** | 7.4.x | `@prisma/client` | runtime dependency |
| **@prisma/adapter-mariadb** | latest | `@prisma/adapter-mariadb` | Prisma 7 必需 |
| **ioredis** | 5.10.0 | `ioredis` | 稳定 |
| **winston** | 3.19.0 | `winston` | JSON 日志 |
| **dotenv** | 17.3.1 | `dotenv` | 环境变量 |
| **tsx** | 4.21.0 | `tsx` | dev dependency，替代 ts-node |
| **cors** | latest | `cors` | CORS 中间件 |
| **TypeScript** | 5.9.3 | `typescript` | dev dependency |

### 开发运行器选择：tsx

**使用 `tsx watch` 替代 `nodemon + ts-node`：**
- 零配置、基于 esbuild 极速启动
- 内置 watch 模式：`tsx watch src/app.ts`
- 原生支持 ESM 和 CJS
- 不做类型检查（类型检查交给 `tsc --noEmit`）

### 已存在的项目结构（Story 1-1 + 1-2 已创建）

```
drug-tracker/
├── .env.example                    # 已有（Story 1-2 更新）
├── .env                            # 已有（开发环境实际配置）
├── .gitignore                      # 已有（Story 1-1）
├── package.json                    # 已有（Story 1-1）
├── pnpm-workspace.yaml             # 已有（Story 1-1）
├── tsconfig.base.json              # 已有（Story 1-1）
├── docker-compose.yml              # 已有（Story 1-2）
├── docker-compose.dev.yml          # 已有（Story 1-2）
├── pnpm-lock.yaml                  # 已有
└── packages/
    ├── shared/                     # 已有完整骨架（Story 1-1）
    ├── server/
    │   ├── package.json            # 已有（仅 shared 依赖，需扩充）
    │   ├── tsconfig.json           # 已有（extends base，rootDir/outDir 配置好）
    │   └── src/
    │       └── index.ts            # 已有占位（需替换为 app.ts）
    ├── client/                     # 已有占位
    └── admin/                      # 已有占位
```

### 本 Story 新增的目录结构

```
packages/server/
├── package.json                    # 扩充依赖和脚本
├── tsconfig.json                   # 已有，可能需微调
├── prisma/
│   ├── prisma.config.ts            # 🆕 Prisma 7 必需
│   ├── schema.prisma               # 🆕 数据模型
│   └── migrations/                 # 🆕 自动生成
├── generated/
│   └── prisma/                     # 🆕 Prisma Client 生成输出
└── src/
    ├── app.ts                      # 🆕 主入口（替换 index.ts）
    ├── config/
    │   ├── env.ts                  # 🆕 环境变量加载
    │   ├── database.ts             # 🆕 Prisma Client 单例
    │   ├── redis.ts                # 🆕 ioredis 连接
    │   └── logger.ts               # 🆕 winston 配置
    ├── middleware/
    │   └── errorHandler.ts         # 🆕 统一错误处理
    ├── routes/
    │   ├── health.ts               # 🆕 健康检查路由
    │   ├── auth.ts                 # 🆕 占位 Router
    │   ├── rooms.ts                # 🆕 占位 Router
    │   ├── version.ts              # 🆕 占位 Router
    │   └── drugs.ts                # 🆕 占位 Router
    ├── socket/
    │   ├── index.ts                # 🆕 Socket.io 初始化
    │   ├── handlers/               # 🆕 预留目录
    │   └── middleware/             # 🆕 预留目录
    └── services/                   # 🆕 预留目录
```

### 环境变量（.env 已有内容 + 本 Story 追加）

已有变量（Story 1-2）：
- `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD`、`DB_NAME`
- `REDIS_HOST`、`REDIS_PORT`
- `JWT_SECRET`

**本 Story 需追加：**
```bash
# === Prisma ===
DATABASE_URL=mysql://root:drug_tracker_dev_2026@localhost:3306/drug_tracker

# === Server ===
PORT=3000
NODE_ENV=development
```

`DATABASE_URL` 是 Prisma 标准格式，复用已有的 DB_* 变量值。

### 架构约束（必须遵守）

1. **项目结构：** 严格按照架构文档 `src/config/`、`src/middleware/`、`src/routes/`、`src/socket/`、`src/services/` 组织
2. **API 前缀：** 所有 REST 路由挂载在 `/api` 下
3. **错误格式：** `{ code: number, error: string, message: string }`
4. **成功格式：** `{ code: 200, data: {...} }`
5. **命名规范：** TS 文件 camelCase.ts，常量 UPPER_SNAKE_CASE
6. **Socket.io 事件命名：** 客户端→服务端 `动词:名词`，服务端→客户端 `名词:动词过去式`
7. **Prisma Model：** PascalCase 单数，字段 camelCase，@@map snake_case 复数
8. **测试文件：** co-located（与源文件同目录）
9. **日志：** winston JSON 格式
10. **共享类型：** 从 `@drug-tracker/shared` import，不在 server 中重复定义

### Docker Compose 使用（Story 1-2 已就绪）

```bash
# 启动 MySQL + Redis
docker compose up -d

# 验证服务健康
docker compose ps

# 停止服务
docker compose down
```

MySQL 健康检查已配置 `start_period: 30s`，确保 `depends_on: condition: service_healthy` 可靠。

### app.ts 参考结构

```typescript
// 1. 环境变量加载（必须最先执行）
import './config/env'

// 2. 依赖导入
import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'

// 3. 配置导入
import { prisma } from './config/database'
import { redisClient } from './config/redis'
import { logger } from './config/logger'

// 4. 路由导入
import healthRouter from './routes/health'

// 5. 中间件导入
import { errorHandler } from './middleware/errorHandler'

// 6. Socket.io 初始化导入
import { initSocket } from './socket'

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, { cors: { origin: '*' } })

// 中间件
app.use(cors())
app.use(express.json())

// 路由
app.use('/api', healthRouter)

// Socket.io
initSocket(io)

// 错误处理（最后注册）
app.use(errorHandler)

// 启动
const PORT = process.env.PORT || 3000
httpServer.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`)
})
```

### Prisma 与 ESM 兼容性说明

Prisma 7 生成的 Client 是**纯 ESM**。如果 server 的 tsconfig 配置为 `"module": "ES2020"`（继承自 tsconfig.base.json），ESM import 应直接兼容。tsx 运行器原生支持 ESM，开发阶段无额外配置。

生产构建时注意 `tsc` 输出也需要是 ESM 格式，`package.json` 可能需要 `"type": "module"` 声明。

### 反模式（禁止）

- ❌ 使用 `ts-node` 或 `nodemon + ts-node`（使用 `tsx watch`）
- ❌ 在 server 中重复定义 shared 中已有的类型
- ❌ 使用 Prisma 6 的 `prisma-client-js` generator（必须用 `prisma-client`）
- ❌ 省略 `prisma.config.ts`（Prisma 7 必需）
- ❌ 省略 `@prisma/adapter-mariadb`（Prisma 7 driver adapter 必需）
- ❌ 硬编码数据库连接字符串（必须从环境变量读取）
- ❌ 在路由处理器中吞掉错误（必须走统一 errorHandler）
- ❌ 使用 `any` 类型
- ❌ 在 `src/` 根目录散放文件（必须放入对应子目录）
- ❌ Socket.io 和 Express 使用不同的 HTTP Server 实例（必须共享同一个）

### 后续 Story 对本 Story 的依赖

- **Story 1.4（Electron 客户端）：** 将使用 `socket.io-client` 连接本 Story 创建的 Socket.io 服务端
- **Story 1.5（管理后台）：** axios baseURL 指向本 Story 的 `/api` 前缀
- **Story 1.6（Shared 包常量）：** 将填充 Socket.io 事件名和错误码常量，本 Story 的 socket handlers 和 error handler 将引用
- **Story 2.1（用户注册）：** 将在本 Story 的 Prisma schema 中添加 User 模型，在 routes/auth.ts 中实现注册逻辑

### Project Structure Notes

- 本 Story 在 `packages/server` 中搭建完整的后端骨架
- `src/index.ts`（Story 1-1 创建的占位文件）将被 `src/app.ts` 替换
- Prisma schema 中只创建 `SystemStatus` 验证模型，业务模型（User、CdkCode 等）在后续 Story 中逐步添加
- 路由文件（auth.ts、rooms.ts 等）在本 Story 中只是空 Router 骨架，具体实现在后续 Epic 中填充
- Socket.io handlers 目录预留为空，具体事件处理在 Epic 3+ 中实现

### References

- [Source: architecture.md#Starter Options - 部署单元 2：后端服务]
- [Source: architecture.md#Core Architectural Decisions - Data Architecture]
- [Source: architecture.md#Core Architectural Decisions - Authentication & Security]
- [Source: architecture.md#API & Communication Patterns]
- [Source: architecture.md#Implementation Patterns - Naming Patterns]
- [Source: architecture.md#Implementation Patterns - Process Patterns - 错误处理模式]
- [Source: architecture.md#Complete Project Directory Structure - server 部分]
- [Source: architecture.md#Architectural Boundaries]
- [Source: architecture.md#Infrastructure & Deployment - Docker Compose 部署拓扑]
- [Source: epics.md#Story 1.3 - Acceptance Criteria]
- [Source: 1-1-monorepo-scaffolding-and-shared-package-init.md#Completion Notes - pnpm 10 注意事项]
- [Source: 1-2-docker-compose-dev-environment.md#后续 Story 的影响 - DATABASE_URL 和 ioredis 连接格式]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

- Prisma 7 `schema.prisma` 不再允许 `url = env("DATABASE_URL")` 字段，必须在 `prisma.config.ts` 中配置 `datasource.url`
- `PrismaMariaDb` adapter 使用 `mariadb.createPool()` 传入 pool 会导致连接超时（已知 Prisma 7 Bug: [#28612](https://github.com/prisma/prisma/issues/28612)），改用直接传入连接配置对象解决
- `mariadb` 包没有默认 ESM 导出，需用 `import * as mariadb from 'mariadb'`
- pnpm 10 需要在 `pnpm-workspace.yaml` 的 `onlyBuiltDependencies` 中添加 `prisma`、`@prisma/client`、`esbuild`
- `@types/express-serve-static-core` 需要作为显式 devDependency 安装（pnpm 严格依赖解析）

### Completion Notes List

- ✅ Task 1: 安装了所有运行时和开发依赖，添加了 npm scripts，配置了 pnpm 10 onlyBuiltDependencies
- ✅ Task 2: Prisma 7 初始化完成，schema.prisma 配置 MySQL + SystemStatus 模型，prisma.config.ts 从根 .env 加载 DATABASE_URL，迁移成功执行
- ✅ Task 3: Redis 连接模块使用 ioredis，支持 connect/error/close 事件监听和 isRedisReady() 检查
- ✅ Task 4: 环境变量加载模块，使用 dotenv 从根 .env 加载，校验必需变量，导出类型安全 env 对象
- ✅ Task 5: Express + Socket.io 服务入口，共享同一 HTTP Server，支持测试导入（不自动启动）
- ✅ Task 6: Health 路由返回 { code: 200, data: { status, mysql, redis, uptime } }，degraded 模式支持
- ✅ Task 7: AppError 自定义错误类 + errorHandler 中间件，统一 { code, error, message } 响应格式
- ✅ Task 8: Socket.io connection/disconnect 事件日志，handlers/middleware 预留目录
- ✅ Task 9: 完整目录结构，auth/rooms/version/drugs 空 Router 占位，services 预留
- ✅ Task 10: Winston 日志，开发环境控制台彩色输出，生产环境 JSON 文件传输
- ✅ Task 11: 全流程验证通过 — Docker Compose MySQL/Redis 健康、Prisma 迁移、服务启动、health endpoint、Socket.io 连接、shared 包导入、TypeScript 零错误

### Change Log

- 2026-03-17: Story 上下文创建完成，ready-for-dev
- 2026-03-17: 全部 11 个任务实施完成，8 个测试文件 16 个测试通过，状态更新为 review

## File List

### 新增文件
- `packages/server/src/app.ts` — 主入口文件（替换 index.ts）
- `packages/server/src/config/env.ts` — 环境变量加载与校验
- `packages/server/src/config/database.ts` — Prisma Client 单例（PrismaMariaDb adapter）
- `packages/server/src/config/redis.ts` — ioredis 连接单例
- `packages/server/src/config/logger.ts` — Winston 日志配置
- `packages/server/src/middleware/errorHandler.ts` — AppError 类 + 统一错误处理中间件
- `packages/server/src/routes/health.ts` — GET /api/health 路由
- `packages/server/src/routes/auth.ts` — 空 Router 占位
- `packages/server/src/routes/rooms.ts` — 空 Router 占位
- `packages/server/src/routes/version.ts` — 空 Router 占位
- `packages/server/src/routes/drugs.ts` — 空 Router 占位
- `packages/server/src/socket/index.ts` — Socket.io 初始化与事件注册
- `packages/server/src/socket/handlers/.gitkeep` — 预留目录
- `packages/server/src/socket/middleware/.gitkeep` — 预留目录
- `packages/server/src/services/.gitkeep` — 预留目录
- `packages/server/prisma/schema.prisma` — Prisma 数据模型（SystemStatus）
- `packages/server/prisma/migrations/20260317015730_init/migration.sql` — 初始迁移
- `packages/server/prisma.config.ts` — Prisma 7 配置文件
- `packages/server/vitest.config.ts` — Vitest 测试配置
- `packages/server/generated/prisma/` — Prisma Client 生成代码（gitignored）

### 测试文件
- `packages/server/src/config/env.test.ts`
- `packages/server/src/config/logger.test.ts`
- `packages/server/src/config/redis.test.ts`
- `packages/server/src/config/database.test.ts`
- `packages/server/src/config/shared.test.ts`
- `packages/server/src/middleware/errorHandler.test.ts`
- `packages/server/src/socket/index.test.ts`
- `packages/server/src/routes/integration.test.ts`

### 修改文件
- `packages/server/package.json` — 添加依赖和 scripts，添加 "type": "module"
- `packages/server/tsconfig.json` — 调整 rootDir 和 include 以包含 generated
- `pnpm-workspace.yaml` — 添加 onlyBuiltDependencies
- `.env` — 追加 DATABASE_URL、PORT、NODE_ENV
- `.gitignore` — 添加 generated/

### 删除文件
- `packages/server/src/index.ts` — 已被 app.ts 替换
- `packages/server/.env` — Prisma init 生成的本地 .env（已删除，统一用根 .env）
