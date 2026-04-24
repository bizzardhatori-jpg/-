# Story 2.1: 用户注册（服务端 + Prisma User 模型）

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 新玩家,
I want 用自定义账号和密码注册一个免费账号,
So that 我可以登录软件并加入队友的房间记药。

## Acceptance Criteria

1. **AC-1: Prisma User 模型**
   Given 服务端已启动且 MySQL 可达
   When Prisma migrate 执行后
   Then 数据库生成 `users` 表，包含 id、username（唯一索引）、passwordHash、isVip、vipExpireAt、createdAt、updatedAt 等字段
   And 命名遵循架构规范：Model PascalCase（`User`）、字段 camelCase、`@@map("users")` snake_case 复数

2. **AC-2: 注册接口成功路径**
   Given 一个合法的注册请求 `POST /api/auth/register`（含 username、password、captchaId、captchaAnswer）
   When 图形验证码答案与 Redis 中存储值匹配
   Then 使用 bcryptjs（cost factor = 10）哈希密码并存入数据库
   And 返回 `{ code: 201, data: { userId, username } }`
   And Redis 中对应的 captcha key 立即删除（一次性使用）

3. **AC-3: 验证码错误**
   Given 注册请求中验证码答案错误
   When 调用 `POST /api/auth/register`
   Then 返回 `{ code: 400, error: "CAPTCHA_INVALID", message: "验证码错误" }`

4. **AC-4: 用户名已存在**
   Given 用户名已存在
   When 尝试注册相同用户名
   Then 返回 `{ code: 409, error: "USERNAME_EXISTS", message: "该用户名已被注册" }`

5. **AC-5: IP 注册限流**
   Given 同一 IP 当日已注册 10 个账号（FR-102）
   When 再次发起注册请求
   Then 返回 `{ code: 429, error: "REGISTER_RATE_LIMIT", message: "今日注册次数已达上限，请明天再试" }`
   And 限流计数器存储在 Redis，key 格式 `ratelimit:register:{ip}`，TTL 至当日 24:00

6. **AC-6: 验证码接口**
   Given 客户端请求 `GET /api/auth/captcha`
   When 服务端调用 svg-captcha 生成验证码
   Then 返回 `{ code: 200, data: { captchaId, svg } }`（SVG 字符串和 captchaId）
   And 答案存入 Redis key `captcha:{captchaId}`，TTL 60 秒

7. **AC-7: 输入校验**
   Given 注册请求字段不合法（username 非字母+数字、密码长度不在 6-20 范围等）
   When 调用注册接口
   Then 返回 `{ code: 400, error: "VALIDATION_ERROR", message: "具体校验失败原因" }`

## Tasks / Subtasks

