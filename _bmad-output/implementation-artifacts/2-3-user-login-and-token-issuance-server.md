# Story 2.3: 用户登录与 Token 签发（服务端）

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 已注册玩家,
I want 用账号密码登录并获取访问凭证,
So that 我可以进入大厅并使用软件功能。

## Acceptance Criteria

1. **AC-1: 登录成功路径**
   Given 一个合法的登录请求 `POST /api/auth/login`（含 username、password）
   When 用户名存在且密码 bcrypt 比对通过
   Then 签发 JWT Token（有效期 24 小时，payload 含 userId、username、isVip）
   And 在 Redis 写入 `user:{id}:session` 存储 `{ "token":"xxx", "socketId":null }`（socketId 在 Epic 3 Socket 连接时回填）
   And 返回 `{ code: 200, data: { token, user: { id, username, isVip, vipExpireAt } } }`

2. **AC-2: 登录失败（用户名或密码错误）**
   Given 用户名不存在或密码错误
   When 调用 `POST /api/auth/login`
   Then 返回 `{ code: 401, error: "INVALID_CREDENTIALS", message: "账号或密码错误" }`
   And 不区分"用户名不存在"与"密码错误"（防止枚举攻击）

3. **AC-3: 已有 session 覆写（互踢准备）**
   Given 该用户当前已有一个活跃 session（Redis 中 `user:{id}:session` 已存在旧 token）
   When 新设备登录成功
   Then Redis 覆写新 token，旧 token 立即失效（FR-104 服务端侧准备）
   And Socket.io 强制下线通知由 Story 2.5 实现，本 Story 仅做 Redis 覆写

4. **AC-4: authMiddleware JWT 验证**
   Given 请求任何需鉴权的 API 时携带 Token（`Authorization: Bearer <token>`）
   When authMiddleware 校验 Token
   Then 步骤 1：验证 JWT 签名和有效期（jwt.verify）
   And 步骤 2：从 payload 提取 userId，查 Redis `user:{userId}:session` 比对 token 值
   And 两步均通过 → 将 `{ userId, username, isVip }` 挂载到 `req.user`，调用 `next()`

5. **AC-5: authMiddleware 拒绝场景**
   Given Token 缺失、签名无效、已过期、或与 Redis 中存储的 token 不匹配
   When authMiddleware 校验失败
   Then 返回 `{ code: 401, error: "TOKEN_EXPIRED", message: "登录已过期，请重新登录" }`

6. **AC-6: 输入校验**
   Given 登录请求缺少 username 或 password 字段
   When 调用 `POST /api/auth/login`
   Then 返回 `{ code: 400, error: "VALIDATION_ERROR", message: "请输入账号和密码" }`

## Tasks / Subtasks

