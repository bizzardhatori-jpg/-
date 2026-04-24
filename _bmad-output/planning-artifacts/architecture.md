---
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
lastStep: 8
status: 'complete'
completedAt: '2026-03-14'
inputDocuments:
  - 'prd.md'
  - 'prd-validation-report.md'
workflowType: 'architecture'
project_name: '云端同步记药器'
user_name: '11134'
date: '2026-03-14'
---

# Architecture Decision Document

_This document builds collaboratively through step-by-step discovery. Sections are appended as we work through each architectural decision together._

## Project Context Analysis

### Requirements Overview

**Functional Requirements:**
30 条功能需求，划分为 7 个模块：账号鉴权（FR-100）、房间大厅（FR-200）、战斗记药面板（FR-300）、实时同步（FR-400）、赛局管理（FR-500）、版本管理（FR-600）、管理后台（FR-700）。

核心功能链路：用户登录 → 创建/加入房间 → 实时记药同步 → 赛局管理。
辅助链路：CDK 激活变现 → 管理后台运营。

**Non-Functional Requirements:**
- 性能：记药同步端到端 < 200ms（P95），500 并发房间，客户端启动 < 3 秒
- 可靠性：断线重连数据 100% 一致，Redis 持久化不受进程崩溃影响
- 安全：服务端 CDK 验证、Token 唯一性、多层限流、审计日志
- 兼容性：Windows 10+，1280×720 ~ 2560×1440

**Scale & Complexity:**

- Primary domain: Full-Stack（PC Desktop + Real-time Backend + Web Admin）
- Complexity level: Medium-High（实时同步 + 状态机管理 + 断线恢复的组合复杂度）
- Estimated architectural components: 8-10

### Technical Constraints & Dependencies

1. WebSocket 协议（PRD 强制，排除 HTTP 轮询）
2. Redis 房间状态存储（PRD 强制）
3. 药品字典动态下发（PRD 强制，禁止客户端硬编码）
4. Windows 10+ 兼容（Electron 23+ 要求，PRD NFR-04 已修正）
5. 单账号单会话（Token 唯一性约束）
6. 本地 SQLite 历史记录存储（FR-502 指定）

### Cross-Cutting Concerns Identified

1. **实时同步机制** — WebSocket 房间广播，贯穿记药、成员管理、配置同步
2. **认证与授权** — 四级权限模型（普通用户/VIP/房主/管理员），每个 API 和操作都需权限校验
3. **连接生命周期** — WebSocket 连接建立/心跳/断线/重连/强制下线，系统可靠性基石
4. **限流与反滥用** — 注册 IP 限流、CDK 激活锁定、异常登录检测
5. **审计与日志** — 管理后台敏感操作审计 + 客户端本地操作日志
6. **配置动态化** — 药品字典、版本号等运行时配置的下发与缓存策略
7. **并发模型与一致性要求** — 记药 +1/-1 的并发处理模型（服务端权威 vs 乐观更新），操作日志的全局顺序一致性决策
8. **部署拓扑决策** — WebSocket 长连接服务与 HTTP REST API 是否同进程部署，管理后台 API 是否复用主服务
9. **房间生命周期状态机** — 创建/活跃/空闲/销毁多路径（房主解散、TTL过期、互踢连带、管理员强制），与断线重连的交叉场景处理

## Starter Template Evaluation

### Technical Preferences（已确认）

- **语言：** TypeScript 全栈
- **前端框架：** Vue 3
- **后端框架：** Express + Socket.io
- **桌面框架：** Electron（最新版）
- **UI 库：** Element Plus（管理后台）
- **数据库：** MySQL 8.0 + Redis
- **部署：** 云服务器 + Docker

### PRD 修正记录

- NFR-04 兼容性：Windows 7+ → **Windows 10+**
- 修正原因：Electron 23+ 已放弃 Windows 7/8/8.1 支持（跟随 Chromium 110 策略），最后支持 Win7 的 Electron 22 已于 2023-10-10 停止维护，存在超过 2 年的未修复安全漏洞。2026 年国内网吧/电竞酒店已全面迁移至 Windows 10/11，Win7 用户群可忽略不计。

### Primary Technology Domain

三端全栈应用（PC Desktop + Real-time Backend + Web Admin），统一 TypeScript 技术栈。

### Starter Options Evaluated

#### 部署单元 1：PC 客户端（Electron + Vue 3）

| 方案 | 技术栈 | 优势 | 劣势 |
|------|--------|------|------|
| **electron-vite（官方 create-electron）** | Electron 41 + Vite + Vue 3 + TS | 官方维护、v5.0 刚发布、HMR/主进程热重载、开箱即用 | 需手动集成 SQLite/日志模块 |
| electron-vite-vue（社区 boilerplate） | Electron + Vite + Vue 3 | 极简、社区活跃 | 功能不如官方 create-electron 丰富 |
| Vutron | Electron + Vite + Vue 3 + Vuetify | 预集成 Vuetify UI 库 | UI 库与项目需求不匹配（需自定义网格） |