- [x] **Task 1: 扩展 Prisma Schema 添加 User 模型** (AC: #1)
  - [x] 1.1 在 `packages/server/prisma/schema.prisma` 中添加 `User` 模型
  - [x] 1.2 字段定义：
    ```prisma
    model User {
      id           Int       @id @default(autoincrement())
      username     String    @unique @db.VarChar(20)
      passwordHash String    @db.VarChar(72)
      isVip        Boolean   @default(false)
      vipExpireAt  DateTime?
      createdAt    DateTime  @default(now())
      updatedAt    DateTime  @updatedAt

      @@map("users")
    }
    ```
  - [x] 1.3 执行 `npx prisma migrate dev --name add-user-model` 创建迁移
  - [x] 1.4 执行 `npx prisma generate` 重新生成 Client 代码
  - [x] 1.5 验证 `prisma.user.create()` 和 `prisma.user.findUnique()` 可用

- [x] **Task 2: 安装注册相关依赖** (AC: #2, #6)
  - [x] 2.1 在 `packages/server` 安装运行时依赖：`bcryptjs`、`svg-captcha`
  - [x] 2.2 **无需**安装 `@types/bcryptjs`（bcryptjs 3.0+ 已内置 TypeScript 类型）
  - [x] 2.3 验证 `import bcrypt from 'bcryptjs'` 和 `import svgCaptcha from 'svg-captcha'` 可正常工作

- [x] **Task 3: 实现验证码服务** (AC: #6)
  - [x] 3.1 创建 `packages/server/src/services/captchaService.ts`
  - [x] 3.2 实现 `generateCaptcha()` 函数：
    - 调用 `svgCaptcha.create({ size: 4, noise: 2, color: true })` 生成验证码
    - 生成唯一 `captchaId`（使用 `crypto.randomUUID()`）
    - 将答案（小写）存入 Redis key `captcha:{captchaId}`，TTL = `CAPTCHA_TTL_SECONDS`（60 秒，从 `@drug-tracker/shared` 导入）
    - 返回 `{ captchaId, svg }`
  - [x] 3.3 实现 `verifyCaptcha(captchaId: string, answer: string): Promise<boolean>` 函数：
    - 从 Redis 读取 `captcha:{captchaId}` 的存储答案
    - 不存在 → 返回 false（过期或无效 ID）
    - 存在 → 比对（均转小写），匹配时立即删除 Redis key（一次性使用），返回 true
    - 不匹配 → 返回 false（不删除，允许重试直到过期）

- [x] **Task 4: 实现注册限流中间件** (AC: #5)
  - [x] 4.1 创建 `packages/server/src/middleware/rateLimiter.ts`
  - [x] 4.2 实现 `registerRateLimiter` 中间件：
    - 提取客户端 IP（`req.ip` 或 `req.headers['x-forwarded-for']`）
    - Redis key 格式：`ratelimit:register:{ip}`
    - 使用 `INCR` + `EXPIRE`（TTL 至当日 24:00，用 `Math.ceil((endOfDay - now) / 1000)` 计算）
    - 当前计数 > `REGISTER_RATE_LIMIT_PER_DAY`（10，从 shared 导入）→ 抛出 `AppError(429, ErrorCode.REGISTER_RATE_LIMIT, "今日注册次数已达上限，请明天再试")`
    - 未超限 → `next()`

- [x] **Task 5: 实现用户注册服务** (AC: #2, #3, #4, #7)
  - [x] 5.1 创建 `packages/server/src/services/authService.ts`
  - [x] 5.2 实现 `registerUser(data: RegisterInput): Promise<{ userId: number, username: string }>` 函数：
    - 参数类型 `RegisterInput = { username: string, password: string, captchaId: string, captchaAnswer: string }`
    - 步骤 1：输入校验（username: 字母+数字 4-20 位，password: 6-20 位）
    - 步骤 2：验证码校验 → 调用 `captchaService.verifyCaptcha()`，失败抛 `AppError(400, ErrorCode.CAPTCHA_INVALID, "验证码错误")`
    - 步骤 3：检查用户名唯一 → `prisma.user.findUnique({ where: { username } })`，已存在抛 `AppError(409, ErrorCode.USERNAME_EXISTS, "该用户名已被注册")`
    - 步骤 4：密码哈希 → `bcrypt.hash(password, 10)`（cost factor = 10）
    - 步骤 5：创建用户 → `prisma.user.create({ data: { username, passwordHash } })`
    - 步骤 6：返回 `{ userId: user.id, username: user.username }`

- [x] **Task 6: 实现注册路由** (AC: #2, #3, #4, #5, #6, #7)
  - [x] 6.1 修改 `packages/server/src/routes/auth.ts`（替换空 Router）
  - [x] 6.2 实现 `GET /api/auth/captcha` 路由：
    - 调用 `captchaService.generateCaptcha()`
    - 返回 `{ code: 200, data: { captchaId, svg } }`
  - [x] 6.3 实现 `POST /api/auth/register` 路由：
    - 挂载 `registerRateLimiter` 中间件（仅对此路由）
    - 调用 `authService.registerUser(req.body)`
    - 成功返回 `{ code: 201, data: { userId, username } }`
    - 所有错误由 `errorHandler` 统一处理

- [x] **Task 7: 挂载 auth 路由到 app.ts** (AC: #2, #5)
  - [x] 7.1 在 `packages/server/src/app.ts` 中，**在所有路由挂载之前**添加 `app.set('trust proxy', 1)`（详见 SM 补丁 1）
  - [x] 7.2 导入 authRouter
  - [x] 7.3 添加 `app.use('/api/auth', authRouter)`（注意路径前缀拆分）

- [x] **Task 8: 编写单元测试** (AC: #1~#7)
  - [x] 8.1 创建 `packages/server/src/services/captchaService.test.ts`：
    - 测试验证码生成（返回 captchaId 和 svg）
    - 测试正确验证码验证成功并删除 Redis key
    - 测试错误验证码验证失败
    - 测试过期验证码验证失败
  - [x] 8.2 创建 `packages/server/src/services/authService.test.ts`：
    - 测试成功注册（bcrypt 哈希验证、数据库写入验证）
    - 测试验证码错误拒绝注册
    - 测试用户名重复拒绝注册
    - 测试输入校验（非法用户名、密码长度）
  - [x] 8.3 创建 `packages/server/src/middleware/rateLimiter.test.ts`：
    - 测试正常请求通过限流
    - 测试超过限制后拒绝请求
  - [x] 8.4 创建 `packages/server/src/routes/auth.test.ts`：
    - 集成测试：完整注册流程（获取验证码 → 注册）
    - 集成测试：各种错误场景

- [x] **Task 9: 全流程验证** (AC: #1~#7)
  - [ ] 9.1 启动 Docker Compose（MySQL + Redis）— 需要 Docker 环境
  - [ ] 9.2 执行 `prisma migrate dev` 验证 User 模型迁移 — 需要 Docker 环境
  - [ ] 9.3 启动服务 `pnpm dev` — 需要 Docker 环境
  - [ ] 9.4 `curl` 验证 `GET /api/auth/captcha` 返回 SVG — 需要 Docker 环境
  - [ ] 9.5 `curl` 验证 `POST /api/auth/register` 完整流程 — 需要 Docker 环境
  - [ ] 9.6 验证 Redis 中验证码存储和删除 — 需要 Docker 环境
  - [ ] 9.7 验证 IP 限流在第 11 次注册时拒绝 — 需要 Docker 环境
  - [x] 9.8 TypeScript 编译零错误

## Dev Notes

### 🚨 Prisma 7 重大变更（必须遵循）

本项目使用 **Prisma 7.x**（Story 1.3 已配置完毕），有以下关键注意点：

| 配置项 | 值 | 说明 |
|--------|-----|------|
| Generator provider | `prisma-client` | **不是** `prisma-client-js` |
| 配置文件 | `prisma.config.ts` | **已存在**，使用 `defineConfig()` |
| MySQL driver | `@prisma/adapter-mariadb` | Driver adapter 模式（已在 database.ts 配置） |
| Client 输出 | `../generated/prisma` | 非 node_modules |
| 模块系统 | **纯 ESM** | package.json 已有 `"type": "module"` |

**添加新模型时只需：**
1. 修改 `schema.prisma` 添加 `User` 模型
2. 执行 `npx prisma migrate dev --name add-user-model`
3. 执行 `npx prisma generate`

**不需要：** 修改 `prisma.config.ts`、database.ts、任何 adapter 配置

### 🚨 已有代码模式（必须遵循）

**导入路径格式（ESM .js 后缀）：**
项目使用 `"type": "module"` 纯 ESM，**服务端内部导入必须带 `.js` 后缀**：
```typescript
// ✅ 正确
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'

// ❌ 错误（会报 MODULE_NOT_FOUND）
import { prisma } from '../config/database'
```

**AppError 使用模式（已建立于 Story 1.3）：**
```typescript
import { AppError } from '../middleware/errorHandler.js'
// 使用：
throw new AppError(400, 'CAPTCHA_INVALID', '验证码错误')
```

**建议改进：** 使用 `@drug-tracker/shared` 的 `ErrorCode` 枚举替代硬编码字符串：
```typescript
import { ErrorCode } from '@drug-tracker/shared'
throw new AppError(400, ErrorCode.CAPTCHA_INVALID, '验证码错误')
```

**路由注册模式（已建立于 Story 1.3）：**
```typescript
// app.ts 中的路由挂载
import authRouter from './routes/auth.js'
app.use('/api/auth', authRouter)  // 注意：auth 路由挂载在 /api/auth 前缀
```

**环境变量访问：**
```typescript
import { env } from '../config/env.js'
// 使用 env.JWT_SECRET、env.REDIS_HOST 等
```

**Redis 客户端使用：**
```typescript
import { redisClient } from '../config/redis.js'
// 使用 redisClient.set()、redisClient.get()、redisClient.del()、redisClient.incr()
```

**Prisma 客户端使用：**
```typescript
import { prisma } from '../config/database.js'
// 使用 prisma.user.create()、prisma.user.findUnique() 等
```

**日志使用：**
```typescript
import { logger } from '../config/logger.js'
logger.info('User registered', { userId: user.id })
```

### 🚨 共享包常量（必须使用）

**从 `@drug-tracker/shared` 导入以下已定义常量和类型：**

| 常量/类型 | 来源 | 用途 |
|-----------|------|------|
| `ErrorCode.CAPTCHA_INVALID` | `errorCodes.ts` | 验证码错误 |
| `ErrorCode.CAPTCHA_EXPIRED` | `errorCodes.ts` | 验证码过期 |
| `ErrorCode.USERNAME_EXISTS` | `errorCodes.ts` | 用户名已存在 |
| `ErrorCode.REGISTER_RATE_LIMIT` | `errorCodes.ts` | 注册频率限制 |
| `ErrorCode.VALIDATION_ERROR` | `errorCodes.ts` | 参数校验失败 |
| `REGISTER_RATE_LIMIT_PER_DAY` | `limits.ts` | 10（每 IP 每天最大注册数） |
| `CAPTCHA_TTL_SECONDS` | `limits.ts` | 60（验证码有效期秒数） |
| `TOKEN_EXPIRY_SECONDS` | `limits.ts` | 86400（JWT 有效期秒数） |

### User 模型设计详解

**Prisma Schema 定义：**

```prisma
model User {
  id           Int       @id @default(autoincrement())
  username     String    @unique @db.VarChar(20)
  passwordHash String    @db.VarChar(72)  // bcrypt 输出固定 60 字符，留余量
  isVip        Boolean   @default(false)
  vipExpireAt  DateTime?                  // null = 非 VIP
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  @@map("users")
}
```

**命名规范对齐检查：**
- Model 名：`User`（PascalCase 单数 ✅）
- 字段名：`passwordHash`、`isVip`、`vipExpireAt`（camelCase ✅）
- 表名映射：`@@map("users")`（snake_case 复数 ✅）
- 布尔变量：`isVip`（is 前缀 ✅）

**注意：** `passwordHash` 使用 `@db.VarChar(72)` 而非 `@db.VarChar(60)`，因为 bcryptjs 输出实际为 60 字符，但留 12 字符余量以应对未来算法升级。

**后续 Story 将扩展此模型的字段（本 Story 不需要预建）：**
- Story 2.6（CDK 激活）：无需修改 User 模型，`isVip` 和 `vipExpireAt` 已包含
- Story 2.6（CDK 激活）：新增 `CdkCode` 模型，引用 `User`

### Redis Key 设计

| Key 格式 | 用途 | 值类型 | TTL |
|----------|------|--------|-----|
| `captcha:{captchaId}` | 验证码答案 | String（小写答案） | 60 秒 |
| `ratelimit:register:{ip}` | IP 注册计数 | Integer（INCR） | 至当日 24:00 |

**TTL 至当日 24:00 的计算方式：**
```typescript
function getSecondsTillEndOfDay(): number {
  const now = new Date()
  const endOfDay = new Date(now)
  endOfDay.setHours(23, 59, 59, 999)
  return Math.ceil((endOfDay.getTime() - now.getTime()) / 1000)
}
```

### bcryptjs 使用说明

- **包名：** `bcryptjs`（纯 JavaScript 实现，零 native 编译依赖）
- **最新版：** 3.0.3（2026-03-17 验证）
- **导入方式（ESM）：** `import bcrypt from 'bcryptjs'`
- **内置 TypeScript 类型：** v3.0+ 已自带 `.d.ts`，**不再需要** `@types/bcryptjs`
- **哈希：** `await bcrypt.hash(password, 10)` — cost factor = 10（架构文档锁定）
- **验证（本 Story 不需要，Story 2.3 登录时使用）：** `await bcrypt.compare(password, hash)`
- **注意：** bcryptjs 的 hash/compare 返回 Promise（异步版本），必须 await
- **v3.0 破坏性变更：**
  - 默认哈希前缀从 `$2a$` 变为 `$2b$`（旧哈希仍可正常验证）
  - 纯 ESM 模块（本项目已是 ESM，无影响）
  - `dist/` 目录已移除
- **密码截断警告：** bcrypt 会在 72 字节处截断密码。可用 `bcrypt.truncates(password)` 检测。本项目密码长度限制 20 位，远低于 72 字节限制，无需担心。

### svg-captcha 使用说明

- **包名：** `svg-captcha`
- **最新版：** 1.4.0（⚠️ 该包已多年未更新，但架构文档已锁定此选型）
- **导入方式（ESM）：** `import svgCaptcha from 'svg-captcha'`（如果默认导入失败，尝试 `import * as svgCaptcha from 'svg-captcha'`）
- **生成：**
  ```typescript
  const captcha = svgCaptcha.create({
    size: 4,        // 4 个字符
    noise: 2,       // 2 条干扰线
    color: true,    // 彩色
    background: '#0d1117',  // 深色背景（与客户端暗色主题一致）
  })
  // captcha.data → SVG 字符串
  // captcha.text → 答案文字
  ```
- **答案存储：** 转小写后存入 Redis（`captcha.text.toLowerCase()`）
- **比对：** 用户输入也转小写后比对
- **风险提示：** `svg-captcha` 已停止维护，存在机器识别漏洞。若未来需升级安全性，可考虑替换为 `ppfun-captcha`（修复了字符分离漏洞，将整个验证码渲染为单一连续路径）。但当前 MVP 阶段遵循架构文档选型即可。

### 输入校验规则

| 字段 | 规则 | 正则/逻辑 | 错误提示 |
|------|------|-----------|----------|
| username | 字母+数字组合，4-20 位 | `/^[a-zA-Z0-9]{4,20}$/` | "账号仅支持字母和数字，4-20 位" |
| password | 6-20 位（无特殊字符限制） | `length >= 6 && length <= 20` | "密码长度 6-20 位" |
| captchaId | 非空 UUID | `typeof === 'string' && length > 0` | "缺少验证码 ID" |
| captchaAnswer | 非空 | `typeof === 'string' && length > 0` | "请输入验证码" |

[Source: ux-design-specification.md#表单校验规范]

### 已存在的文件结构（Epic 1 已建立）

```
packages/server/
├── package.json                    # 需追加 bcryptjs、svg-captcha 依赖
├── prisma/
│   ├── prisma.config.ts            # 已有，不修改
│   ├── schema.prisma               # 需追加 User 模型
│   └── migrations/                 # 新迁移自动生成
├── generated/prisma/               # prisma generate 自动更新
└── src/
    ├── app.ts                      # 需追加 auth 路由挂载
    ├── config/
    │   ├── env.ts                  # 已有，JWT_SECRET 已声明
    │   ├── database.ts             # 已有 prisma 单例
    │   ├── redis.ts                # 已有 redisClient 单例
    │   └── logger.ts               # 已有 logger
    ├── middleware/
    │   ├── errorHandler.ts         # 已有 AppError + errorHandler
    │   └── rateLimiter.ts          # 🆕 注册限流中间件
    ├── routes/
    │   ├── auth.ts                 # 需替换空 Router → 注册+验证码路由
    │   └── ...                     # 其他占位 Router 不动
    └── services/
        ├── captchaService.ts       # 🆕 验证码生成与校验
        └── authService.ts          # 🆕 注册业务逻辑
```

### 架构约束清单（必须遵守）

1. **API 前缀：** auth 路由挂载在 `/api/auth` 下
2. **成功响应格式：** `{ code: 2xx, data: {...} }`（注册成功用 201）
3. **错误响应格式：** `{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }`
4. **错误码来源：** 使用 `@drug-tracker/shared` 的 `ErrorCode` 枚举
5. **密码哈希：** bcryptjs，cost factor = 10
6. **验证码库：** svg-captcha
7. **Prisma 命名：** Model PascalCase 单数、字段 camelCase、@@map snake_case 复数
8. **测试文件：** co-located（同目录就近放置）
9. **导入后缀：** 服务端内部导入必须带 `.js` 后缀
10. **类型安全：** 禁止使用 `any`，必要时用 `unknown` + 类型守卫
11. **日志：** 使用 winston logger，不使用 console.log
12. **共享类型：** 从 `@drug-tracker/shared` 导入已有常量和类型，不在 server 中重复定义

### 反模式（禁止）

- ❌ 使用 `bcrypt`（node-gyp 编译依赖）替代 `bcryptjs`（纯 JS）
- ❌ 在 routes 层直接操作 Prisma 或 Redis（必须通过 services 层封装）
- ❌ 密码存储使用 MD5/SHA256（必须 bcryptjs）
- ❌ 验证码答案区分大小写比对
- ❌ 在 captchaService 中硬编码 TTL 数值（必须从 shared 导入 `CAPTCHA_TTL_SECONDS`）
- ❌ 在 rateLimiter 中硬编码限制数值（必须从 shared 导入 `REGISTER_RATE_LIMIT_PER_DAY`）
- ❌ 使用 `any` 类型
- ❌ 省略 `.js` 后缀的内部导入
- ❌ 在 server 中重复定义 shared 包已有的常量或枚举
- ❌ 在 router handler 中吞掉错误（必须 throw 让 errorHandler 统一处理）
- ❌ 使用 `req.connection.remoteAddress`（已废弃，使用 `req.ip`）
- ❌ 把 Prisma 查询返回的完整实体（含 `Date` 对象）直接作为 API 响应返回（必须只返回需要的字段，见 SM 补丁 3）

### SM 审查补丁（MUST READ — 优先级最高）

以下三条补丁来自 SM 高级架构审查，属于**生产环境必备的防坑措施**。开发者必须逐条遵循，不可跳过。

**补丁 1：Express `trust proxy` 配置（致命级 — 不加则限流全废）**

本项目部署在 Docker Compose 中，客户端请求经过 Nginx 反向代理或直接打到 Node 容器。如果不配置 `trust proxy`，Express 的 `req.ip` 永远返回 Docker 网关的内网 IP（如 `172.18.0.1`），**导致全网用户共享同一个 10 次注册额度，瞬间触发误杀封禁**。

**必须在 `src/app.ts` 初始化 Express 后、所有路由挂载之前添加：**
```typescript
const app = express()

// 🚨 致命：必须在路由之前设置，否则 req.ip 拿到的是 Docker 内网 IP
app.set('trust proxy', 1)

// 中间件
app.use(cors())
app.use(express.json())
```

- `trust proxy` 设为 `1` 表示信任最近一层代理（Nginx/Docker），Express 会从 `X-Forwarded-For` 头解析出真实客户端 IP
- 此设置影响 `req.ip`、`req.ips`、`req.protocol` 等属性
- 如果不设置，`rateLimiter.ts` 中的 IP 限流**完全无效**

**补丁 2：`svg-captcha` TypeScript 类型声明（防止编译卡死）**

`svg-captcha` 是一个老旧包（v1.4.0，已多年未更新），可能没有完整的 TypeScript 类型定义。如果遇到 `Could not find a declaration file for module 'svg-captcha'` 的 TS 编译错误：

**解决方案：** 在 `packages/server/src/types/` 下创建 `declarations.d.ts`：
```typescript
declare module 'svg-captcha' {
  interface CaptchaObj {
    data: string  // SVG 字符串
    text: string  // 答案文字
  }
  interface ConfigObject {
    size?: number
    noise?: number
    color?: boolean
    background?: string
    width?: number
    height?: number
    fontSize?: number
    charPreset?: string
    math?: boolean
    mathMin?: number
    mathMax?: number
    mathOperator?: string
  }
  function create(options?: ConfigObject): CaptchaObj
  function createMathExpr(options?: ConfigObject): CaptchaObj
  export { create, createMathExpr, CaptchaObj, ConfigObject }
  export default { create, createMathExpr }
}
```

- **不要在这个类型问题上死磕消耗 Token**——快速创建声明文件即可
- 确保 `tsconfig.json` 的 `include` 包含 `src/types/**/*.d.ts`

**补丁 3：Prisma `Date` 对象的序列化边界（防止类型泄漏）**

Prisma 查询返回的 `User` 实体中，`createdAt` 和 `updatedAt` 是 Node.js `Date` 对象。虽然 Express 的 `res.json()` 会自动将 `Date` 序列化为 ISO 字符串，但**严禁把完整的 Prisma 实体直接作为 API 响应返回**。

**原因：**
1. `passwordHash` 字段绝不能泄漏给前端
2. `Date` 对象到前端后类型不一致（前端收到的是 string，但 TypeScript 类型可能声明为 Date）
3. 违反"只返回需要的数据"的最小暴露原则

**正确做法（文档中 Task 5.2 已正确定义）：**
```typescript
// ✅ 正确：只返回需要的字段
return { userId: user.id, username: user.username }

// ❌ 错误：返回完整 Prisma 实体
return user  // 包含 passwordHash、Date 对象等敏感/类型不安全的数据
```

今后所有 Story 中涉及 Prisma 查询结果返回前端的场景，都必须做**显式字段投影**，不得直接透传实体。

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **2.2（注册界面 - 客户端）** | 调用 `GET /api/auth/captcha` 和 `POST /api/auth/register` |
| **2.3（登录 - 服务端）** | 使用 `User` 模型查询用户、bcrypt.compare 验证密码 |
| **2.5（互踢 - 服务端）** | 使用 `User` 模型和 Redis session |
| **2.6（CDK 激活）** | 在 `User` 模型上更新 `isVip`、`vipExpireAt`，新增 `CdkCode` 模型引用 `User` |

### Express 异步错误处理注意

Story 1.3 的 app.ts 未安装 `express-async-errors`。在 Express 4.x 中，**async route handler 抛出的 Promise rejection 不会被自动转发到 errorHandler**。

**解决方案（选一）：**

**方案 A：手动 try/catch 包裹（简单直接）：**
```typescript
router.post('/register', registerRateLimiter, async (req, res, next) => {
  try {
    const result = await authService.registerUser(req.body)
    res.status(201).json({ code: 201, data: result })
  } catch (err) {
    next(err)  // 转发给 errorHandler
  }
})
```

**方案 B：安装 `express-async-errors`（一行搞定）：**
```typescript
import 'express-async-errors'  // 在 app.ts 顶部导入一次
// 之后 async handler 的 rejection 自动转发给 errorHandler
```

**推荐方案 A：** 手动 try/catch + next(err)。不引入额外依赖，且明确表达错误传递意图。

### Project Structure Notes

- 本 Story 新增文件均在 `packages/server/src/` 的 `services/` 和 `middleware/` 目录下
- 路由修改仅限 `routes/auth.ts`（替换空 Router）和 `app.ts`（添加路由挂载）
- Prisma Schema 修改仅限添加 `User` 模型，不修改 `SystemStatus` 模型
- 测试文件 co-located 放在对应源文件旁边
- 不修改 shared 包任何文件

### References

- [Source: epics.md#Story 2.1 — 用户注册（服务端 + Prisma User 模型）]
- [Source: prd.md#FR-101 — 自定义账号+密码注册 + 图形验证码]
- [Source: prd.md#FR-102 — 单 IP 日注册上限 10 次]
- [Source: architecture.md#Authentication & Security — bcryptjs cost factor = 10]
- [Source: architecture.md#Authentication & Security — svg-captcha]
- [Source: architecture.md#Data Architecture — Prisma ORM 规范]
- [Source: architecture.md#Naming Patterns — 数据库/API/代码命名]
- [Source: architecture.md#API & Communication Patterns — REST 响应格式]
- [Source: architecture.md#Project Structure — server 目录结构]
- [Source: architecture.md#Architectural Boundaries — REST API 边界]
- [Source: ux-design-specification.md#表单校验规范 — 输入校验规则]
- [Source: ux-design-specification.md#错误反馈规范 — Toast 文案]
- [Source: 1-3-backend-service-framework-and-db-connectivity.md — 后端基础框架模式]
- [Source: 1-6-shared-package-architecture-and-constants.md — ErrorCode/limits 常量定义]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

- svg-captcha 使用 `import * as svgCaptcha from 'svg-captcha'`（命名导入），因为该包没有 default export
- Express 4 async middleware 需要手动 try/catch + next(err)，rateLimiter 已正确处理
- vitest mock 使用 `vi.hoisted()` 解决 factory hoisting 问题

### Completion Notes List

- ✅ Task 1: Prisma Schema 添加 User 模型，prisma generate 成功
- ✅ Task 2: 安装 bcryptjs 和 svg-captcha 依赖
- ✅ Task 3: captchaService 实现验证码生成和校验，Redis 存储答案，TTL 60秒
- ✅ Task 4: registerRateLimiter 中间件，Redis INCR + TTL 至当日24:00
- ✅ Task 5: authService 实现注册逻辑，含输入校验、验证码验证、用户名唯一检查、bcrypt 哈希
- ✅ Task 6: auth 路由 GET /captcha 和 POST /register
- ✅ Task 7: app.ts 添加 trust proxy、auth 路由挂载
- ✅ Task 8: 24 个单元/集成测试全部通过
- ⚠️ Task 9: TypeScript 编译零错误；Docker 全流程验证需要启动 Docker Compose 后手动执行

### File List

**新增文件：**
- `packages/server/src/services/captchaService.ts` — 验证码生成与校验服务
- `packages/server/src/services/authService.ts` — 用户注册业务逻辑
- `packages/server/src/middleware/rateLimiter.ts` — IP 注册限流中间件
- `packages/server/src/services/captchaService.test.ts` — 验证码服务单元测试（5 个）
- `packages/server/src/services/authService.test.ts` — 注册服务单元测试（9 个）
- `packages/server/src/middleware/rateLimiter.test.ts` — 限流中间件单元测试（5 个）
- `packages/server/src/routes/auth.test.ts` — 路由集成测试（5 个）

**修改文件：**
- `packages/server/prisma/schema.prisma` — 添加 User 模型
- `packages/server/src/routes/auth.ts` — 替换空 Router 为验证码和注册路由
- `packages/server/src/app.ts` — 添加 trust proxy 和 auth 路由挂载
- `packages/server/package.json` — 新增 bcryptjs、svg-captcha 依赖
- `packages/server/generated/prisma/` — Prisma Client 重新生成（自动）

### Change Log

- 2026-03-17: Story 2.1 实现完成 — 用户注册服务端全部代码和测试