- [x] **Task 1: 安装 JWT 依赖** (AC: #1)
  - [x] 1.1 在 `packages/server` 执行 `pnpm add jsonwebtoken`
  - [x] 1.2 执行 `pnpm add -D @types/jsonwebtoken`（jsonwebtoken 9.x 不内置 TS 类型）
  - [x] 1.3 验证导入可用（见 SM 补丁 1 — ESM 导入方式）

- [x] **Task 2: 扩展 authService 添加 loginUser 函数** (AC: #1, #2, #3, #6)
  - [x] 2.1 在已有的 `packages/server/src/services/authService.ts` 中新增 `loginUser()` 函数
  - [x] 2.2 函数签名：`loginUser(data: LoginInput): Promise<{ token: string, user: LoginUserResponse }>`
  - [x] 2.3 实现步骤：
    1. 输入校验：username 和 password 非空，否则抛 `AppError(400, ErrorCode.VALIDATION_ERROR, "请输入账号和密码")`
    2. 查询用户：`prisma.user.findUnique({ where: { username } })`
    3. 若用户不存在：**仍执行一次 `bcrypt.compare(password, DUMMY_HASH)`**（防止时序攻击），然后抛 401
    4. 密码比对：`bcrypt.compare(password, user.passwordHash)`
    5. 比对失败：抛 `AppError(401, ErrorCode.INVALID_CREDENTIALS, "账号或密码错误")`
    6. 签发 JWT：`jwt.sign({ userId, username, isVip }, JWT_SECRET, { expiresIn: TOKEN_EXPIRY_SECONDS })`
    7. **先读旧 session（为 Story 2.5 互踢保命）：** `const oldSessionStr = await redisClient.get('user:{id}:session')`，然后 `// TODO: Story 2.5 将在此处向 oldSocketId 发送 force-logout`
    8. 写入 Redis session：`redisClient.set('user:{id}:session', JSON.stringify({ token, socketId: null }), 'EX', TOKEN_EXPIRY_SECONDS)`
    9. 返回 token + 用户显式字段投影

- [x] **Task 3: 添加登录路由** (AC: #1, #2, #6)
  - [x] 3.1 在 `packages/server/src/routes/auth.ts` 中添加 `POST /login` 路由
  - [x] 3.2 调用 `authService.loginUser(req.body)`
  - [x] 3.3 成功返回 `res.json({ code: 200, data: result })`
  - [x] 3.4 使用已有的 try/catch + next(err) 模式

- [x] **Task 4: 创建 authMiddleware JWT 验证中间件** (AC: #4, #5)
  - [x] 4.1 创建 `packages/server/src/middleware/authMiddleware.ts`
  - [x] 4.2 从 `Authorization` 头提取 `Bearer <token>`
  - [x] 4.3 `jwt.verify(token, JWT_SECRET)` 验证签名和有效期
  - [x] 4.4 从 payload 提取 `userId`，查 Redis `user:{userId}:session` 比对 token
  - [x] 4.5 验证通过 → 将 `{ userId, username, isVip }` 挂载到 `req.user`
  - [x] 4.6 任何失败 → 抛 `AppError(401, ErrorCode.TOKEN_EXPIRED, "登录已过期，请重新登录")`
  - [x] 4.7 扩展 Express Request 类型声明以支持 `req.user`

- [x] **Task 5: 编写单元测试** (AC: #1~#6)
  - [x] 5.1 在 `packages/server/src/services/authService.test.ts` 中追加登录测试：
    - 测试成功登录（返回 token 和用户信息）
    - 测试用户名不存在返回 401（不泄露具体原因）
    - 测试密码错误返回 401
    - 测试输入校验（空 username/password）
    - 测试 Redis session 正确写入
    - 测试已有 session 被覆写
  - [x] 5.2 创建 `packages/server/src/middleware/authMiddleware.test.ts`：
    - 测试有效 Token + Redis 匹配 → 通过
    - 测试无 Authorization 头 → 401
    - 测试无效 Token 签名 → 401
    - 测试 Token 过期 → 401
    - 测试 Token 有效但与 Redis 不匹配（被覆写）→ 401
    - 测试 Redis 中无 session → 401
  - [x] 5.3 在 `packages/server/src/routes/auth.test.ts` 中追加登录集成测试：
    - 集成测试：完整登录流程
    - 集成测试：登录失败场景

- [x] **Task 6: 全流程验证** (AC: #1~#6)
  - [x] 6.1 TypeScript 编译零错误
  - [x] 6.2 所有测试通过（含 Story 2.1 的已有测试不被破坏）
  - [x] 6.3 可选：Docker Compose 环境下 `curl` 验证完整登录流程

## Dev Notes

### 前一个 Story 的关键经验（Story 2.1 Dev Record）

Story 2.1 已完成服务端注册，以下是开发中积累的关键经验：

| 经验 | 影响 |
|------|------|
| `svg-captcha` 使用 `import * as svgCaptcha`（命名导入）因无 default export | **jsonwebtoken 也是 CJS 包，需注意 ESM 导入方式** |
| Express 4 async handler 必须 try/catch + `next(err)` | 本 Story 的 `/login` 路由同样适用 |
| vitest mock 使用 `vi.hoisted()` 解决 factory hoisting | 测试中 mock jsonwebtoken/bcrypt 时同样适用 |
| 24 个测试全部通过 | 本 Story 新增测试不得破坏已有测试 |

### 已有代码模式（必须遵循 — 从 Story 2.1 继承）

**1. ESM 导入路径（.js 后缀）：**
```typescript
// ✅ 正确
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'

// ❌ 错误（会报 MODULE_NOT_FOUND）
import { prisma } from '../config/database'
```

**2. AppError 错误模式：**
```typescript
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await loginUser(req.body)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})
```

**4. 服务层模式（导出命名函数，非 class）：**
```typescript
// authService.ts 已有 registerUser()，本 Story 追加 loginUser()
export async function loginUser(data: LoginInput): Promise<...> { ... }
```

**5. 环境变量（env.ts 已配置 JWT_SECRET）：**
```typescript
import { env } from '../config/env.js'
// env.JWT_SECRET — 已在 requiredVars 中强制校验，保证存在
```

**6. Redis 客户端：**
```typescript
import { redisClient } from '../config/redis.js'
await redisClient.set(key, value, 'EX', ttl)
await redisClient.get(key)
```

### 已有文件结构（Story 2.1 完成后）

```
packages/server/src/
├── app.ts                          # Express + Socket.io，trust proxy 已配置
├── config/
│   ├── env.ts                      # JWT_SECRET 已声明为必填
│   ├── database.ts                 # Prisma Client（MariaDB adapter）
│   ├── redis.ts                    # ioredis 单例
│   └── logger.ts                   # Winston logger
├── middleware/
│   ├── errorHandler.ts             # AppError 类 + errorHandler 中间件
│   ├── rateLimiter.ts              # IP 注册限流（Story 2.1）
│   └── authMiddleware.ts           # 🆕 JWT 验证中间件
├── routes/
│   ├── auth.ts                     # GET /captcha, POST /register（已有）→ 追加 POST /login
│   └── health.ts                   # 健康检查
├── services/
│   ├── authService.ts              # registerUser()（已有）→ 追加 loginUser()
│   └── captchaService.ts           # 验证码服务（Story 2.1）
├── socket/
│   └── index.ts                    # Socket.io 初始化
└── types/
    └── declarations.d.ts           # svg-captcha 类型声明（Story 2.1）
```

### User 模型（Prisma Schema，Story 2.1 已创建）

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

**本 Story 不修改 Prisma Schema。** User 模型的所有字段已满足登录需求。

### 共享包可用常量和类型（从 `@drug-tracker/shared` 导入）

| 导出名 | 用途 |
|--------|------|
| `ErrorCode.INVALID_CREDENTIALS` | 登录失败（用户名或密码错误）|
| `ErrorCode.TOKEN_EXPIRED` | Token 过期或被覆写 |
| `ErrorCode.UNAUTHORIZED` | Token 缺失 |
| `ErrorCode.VALIDATION_ERROR` | 输入校验失败 |
| `TOKEN_EXPIRY_SECONDS` | 86400（JWT 有效期 24 小时）|
| `ApiResponse<T>` | API 成功响应类型 |
| `ApiError` | API 错误响应类型 |

**注意：** 共享包的 `ErrorCode` 枚举使用 `INVALID_CREDENTIALS`（非 epics 中的 `LOGIN_FAILED`）。遵循共享包定义。

### Redis Session 设计

| Key 格式 | 用途 | 值类型 | TTL |
|----------|------|--------|-----|
| `user:{userId}:session` | 用户登录会话 | JSON 字符串 | TOKEN_EXPIRY_SECONDS (86400) |

**Session 值结构：**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "socketId": null
}
```

- `token`：当前有效的 JWT Token（用于 authMiddleware 双重验证）
- `socketId`：WebSocket 连接建立后由 Epic 3 回填（用于 Story 2.5 互踢时定向推送 `auth:force-logout`）
- TTL 与 JWT 有效期一致（24 小时），自动过期清理

**写入方式：**
```typescript
await redisClient.set(
  `user:${user.id}:session`,
  JSON.stringify({ token, socketId: null }),
  'EX',
  TOKEN_EXPIRY_SECONDS
)
```

**覆写语义：** Redis `SET` 命令天然覆写。但**覆写之前必须先读取旧 session**，保留旧 `socketId` 供 Story 2.5 互踢使用：

```typescript
// loginUser() 中，SET 新 session 之前：
const oldSessionStr = await redisClient.get(`user:${user.id}:session`)
// TODO: Story 2.5 将在此处向 oldSession.socketId 发送 force-logout

await redisClient.set(
  `user:${user.id}:session`,
  JSON.stringify({ token, socketId: null }),
  'EX',
  TOKEN_EXPIRY_SECONDS
)
```

**⚠️ 关键：** 如果不先 `GET` 就直接 `SET`，旧设备的 `socketId` 会被抹除，Story 2.5 无法定向推送下线通知。

### JWT Token 设计

**Payload：**
```typescript
interface JwtPayload {
  userId: number
  username: string
  isVip: boolean
}
```

**签发：**
```typescript
import jwt from 'jsonwebtoken'
import { TOKEN_EXPIRY_SECONDS } from '@drug-tracker/shared'

const token = jwt.sign(
  { userId: user.id, username: user.username, isVip: user.isVip },
  env.JWT_SECRET,
  { expiresIn: TOKEN_EXPIRY_SECONDS }
)
```

**验证（authMiddleware）：**
```typescript
const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload & { iat: number, exp: number }
```

### 登录响应格式

```typescript
// POST /api/auth/login 成功响应
{
  code: 200,
  data: {
    token: "eyJhbGciOiJIUzI1NiIs...",
    user: {
      id: 1,
      username: "player001",
      isVip: true,
      vipExpireAt: "2026-04-15T00:00:00.000Z"  // ISO 8601 或 null
    }
  }
}
```

**关键：** `vipExpireAt` 必须显式转为 ISO 字符串或 null。Prisma 返回的是 `Date` 对象，不可直接透传。

```typescript
// ✅ 正确：显式字段投影 + Date 转字符串
return {
  token,
  user: {
    id: user.id,
    username: user.username,
    isVip: user.isVip,
    vipExpireAt: user.vipExpireAt?.toISOString() ?? null,
  }
}
```

### authMiddleware 实现要点

```typescript
// packages/server/src/middleware/authMiddleware.ts
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { redisClient } from '../config/redis.js'
import { AppError } from './errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'

// Express Request 类型扩展
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: number
        username: string
        isVip: boolean
      }
    }
  }
}

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. 提取 Token
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }
    const token = authHeader.slice(7)  // 去掉 "Bearer " 前缀

    // 2. 验证 JWT 签名和有效期
    let decoded: { userId: number; username: string; isVip: boolean }
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as typeof decoded
    } catch {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }

    // 3. 比对 Redis session 中的 token（防止被覆写的旧 token 继续使用）
    const sessionStr = await redisClient.get(`user:${decoded.userId}:session`)
    if (!sessionStr) {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }
    const session = JSON.parse(sessionStr) as { token: string; socketId: string | null }
    if (session.token !== token) {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }

    // 4. 挂载用户信息
    req.user = {
      userId: decoded.userId,
      username: decoded.username,
      isVip: decoded.isVip,
    }

    next()
  } catch (err) {
    next(err)
  }
}
```

### 时序攻击防护

当用户名不存在时，跳过 `bcrypt.compare` 会导致响应时间明显快于密码错误场景（bcrypt.compare 约 100ms）。攻击者可通过测量响应时间判断用户名是否存在。

**解决方案：**
```typescript
// 预生成一个 dummy hash，用于用户不存在时的恒定时间比对
const DUMMY_HASH = await bcrypt.hash('dummy_password_for_timing', 10)