**✅ 推荐：electron-vite 官方脚手架（create-electron v5.0）**

**初始化命令：**

```bash
npm create @quick-start/electron@latest drug-tracker-client -- --template vue-ts
```

**已包含的架构决策：**

- Language & Runtime: TypeScript + Node.js（Electron 主进程）
- Build Tooling: Vite（renderer）+ electron-vite v5.0（main/preload）
- HMR: Renderer 热更新 + Main 进程热重载
- Project Structure: main / preload / renderer 三层隔离

**需额外集成：**

- Socket.io-client（WebSocket 通信）
- better-sqlite3（本地历史记录 FR-502）
- electron-log（本地日志 FR-309）
- electron-updater（版本更新 FR-601）

#### 部署单元 2：后端服务（Node.js + Socket.io）

| 方案 | 技术栈 | 优势 | 劣势 |
|------|--------|------|------|
| **Express + Socket.io 手动搭建** | Express 4.x + Socket.io 4.8.3 + TS | 极简可控、Socket.io 原生 Room 机制、无框架约束 | 需手动组织项目结构 |
| NestJS + @nestjs/websockets | NestJS + Socket.io adapter | 企业级架构、装饰器模式 | 过重、学习曲线高、对本项目过度设计 |
| Fastify + fastify-socket.io | Fastify + Socket.io | 比 Express 性能更好 | 生态不如 Express 成熟 |

**✅ 推荐：Express + Socket.io 手动搭建（极简方案）**

本项目 HTTP API 极轻量（登录/注册/CDK 等），核心压力在 WebSocket。不需要 NestJS 的重型依赖注入体系，保持代码直白可控。

**核心技术版本：**

- Express 4.x / Socket.io 4.8.3 / TypeScript 5.x
- ioredis（Redis 客户端）
- mysql2（MySQL 驱动，支持 Promise）
- jsonwebtoken（Token 签发/验证）

**项目结构建议：**

```
server/
├── src/
│   ├── config/          # 环境变量、数据库连接
│   ├── middleware/       # 认证、限流中间件
│   ├── routes/          # REST API 路由
│   ├── socket/          # Socket.io 事件处理
│   │   ├── handlers/    # 记药、房间管理事件
│   │   └── middleware/  # Socket 认证中间件
│   ├── services/        # 业务逻辑层
│   ├── models/          # 数据模型/DAO
│   └── app.ts           # 入口
├── tsconfig.json
└── package.json
```

#### 部署单元 3：Web 管理后台（Vue 3 + Element Plus）

| 方案 | 技术栈 | 优势 | 劣势 |
|------|--------|------|------|
| **vue-element-plus-admin（mini 分支）** | Vue 3 + Element Plus + Vite + TS | 功能齐全（权限/表格/表单）、国内社区活跃 | 全量版过重 |
| vue3-admin-starter | Vue 3 + Element Plus + Vite + TS | 极简干净 | 需自建权限/布局组件 |
| 纯 Vite + Vue 3 手动搭建 | create-vue | 最大自由度 | 重复造轮子 |

**✅ 推荐：vue-element-plus-admin（mini 分支）**

管理后台需要标准的左侧菜单 + 数据表格 + 筛选过滤布局，mini 分支提供了精简的基础框架（路由/权限/布局），避免全量版的功能膨胀。

**初始化命令：**

```bash
git clone -b mini https://github.com/kailong321200875/vue-element-plus-admin.git drug-tracker-admin
cd drug-tracker-admin && npm install
```

**已包含的架构决策：**

- UI Framework: Element Plus 2.13.5
- Build Tooling: Vite
- 路由与权限: 内置角色路由守卫
- 布局: 标准 SaaS 中后台布局（左侧导航 + 顶部栏 + 内容区）

### Technology Version Matrix（已验证）

| 技术 | 版本 | 验证日期 | 状态 |
|------|------|----------|------|
| Electron | v41.0.2 | 2026-03-14 | ✅ Latest stable |
| electron-vite | v5.0 | 2026-03-14 | ✅ Latest stable |
| Vue 3 | 3.x | 2026-03-14 | ✅ Active |
| Socket.io | v4.8.3 | 2026-03-14 | ✅ Latest stable |
| Element Plus | v2.13.5 | 2026-03-14 | ✅ Latest stable |
| TypeScript | 5.x | 2026-03-14 | ✅ Active |
| Express | 4.x | 2026-03-14 | ✅ Active |
| MySQL | 8.0 | 2026-03-14 | ✅ Active LTS |