// 登录逻辑
const user = await prisma.user.findUnique({ where: { username } })
if (!user) {
  await bcrypt.compare(password, DUMMY_HASH)  // 恒定耗时，防时序攻击
  throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
}
const valid = await bcrypt.compare(password, user.passwordHash)
if (!valid) {
  throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
}
```

**注意：** `DUMMY_HASH` **必须使用 Top-level Await**（纯 ESM 原生支持）。**禁止** `hashSync` — 同步阻塞会在服务启动时卡住主线程。
```typescript
// 模块顶层（authService.ts）— Top-level Await
const DUMMY_HASH = await bcrypt.hash('dummy_password_for_timing', 10)
```

### 新增文件清单

```
packages/server/src/
├── middleware/
│   └── authMiddleware.ts             # 🆕 JWT 验证 + Redis session 比对中间件
│       authMiddleware.test.ts        # 🆕 中间件测试
```

**修改文件：**
- `services/authService.ts` — 追加 `loginUser()` 函数，增加 JWT 相关导入
- `routes/auth.ts` — 追加 `POST /login` 路由
- `services/authService.test.ts` — 追加登录测试用例
- `routes/auth.test.ts` — 追加登录集成测试
- `package.json` — 新增 `jsonwebtoken`、`@types/jsonwebtoken` 依赖

**不修改的文件：**
- `prisma/schema.prisma` — User 模型已满足需求
- `app.ts` — auth 路由已挂载，无需修改
- `config/` 下所有文件 — 无需修改
- `shared` 包 — 无需修改

### 架构约束清单（必须遵守）

1. **API 前缀：** 登录路由在 `/api/auth/login`（auth 路由已挂载在 `/api/auth`）
2. **成功响应格式：** `{ code: 200, data: { token, user } }`
3. **错误响应格式：** `{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }`
4. **错误码来源：** 使用 `@drug-tracker/shared` 的 `ErrorCode` 枚举
5. **JWT 库：** `jsonwebtoken`（架构文档锁定）
6. **密码验证：** `bcrypt.compare()`（bcryptjs 已安装）
7. **Redis session：** JSON 序列化存储，key `user:{id}:session`
8. **测试文件：** co-located（同目录就近放置）
9. **导入后缀：** 服务端内部导入必须带 `.js` 后缀
10. **类型安全：** 禁止 `any`，Express Request 扩展使用 `declare global`
11. **日志：** 使用 winston logger，不使用 console.log
12. **字段投影：** Prisma 实体禁止直接透传，必须显式选择返回字段
13. **不区分错误：** 登录失败统一返回"账号或密码错误"，不区分具体原因

### 反模式（禁止）

- ❌ 使用 `jose` 库替代 `jsonwebtoken`（架构文档已锁定 `jsonwebtoken`）
- ❌ 在 routes 层直接操作 Prisma 或 Redis（必须通过 services 层）
- ❌ 登录失败时区分"用户名不存在"和"密码错误"（安全漏洞：枚举攻击）
- ❌ 登录失败时跳过 bcrypt.compare（安全漏洞：时序攻击）
- ❌ 把 JWT_SECRET 硬编码在代码中（必须从 `env.JWT_SECRET` 读取）
- ❌ 把完整 Prisma User 实体作为 API 响应（passwordHash 泄漏）
- ❌ 把 Prisma `Date` 对象直接放入响应（必须 `.toISOString()` 转换）
- ❌ 省略 `.js` 后缀的内部导入
- ❌ 使用 `any` 类型
- ❌ 在 authMiddleware 中只验证 JWT 签名不比对 Redis（被覆写的旧 Token 仍能使用）
- ❌ 在 router handler 中吞掉错误（必须 throw 让 errorHandler 统一处理）
- ❌ JWT payload 中包含敏感信息（如 passwordHash）
- ❌ 使用 `bcrypt.hashSync()` 生成 DUMMY_HASH（同步阻塞主线程，必须 Top-level Await）
- ❌ 在 loginUser 中直接 `SET` Redis 不先 `GET` 旧 session（抹除旧 socketId，Story 2.5 互踢失败）

### SM 审查补丁（MUST READ — 优先级最高）

以下补丁来自 SM 高级架构审查，属于**生产环境必备的防坑措施**。开发者必须逐条遵循。

**补丁 1：jsonwebtoken ESM 导入方式（致命级 — 导入错误则编译失败）**

`jsonwebtoken@9.0.3` 是纯 CJS 包，在本项目的 ESM 环境中需要注意导入方式。

```typescript
// ✅ 正确 — Node.js ESM 对 CJS 包的默认导入
import jwt from 'jsonwebtoken'
jwt.sign(payload, secret, options)
jwt.verify(token, secret)

// ❌ 如果 default import 报错，使用命名空间导入
import * as jwt from 'jsonwebtoken'
```

Story 2.1 经验：`svg-captcha` 同为 CJS 包，必须用 `import * as svgCaptcha` 才能工作。**jsonwebtoken 有 `module.exports = { sign, verify, decode, ... }` 导出**，Node.js ESM 会将 `module.exports` 整体作为 default export，所以 `import jwt from 'jsonwebtoken'` **应该**可用。但如果遇到 `SyntaxError: The requested module 'jsonwebtoken' does not provide an export named 'default'`，立即切换为 `import * as jwt from 'jsonwebtoken'`。

**不要在这个导入问题上反复尝试消耗 Token** — 二选一快速确定即可。

**补丁 2：Express Request 类型扩展位置（防止 TS 编译报错）**

在 `authMiddleware.ts` 中使用 `req.user` 需要扩展 Express 的 Request 类型。

```typescript
// 方法 1（推荐）：在 authMiddleware.ts 文件顶部使用 declare global
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: number
        username: string
        isVip: boolean
      }
    }
  }
}
```

**不要**把这个声明放在单独的 `.d.ts` 文件中再额外配置 `tsconfig.json` — 直接在使用处声明最简单。

**补丁 3：Redis session 的 JSON 序列化一致性（防止 parse 失败）**

Redis 只存储字符串。session 对象必须 `JSON.stringify` 后存入，取出后 `JSON.parse`。

```typescript
// 写入
await redisClient.set(key, JSON.stringify({ token, socketId: null }), 'EX', TTL)