**Note:** 项目初始化（三个部署单元的脚手架搭建）应作为第一个实施 Story。

## Core Architectural Decisions

### Decision Priority Analysis

**Critical Decisions (Block Implementation):**
1. ORM/数据访问层：Prisma
2. Redis 数据结构：Hash per Room（grid + meta 双 Key）
3. 通信职责边界：REST 验证 → Socket.io 实时广播
4. Monorepo 代码组织：pnpm workspace + shared 共享包

**Important Decisions (Shape Architecture):**
5. JWT 单 Token 互踢策略
6. Socket.io 事件命名规范
7. REST 错误响应格式
8. Pinia Store 隔离策略
9. Docker Compose 合并部署拓扑

**Deferred Decisions (Post-MVP):**
- APM 监控接入（初期 winston 日志 + 手动监控）
- WebSocket 水平扩展（@socket.io/redis-adapter，待用户量突破单进程瓶颈时）
- CDN 静态资源加速

### Data Architecture

**ORM：Prisma**
- 版本：Latest stable
- 理由：自动生成 TS 类型定义，前后端复用数据模型；内置 migrate 工具零成本管理 DDL；schema 文件可读性强，非技术人员可理解数据关系
- 工程细节：使用 Prisma Client 生成的类型导出至 shared 包，三端共享
- 影响：server、shared

**Redis 数据结构：Hash per Room**
- `room:{id}:grid` — 纯网格计数数据
  - 字段格式：`target{index}:{drugKey}`，值：整数计数
  - 操作：`HINCRBY`（原子递增，天然解决并发冲突）
  - 快照：`HGETALL`（断线重连一次性拉取）
- `room:{id}:meta` — 房间元数据
  - 字段：hostId、password、status、config_rows、config_cols、成员列表
- TTL 联动保活：每次操作后执行 `EXPIRE room:{id}:grid 7200` + `EXPIRE room:{id}:meta 7200`
- 满足 PRD FR-403：房间距最后一次操作超过 2 小时自动销毁
- 零外部模块依赖，标准 Redis 实例即可运行
- 影响：server

**持久化数据库：MySQL 8.0**
- 职责：账号、卡密、审计日志等需要强事务保障的数据
- 通过 Prisma ORM 访问
- 影响：server

### Authentication & Security

**密码哈希：bcryptjs**
- 纯 JavaScript 实现，跨平台零编译依赖
- cost factor = 10
- 理由：避免 node-gyp 编译问题，Docker 部署一次点亮
- 影响：server

**JWT Token 策略：单 Access Token + Redis 会话**
- 无 Refresh Token，简化前端状态管理
- 有效期：24 小时
- 客户端存储：Electron 内存 + 本地持久化（关闭重开免登录）
- Redis 会话结构：`SET user:{id}:session '{"token":"xxx","socketId":"abc123Z"}'`
- 互踢流程：新设备登录 → 签发新 Token → Redis 覆写 → 读取旧 socketId → `io.to(oldSocketId).emit('FORCE_LOGOUT')` → 断开旧连接
- 满足 PRD FR-104：同一账号同一时刻仅一个有效会话
- 影响：server、client、shared

**图形验证码：svg-captcha**
- 服务端生成 SVG 字符串 + 文本答案
- 答案存 Redis，TTL 60 秒
- 零外网依赖、零费用
- 配合 FR-102 单 IP 每日 10 次限流，防线充足
- 影响：server、client

### API & Communication Patterns

**通信职责边界：**
- HTTP REST：注册、登录、CDK 激活、版本检查、药品字典拉取、管理后台全部 API
- Socket.io：记药 +1/-1、房间加入/退出、敌方称呼修改、踢人、开启新局、强制下线通知、房间解散通知
- 边界原则：结果需房间内他人立即看到 → Socket.io；仅影响操作者 → REST
- 创建/加入房间：REST 验证先行 → Socket.io 随后加入 Room（隔离恶意连接）

**Socket.io 事件命名规范：**
- 客户端 → 服务端（命令）：`动词:名词`（drug:increment, room:join）
- 服务端 → 客户端（事件）：`名词:动词过去式`（drug:updated, room:dissolved）
- 服务端 → 客户端（错误）：`error:名词`（error:room, error:auth）

**REST API 错误响应格式：**

```json
{
  "code": 400,
  "error": "CDK_INVALID",
  "message": "该卡密不存在或已作废，请核对"
}
```

- code：HTTP 状态码
- error：机器可读错误标识（大写下划线）
- message：中文用户提示（前端直接 Toast 展示，服务端一处维护）

### Frontend Architecture