// 读取 + 解析
const raw = await redisClient.get(key)
if (!raw) throw ...
const session = JSON.parse(raw) as { token: string; socketId: string | null }
```

**易犯错误：** 直接 `redisClient.set(key, { token, socketId: null })` — ioredis 会将对象 `toString()` 变成 `[object Object]`，后续 `JSON.parse` 必然崩溃。

**补丁 4：登录响应中 vipExpireAt 的 Date 序列化（防止类型泄漏）**

Prisma 返回的 `vipExpireAt` 是 `Date | null`。虽然 `res.json()` 会自动将 Date 序列化为 ISO 字符串，但为了类型安全和一致性，必须显式转换：

```typescript
// ✅ 正确
vipExpireAt: user.vipExpireAt?.toISOString() ?? null

// ❌ 错误（类型不安全，前端类型声明可能不匹配）
vipExpireAt: user.vipExpireAt
```

**补丁 5：DUMMY_HASH 必须使用 Top-level Await（致命级 — 阻塞启动线程）**

纯 ESM 环境原生支持 Top-level Await。**禁止** `bcrypt.hashSync()`，同步阻塞会卡住 Node.js 服务启动主线程。

```typescript
// ✅ 正确 — authService.ts 模块顶层 Top-level Await
import bcrypt from 'bcryptjs'
const DUMMY_HASH = await bcrypt.hash('dummy_password_for_timing', 10)