**状态管理：Pinia**
- Store 拆分策略（性能隔离）：
  - `auth.ts` — 用户登录态、VIP 状态、Token
  - `room.ts` — 房间元数据、成员列表、连接状态
  - `drugGrid.ts` — 核心记药网格数据（高频热数据，独立隔离避免连带重渲染）
  - `config.ts` — 药品字典、本地模板配置
- drugGrid 独立隔离理由：网格是全系统更新频率最高的数据域，隔离后仅网格组件订阅，实现局部精准渲染

**代码组织：pnpm Monorepo**

```
drug-tracker/
├── packages/
│   ├── client/       # Electron + Vue 3 客户端
│   ├── server/       # Express + Socket.io 后端
│   ├── admin/        # Vue 3 + Element Plus 管理后台
│   └── shared/       # 共享类型定义、常量、工具函数
├── pnpm-workspace.yaml
├── package.json
└── tsconfig.base.json
```

- shared 包内容：Prisma 生成类型、Socket.io 事件名常量、错误码枚举、药品字典 Interface、API 请求/响应类型
- 价值：一处定义三端引用，tsc 编译期强制对齐

### Infrastructure & Deployment

**Docker Compose 部署拓扑：**

| 服务 | 镜像 | 端口 | 职责 |
|------|------|------|------|
| server | Node.js 20 LTS | 3000 | Express + Socket.io 合并进程 |
| mysql | MySQL 8.0 | 3306 | 持久化存储 |
| redis | Redis 7.x | 6379 | 房间状态 + 会话 + 限流计数器 |
| admin | Nginx | 80 | 管理后台 SPA 静态托管 |

- WebSocket 与 HTTP API 合并单进程：500 并发房间纯 I/O 操作，单 Node.js 进程绑定 Socket.io 绰绰有余
- 未来扩展路径：用户量突破瓶颈时引入 @socket.io/redis-adapter 水平扩展

**日志策略：**
- 服务端：winston（JSON 格式、文件 + 控制台双传输）
- 日志存储：Docker volume → 宿主机 /var/log/drug-tracker/
- 客户端：electron-log（本地 .log 文件静默写入，FR-309）
- 进程管理：Docker restart policy（always）

### Decision Impact Analysis

**Implementation Sequence:**
1. Monorepo 脚手架初始化（pnpm workspace + shared 包）
2. Prisma schema 设计 + MySQL 初始化
3. 后端 Express + Socket.io 基础框架 + JWT 认证
4. Redis 房间数据结构实现
5. 客户端 Electron 基础框架 + Socket.io 连接
6. 管理后台基础框架 + API 对接

**Cross-Component Dependencies:**
- shared 包是所有组件的基础依赖（必须先建立）
- Prisma 类型生成影响 server 和 shared
- Socket.io 事件命名常量定义在 shared，client 和 server 共同引用
- JWT 验证逻辑在 server 中实现，Token 结构定义在 shared

## Implementation Patterns & Consistency Rules

### Naming Patterns

**Database Naming（Prisma Schema）：**

| 维度 | 规范 | 示例 |
|------|------|------|
| Model 名 | PascalCase 单数 | `User`、`CdkCode`、`AuditLog` |
| 字段名 | camelCase | `userId`、`createdAt`、`vipExpireAt` |
| 表名映射 | Prisma `@@map` → snake_case 复数 | `@@map("users")`、`@@map("cdk_codes")` |
| 关系字段 | camelCase + 语义 | `createdBy`、`activatedByUser` |

**API Naming：**

| 维度 | 规范 | 示例 |
|------|------|------|
| 路径 | 小写复数名词，kebab-case | `/api/users`、`/api/cdk-codes` |
| 动作 | HTTP 动词表达 | `POST /api/auth/login`、`POST /api/rooms` |
| 路由参数 | camelCase | `/api/rooms/:roomId` |
| 查询参数 | camelCase | `?pageSize=20&sortBy=createdAt` |
| API 前缀 | 统一 `/api` | REST 路由全部挂载在 `/api` 下 |

**Code Naming：**

| 维度 | 规范 | 示例 |
|------|------|------|
| Vue 组件文件 | PascalCase.vue | `DrugGrid.vue`、`RoomLobby.vue` |
| TS 工具文件 | camelCase.ts | `authService.ts`、`rateLimiter.ts` |
| 常量 | UPPER_SNAKE_CASE | `MAX_ROOM_MEMBERS = 8` |
| 类型/接口 | PascalCase + 语义后缀 | `RoomMeta`、`DrugIncrementPayload` |
| 事件处理函数 | handle + 动词 | `handleDrugIncrement`、`handleRoomJoin` |
| 布尔变量 | is/has/can 前缀 | `isVip`、`hasPassword`、`canCreateRoom` |

### Structure Patterns

**测试文件：co-located（同目录就近放置）**
- `authService.ts` 旁边放 `authService.test.ts`
- 改代码时顺手改测试，不用在目录间跳转

**Vue 组件组织：按功能模块（Feature-based）**

```
renderer/src/
├── features/
│   ├── auth/
│   │   ├── LoginForm.vue
│   │   ├── CdkActivation.vue
│   │   └── useAuth.ts
│   ├── drug-grid/
│   │   ├── DrugGrid.vue
│   │   ├── DrugCell.vue
│   │   ├── GridSummary.vue
│   │   └── useDrugGrid.ts
│   ├── room/
│   │   ├── RoomLobby.vue
│   │   ├── MemberSidebar.vue
│   │   └── useRoom.ts
│   └── history/
│       ├── HistoryList.vue
│       └── useHistory.ts
├── shared/
│   ├── components/             # 通用 UI 组件（Toast、Modal）
│   └── composables/            # 通用 hooks（useWebSocket）
├── stores/                     # Pinia stores
├── router/
└── App.vue
```

### Format Patterns

**API 响应格式：**

| 维度 | 规范 | 理由 |
|------|------|------|
| JSON 字段 | camelCase | 与 TS/JS 原生习惯一致，Prisma 默认输出 |
| 日期格式 | ISO 8601 字符串 `2026-03-14T06:41:01.055Z` | 前端 `new Date()` 可直接解析 |
| 成功响应 | `{ code: 200, data: {...} }` | 统一包装，前端拦截器统一处理 |
| 错误响应 | `{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }` | 决策 8 已锁定 |
| 空值 | `null`（不省略字段） | 前端可做 `if (field === null)` 判断 |

### Process Patterns

**错误处理模式：**

```
服务端：
  Controller/Route → try/catch → 统一 errorHandler 中间件 → JSON 错误响应
  Socket handler → try/catch → socket.emit('error:xxx', { message })

客户端：
  API 调用 → axios 拦截器统一捕获 → 非 200 自动 Toast(res.message)
  Socket 事件 → 监听 error:* → Toast 提示
  网络断开 → 覆盖遮罩层 → 禁止操作 → 重连后自动恢复
```

**Loading 状态规范：**

| 维度 | 规范 |
|------|------|
| 命名 | `isLoading` + 语义（`isLoggingIn`、`isJoiningRoom`） |
| 粒度 | 按操作独立（不共用全局 loading） |
| UI 表现 | 按钮操作 → 按钮自身 loading 态；页面级 → 骨架屏或 spinner |
| WebSocket 断开 | 半透明遮罩层覆盖面板，禁止 +1/-1 操作 |

### Enforcement Guidelines

**All AI Agents MUST：**

1. 所有命名严格遵循上述规范表，不得自行发明命名风格
2. 新增文件必须放入对应的 feature 目录，禁止在根目录散落文件
3. 所有跨端共享的类型定义必须放在 `packages/shared/`，禁止在 client 或 server 中重复定义
4. 错误处理必须走统一的 errorHandler / axios 拦截器链路，禁止单独 try/catch 后吞掉错误
5. Socket.io 事件名必须遵循 `动词:名词` / `名词:动词过去式` 规范，事件名常量定义在 shared

**Anti-Patterns（禁止）：**

- ❌ 数据库字段使用 snake_case 直接暴露给前端（应通过 Prisma camelCase 映射）
- ❌ 在组件内直接调用 axios/fetch（应通过 service 层封装）
- ❌ Socket.io 事件名使用中文或拼音
- ❌ 在 client 或 admin 中手动定义 API 响应类型（应从 shared 导入）
- ❌ 使用 `any` 类型（确需时用 `unknown` + 类型守卫）

## Project Structure & Boundaries

### Complete Project Directory Structure