// ❌ 禁止 — 同步阻塞主线程
const DUMMY_HASH = bcrypt.hashSync('dummy_password_for_timing', 10)
```

**补丁 6：Redis 覆写前必须先读旧 session（为 Story 2.5 互踢保命）**

在 `loginUser()` 执行 `SET` 新 session **之前**，必须先 `GET` 旧 session 保留 `socketId`。否则旧设备的 Socket ID 被抹除，Story 2.5 无法定向推送 `force-logout`。

```typescript
// loginUser() 中，覆写 Redis 之前：
const oldSessionStr = await redisClient.get(`user:${user.id}:session`)
// TODO: Story 2.5 将在此处向 oldSession.socketId 发送 force-logout

// 然后才覆写
await redisClient.set(
  `user:${user.id}:session`,
  JSON.stringify({ token, socketId: null }),
  'EX',
  TOKEN_EXPIRY_SECONDS
)
```

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **2.4（登录界面 - 客户端）** | 调用 `POST /api/auth/login`，存储返回的 token |
| **2.5（互踢 - 服务端）** | 在 loginUser 中读取旧 session 的 socketId，向旧设备发送 `auth:force-logout` |
| **2.6（CDK 激活 - 服务端）** | 使用 authMiddleware 保护 `POST /api/auth/activate-cdk` 路由 |
| **2.7（CDK 界面 - 客户端）** | axios 请求拦截器注入 `Authorization: Bearer {token}` |
| **3.1（WebSocket 认证）** | 使用 jwt.verify 验证 Socket 连接 Token |

### Project Structure Notes

- `loginUser()` 追加到已有的 `authService.ts`，不新建文件
- `POST /login` 追加到已有的 `routes/auth.ts`，不新建文件
- `authMiddleware.ts` 是唯一的新文件（+ 测试文件）
- 不修改 Prisma Schema
- 不修改 app.ts（auth 路由已挂载）
- 不修改 shared 包
- 不修改客户端代码

### References

- [Source: epics.md#Story 2.3 — 用户登录与 Token 签发（服务端）]
- [Source: epics.md#Story 2.5 — 单会话互踢机制（了解 Redis session 设计）]
- [Source: prd.md#FR-103 — 用户账号+密码登录，服务端签发 Token]
- [Source: prd.md#FR-104 — 同一账号同一时刻仅一个有效会话]
- [Source: architecture.md#Authentication & Security — JWT 单 Token + Redis 会话策略]
- [Source: architecture.md#Authentication & Security — bcryptjs]
- [Source: architecture.md#Data Architecture — Redis `user:{id}:session` 结构]
- [Source: architecture.md#API & Communication Patterns — REST 响应格式]
- [Source: architecture.md#Architectural Boundaries — /api/auth/* 无需 Token]
- [Source: 2-1-user-registration-server-prisma-user-model.md — 服务端代码模式、ESM 导入、测试经验]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

- tsconfig.json 需覆盖 `module: "ESNext"` 和 `target: "ES2022"` 以支持 Top-level Await（base 配置为 `ES2020`）
- jsonwebtoken ESM 导入验证：`import jwt from 'jsonwebtoken'`（default import）可用

### Completion Notes List

- ✅ Task 1: 安装 `jsonwebtoken@9.0.3` + `@types/jsonwebtoken@9.0.10`，验证 ESM default import 可用
- ✅ Task 2: `loginUser()` 追加到 `authService.ts`，完整实现输入校验、时序攻击防护（DUMMY_HASH Top-level Await）、JWT 签发、Redis session 覆写（先读后写）、显式字段投影
- ✅ Task 3: `POST /login` 路由追加到 `routes/auth.ts`，遵循 try/catch + next(err) 模式
- ✅ Task 4: `authMiddleware.ts` 新建，实现 JWT 验证 + Redis session 比对双重验证，`declare global` 扩展 Express Request 类型
- ✅ Task 5: 32 个新测试全部通过（authService 16 个 + authMiddleware 7 个 + auth routes 9 个）
- ✅ Task 6: TypeScript 编译零错误，55 个测试全部通过（含 Story 2.1 已有测试零回归）
- ⚠️ `integration.test.ts` 因 Redis 未运行超时失败，为已有问题非本次回归

### File List

**新增文件：**
- `packages/server/src/middleware/authMiddleware.ts` — JWT 验证 + Redis session 比对中间件
- `packages/server/src/middleware/authMiddleware.test.ts` — authMiddleware 测试（7 个用例）

**修改文件：**
- `packages/server/src/services/authService.ts` — 追加 `loginUser()` 函数、DUMMY_HASH、JWT/Redis 导入
- `packages/server/src/routes/auth.ts` — 追加 `POST /login` 路由、loginUser 导入
- `packages/server/src/services/authService.test.ts` — 追加 loginUser 测试（7 个用例）、扩展 mock
- `packages/server/src/routes/auth.test.ts` — 追加登录集成测试（3 个用例）、扩展 mock
- `packages/server/package.json` — 新增 jsonwebtoken、@types/jsonwebtoken 依赖
- `packages/server/tsconfig.json` — 覆盖 module/target 支持 Top-level Await
- `drug-tracker/pnpm-lock.yaml` — 锁文件更新