```
drug-tracker/
├── .gitignore
├── .env.example                    # 环境变量模板
├── package.json                    # Monorepo 根配置
├── pnpm-workspace.yaml             # pnpm workspace 定义
├── tsconfig.base.json              # 基础 TS 配置（三端继承）
├── docker-compose.yml              # 本地开发 + 生产部署
├── docker-compose.dev.yml          # 开发环境覆盖配置
│
├── packages/
│   ├── shared/                     # ═══ 共享类型与常量 ═══
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts            # 统一导出
│   │       ├── types/
│   │       │   ├── user.ts         # User、VipStatus 等类型
│   │       │   ├── room.ts         # RoomMeta、RoomMember 等
│   │       │   ├── drug.ts         # DrugConfig、DrugIncrementPayload 等
│   │       │   ├── cdk.ts          # CdkCode、CdkBatch 等
│   │       │   └── api.ts          # ApiResponse、ApiError 通用响应
│   │       ├── constants/
│   │       │   ├── socketEvents.ts # Socket.io 事件名常量
│   │       │   ├── errorCodes.ts   # REST 错误码枚举
│   │       │   └── limits.ts       # MAX_ROOM_MEMBERS、TTL 等业务常量
│   │       └── utils/
│   │           └── validators.ts   # 前后端共用的校验函数
│   │
│   ├── server/                     # ═══ 后端服务 ═══
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── Dockerfile
│   │   ├── .env.example
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # 数据模型定义
│   │   │   ├── migrations/         # Prisma 迁移文件
│   │   │   └── seed.ts             # 初始数据填充（管理员账号、默认药品字典）
│   │   └── src/
│   │       ├── app.ts              # Express + Socket.io 入口
│   │       ├── config/
│   │       │   ├── env.ts          # 环境变量加载与校验
│   │       │   ├── database.ts     # Prisma Client 单例
│   │       │   └── redis.ts        # ioredis 连接配置
│   │       ├── middleware/
│   │       │   ├── authMiddleware.ts      # JWT 验证（REST）
│   │       │   ├── rateLimiter.ts         # IP 限流（注册/CDK）
│   │       │   ├── errorHandler.ts        # 统一错误处理
│   │       │   └── versionCheck.ts        # 客户端版本校验
│   │       ├── routes/
│   │       │   ├── auth.ts         # POST /api/auth/register, /login, /activate-cdk
│   │       │   ├── rooms.ts        # POST /api/rooms, POST /api/rooms/join
│   │       │   ├── version.ts      # GET /api/version
│   │       │   ├── drugs.ts        # GET /api/drugs/dictionary
│   │       │   └── admin/
│   │       │       ├── cdkCodes.ts     # 卡密生成/查询/作废
│   │       │       ├── users.ts        # 用户管理/封停
│   │       │       ├── rooms.ts        # 房间强制解散
│   │       │       ├── dashboard.ts    # 运营看板数据
│   │       │       └── auditLogs.ts    # 审计日志查询
│   │       ├── socket/
│   │       │   ├── index.ts        # Socket.io 初始化与中间件注册
│   │       │   ├── middleware/
│   │       │   │   └── socketAuth.ts   # Socket 连接 JWT 验证
│   │       │   └── handlers/
│   │       │       ├── drugHandler.ts  # drug:increment → drug:updated
│   │       │       ├── roomHandler.ts  # room:join, member:kicked, room:dissolved
│   │       │       └── roundHandler.ts # round:reset → drug:cleared
│   │       └── services/
│   │           ├── authService.ts      # 注册/登录/Token/互踢逻辑
│   │           ├── roomService.ts      # 房间创建/加入/销毁/Redis操作
│   │           ├── drugService.ts      # HINCRBY/HGETALL/快照恢复
│   │           ├── cdkService.ts       # 卡密生成/验证/激活
│   │           ├── captchaService.ts   # svg-captcha 生成与校验
│   │           └── adminService.ts     # 管理后台业务逻辑
│   │
│   ├── client/                     # ═══ Electron PC 客户端 ═══
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── electron.vite.config.ts
│   │   ├── electron-builder.yml    # 打包配置
│   │   ├── src/
│   │   │   ├── main/               # Electron 主进程
│   │   │   │   ├── index.ts        # 主进程入口
│   │   │   │   ├── database.ts     # better-sqlite3 本地历史
│   │   │   │   └── logger.ts       # electron-log 日志配置
│   │   │   ├── preload/            # 预加载脚本
│   │   │   │   └── index.ts        # contextBridge API 暴露
│   │   │   └── renderer/           # Vue 3 渲染进程
│   │   │       ├── index.html
│   │   │       ├── main.ts         # Vue 入口
│   │   │       ├── App.vue
│   │   │       ├── router/
│   │   │       │   └── index.ts
│   │   │       ├── stores/
│   │   │       │   ├── auth.ts
│   │   │       │   ├── room.ts
│   │   │       │   ├── drugGrid.ts
│   │   │       │   └── config.ts
│   │   │       ├── features/
│   │   │       │   ├── auth/
│   │   │       │   │   ├── LoginForm.vue
│   │   │       │   │   ├── RegisterForm.vue
│   │   │       │   │   ├── CdkActivation.vue
│   │   │       │   │   └── useAuth.ts
│   │   │       │   ├── room/
│   │   │       │   │   ├── RoomLobby.vue
│   │   │       │   │   ├── CreateRoom.vue
│   │   │       │   │   ├── JoinRoom.vue
│   │   │       │   │   ├── MemberSidebar.vue
│   │   │       │   │   └── useRoom.ts
│   │   │       │   ├── drug-grid/
│   │   │       │   │   ├── DrugGrid.vue
│   │   │       │   │   ├── DrugCell.vue
│   │   │       │   │   ├── TargetHeader.vue
│   │   │       │   │   ├── GridSummary.vue
│   │   │       │   │   ├── OperationLog.vue
│   │   │       │   │   └── useDrugGrid.ts
│   │   │       │   ├── history/
│   │   │       │   │   ├── HistoryList.vue
│   │   │       │   │   └── useHistory.ts
│   │   │       │   └── settings/
│   │   │       │       ├── DrugTemplateEditor.vue
│   │   │       │       └── useTemplate.ts
│   │   │       ├── shared/
│   │   │       │   ├── components/
│   │   │       │   │   ├── AppToast.vue
│   │   │       │   │   ├── ConfirmDialog.vue
│   │   │       │   │   ├── NetworkIndicator.vue
│   │   │       │   │   └── VipBanner.vue
│   │   │       │   ├── composables/
│   │   │       │   │   ├── useWebSocket.ts
│   │   │       │   │   └── useApi.ts
│   │   │       │   └── styles/
│   │   │       │       └── global.css
│   │   │       └── assets/
│   │   └── resources/              # 应用图标等静态资源
│   │
│   └── admin/                      # ═══ Web 管理后台 ═══
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── Dockerfile              # Nginx 静态托管
│       ├── nginx.conf
│       └── src/
│           ├── main.ts
│           ├── App.vue
│           ├── router/
│           │   └── index.ts
│           ├── views/
│           │   ├── dashboard/
│           │   │   └── DashboardView.vue    # 运营看板
│           │   ├── cdk/
│           │   │   ├── CdkListView.vue      # 卡密查询
│           │   │   └── CdkGenerateView.vue  # 批量生成
│           │   ├── users/
│           │   │   └── UserListView.vue     # 用户管理/封停
│           │   ├── rooms/
│           │   │   └── RoomListView.vue     # 在线房间/强制解散
│           │   ├── drugs/
│           │   │   └── DrugDictView.vue     # 药品字典维护
│           │   └── audit/
│           │       └── AuditLogView.vue     # 审计日志
│           ├── api/
│           │   └── index.ts        # axios 实例 + 拦截器
│           ├── composables/
│           └── styles/
```

### Architectural Boundaries

**API Boundaries（REST 边界）：**

```
公开 API（客户端调用）：
  /api/auth/*           ← 无需 Token
  /api/version          ← 无需 Token
  /api/rooms/*          ← 需 Token
  /api/drugs/dictionary ← 需 Token

管理 API（后台调用）：
  /api/admin/*          ← 需 Admin Token（独立的管理员认证）
```

**Socket.io Boundaries：**

```
连接层：Socket 连接时 JWT 验证（socketAuth 中间件）
房间层：所有操作基于 Socket.io Room 隔离广播
事件流：Client emit → Server handler → Redis 操作 → Server broadcast
```

**Data Boundaries：**

```
MySQL（Prisma）：持久化数据
  └─ 用户账号、卡密记录、审计日志、药品字典配置

Redis：临时 + 高频数据
  └─ room:{id}:grid（记药网格）
  └─ room:{id}:meta（房间元数据）
  └─ user:{id}:session（Token + socketId）
  └─ captcha:{sessionId}（验证码答案，TTL 60s）
  └─ ratelimit:register:{ip}（注册限流计数）
  └─ ratelimit:cdk:{userId}（CDK 激活限流计数）

SQLite（客户端本地）：
  └─ 历史对局数据（FR-502）

本地文件（客户端）：
  └─ 操作日志 .log 文件（FR-309）
```

### Requirements to Structure Mapping

| FR 模块 | Server 路径 | Client 路径 | Admin 路径 | Shared 类型 |
|---------|------------|-------------|-----------|-------------|
| FR-100 鉴权 | `routes/auth.ts` + `services/authService.ts` | `features/auth/` | — | `types/user.ts` |
| FR-200 房间 | `routes/rooms.ts` + `socket/handlers/roomHandler.ts` + `services/roomService.ts` | `features/room/` | `views/rooms/` | `types/room.ts` |
| FR-300 记药 | `socket/handlers/drugHandler.ts` + `services/drugService.ts` | `features/drug-grid/` | — | `types/drug.ts` |
| FR-400 同步 | `socket/` 基础设施层 | `shared/composables/useWebSocket.ts` | — | `constants/socketEvents.ts` |
| FR-500 赛局 | `socket/handlers/roundHandler.ts` | `features/drug-grid/` + `main/database.ts` | — | — |
| FR-600 版本 | `routes/version.ts` | `main/index.ts`（启动检查） | — | — |
| FR-700 后台 | `routes/admin/*` + `services/adminService.ts` | — | `views/*` | `types/cdk.ts` |

### Data Flow

```
[PC 客户端]                    [云服务器]                    [Web 管理后台]
     │                              │                              │
     ├── REST ──────────────── Express Routes ──────────────── REST ─┤
     │   (登录/注册/CDK/版本)       │   (管理 API)                  │
     │                         Prisma ORM                          │
     │                              │                              │
     │                          MySQL 8.0                          │
     │                              │                              │
     ├── Socket.io ──────── Socket Handlers                        │
     │   (记药/房间/踢人)          │                               │
     │                          ioredis                            │
     │                              │                              │
     │                          Redis 7.x                          │
     │                              │                              │
     ├── SQLite (本地) ──────── 历史记录                            │
     └── .log (本地) ────────── 操作日志                            │
```

## Architecture Validation Results

### Coherence Validation ✅

**Decision Compatibility:** PASS — 全部技术选型在 JS/TS 生态内，无版本冲突、无模式矛盾。
**Pattern Consistency:** PASS — 命名规范、错误处理链路、事件命名规范在 REST 和 Socket.io 两条通道间完全一致。
**Structure Alignment:** PASS — 项目目录结构完整支撑所有架构决策，shared 包桥接三端类型系统。

### Requirements Coverage Validation ✅

**Functional Requirements:** 30/30 全覆盖
**Non-Functional Requirements:** 5/5 全覆盖
**Cross-Cutting Concerns:** 9/9 全覆盖

### Gap Analysis Results

**补充决策 1：测试框架**
- 单元测试 + 组件测试：Vitest（与 Vite 构建工具链天然集成）
- 测试文件位置：co-located（同目录就近）
- 影响：server、client、admin

**补充决策 2：VIP 云端模板同步端点**
- 新增 REST 端点：`GET /api/users/drug-template`（拉取）+ `PUT /api/users/drug-template`（保存）
- 归入 `server/src/routes/` 新建 `users.ts`
- 仅 VIP 用户可访问（authMiddleware + VIP 校验）
- 影响：server（routes/users.ts）、client（useTemplate.ts）、shared（types/drug.ts 新增 DrugTemplate 类型）

**延后项：**
- CI/CD 流水线定义（Post-MVP）
- E2E 测试框架选型（Post-MVP）
- 性能监控/APM 接入（Post-MVP）

### Architecture Completeness Checklist

**✅ Requirements Analysis**
- [x] 项目上下文深度分析
- [x] 规模与复杂度评估（Medium-High）
- [x] 6 项技术约束识别
- [x] 9 项跨模块关注点映射

**✅ Architectural Decisions**
- [x] 20 项核心决策全部文档化（含版本验证）
- [x] 技术栈完整指定（三端 + 数据层 + 基础设施）
- [x] 集成模式定义（REST/Socket.io 边界、Redis 数据结构）
- [x] 性能考量已嵌入（HINCRBY 原子操作、Store 隔离、合并进程）

**✅ Implementation Patterns**
- [x] 命名规范覆盖数据库/API/代码三层
- [x] 项目结构规范（Feature-based、co-located tests）
- [x] 通信模式规范（事件命名、错误格式）
- [x] 流程模式规范（错误处理链路、Loading 状态）
- [x] 5 条强制铁律 + 5 条反模式禁令

**✅ Project Structure**
- [x] 完整目录树（4 个包、所有文件定位）
- [x] 架构边界定义（API/Socket/Data 三层）
- [x] FR → 目录映射表（7 个模块全覆盖）
- [x] 数据流图

### Architecture Readiness Assessment

**Overall Status:** ✅ READY FOR IMPLEMENTATION

**Confidence Level:** HIGH

**Key Strengths:**
1. TypeScript 全栈 + shared 包实现编译期类型安全，消灭前后端字段对齐问题
2. Redis Hash per Room + HINCRBY 从数据结构层面根治并发冲突
3. Socket.io 原生 Room 机制与业务房间模型完美对齐
4. pnpm Monorepo 一处定义三端引用，强制契约对齐
5. 20 项决策 + 8 项模式规范 + 完整目录树，AI Agent 实现零歧义

**Areas for Future Enhancement:**
- CI/CD 自动化流水线
- WebSocket 水平扩展（@socket.io/redis-adapter）
- 性能监控（APM）与告警
- E2E 自动化测试

### Implementation Handoff

**AI Agent Guidelines：**
- 严格遵循本文档所有架构决策，不得自行替换技术选型
- 所有共享类型必须定义在 packages/shared/，禁止跨端重复定义
- 遵循命名规范表和反模式禁令
- 遇到本文档未覆盖的决策点，应暂停并请求人工确认

**First Implementation Priority：**
1. pnpm Monorepo 脚手架初始化 + shared 包搭建
2. `npm create @quick-start/electron@latest` 初始化客户端
3. `git clone -b mini vue-element-plus-admin` 初始化管理后台
4. Express + Socket.io + Prisma 后端基础框架
5. Prisma schema 设计 + `prisma migrate dev` 建表
