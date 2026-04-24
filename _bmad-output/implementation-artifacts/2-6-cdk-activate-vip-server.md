# Story 2.6: CDK 激活 VIP（服务端）

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 免费用户,
I want 输入卡密激活 VIP 权限,
So that 我可以创建房间组织队友一起记药。

## Acceptance Criteria

1. **AC-1: Prisma CdkCode 模型迁移**
   Given 服务端已启动
   When Prisma migrate 执行后
   Then 数据库生成 `cdk_codes` 表，包含 id、code（唯一索引）、type（时长类型）、durationDays、batchId、status（unused/used/revoked）、activatedBy（关联 User）、activatedAt、createdAt 等字段
   And 命名遵循架构规范（Model PascalCase、字段 camelCase、@@map snake_case 复数）

2. **AC-2: CDK 激活成功**
   Given 一个合法的激活请求 `POST /api/auth/activate-cdk`（含 cdkCode，需 JWT 鉴权）
   When CDK 在数据库中存在且状态为 `unused`
   Then 将 CDK 状态标记为 `used`，关联当前用户 ID 和激活时间
   And 用户 `vipExpireAt` 在当前值基础上累加 `durationDays` 天（FR-108：已有 5 天 + 月卡 30 天 = 35 天），若当前非 VIP 或已过期则从 now() 开始计算
   And 用户 `isVip` 设为 true
   And 服务端重新签发包含更新后 `isVip: true` 的新 JWT Token，覆写 Redis session
   And 返回 `{ code: 200, data: { token: "新JWT", isVip: true, vipExpireAt: "..." } }`

3. **AC-3: CDK 无效/已使用错误**
   Given CDK 不存在或状态为 `used` 或 `revoked`
   When 调用激活 API
   Then 分别返回：`CDK_INVALID`（"该卡密不存在或已作废"）、`CDK_USED`（"该卡密已被使用"）
   And 失败计数器 +1（Redis key `ratelimit:cdk:{userId}`）

4. **AC-4: CDK 激活频率锁定**
   Given 同一用户 1 小时内激活失败超过 5 次（FR-107）
   When 再次调用激活 API
   Then 返回 `{ code: 429, error: "CDK_LOCKED", message: "激活尝试过于频繁，请 30 分钟后再试" }`
   And 锁定状态存入 Redis，TTL 30 分钟

5. **AC-5: 安全性**
   Given CDK 验证全链路
   When 审查代码
   Then 所有验证逻辑 100% 在服务端完成（FR-106），客户端不包含任何 CDK 校验规则

## Tasks / Subtasks

- [x] **Task 1: Prisma CdkCode 模型** (AC: #1)
  - [x] 1.1 在 `schema.prisma` 中新增 `CdkCode` model：id、code（@unique）、type、durationDays、batchId、status（@default("unused")）、activatedBy（可选 Int，FK → User）、activatedAt、createdAt
  - [x] 1.2 在 `User` model 中添加反向关系 `activatedCdks CdkCode[]`
  - [x] 1.3 运行 `npx prisma migrate dev --name add-cdk-codes`
  - [x] 1.4 验证生成的迁移 SQL

- [x] **Task 2: 创建 cdkService.ts — CDK 激活核心逻辑** (AC: #2, #3, #4, #5)
  - [x] 2.1 创建 `packages/server/src/services/cdkService.ts`
  - [x] 2.2 实现 `activateCdk(userId: number, cdkCode: string)` 函数
  - [x] 2.3 激活前检查锁定状态：查询 `ratelimit:cdk:lock:{userId}`，存在则直接 429
  - [x] 2.4 查询 CDK，不存在则 `CDK_INVALID`，状态为 `used` 则 `CDK_USED`，状态为 `revoked` 则 `CDK_INVALID`
  - [x] 2.5 激活失败时递增计数器 `ratelimit:cdk:{userId}`（TTL 3600s），超过 CDK_MAX_ATTEMPTS 则设置锁定 key（TTL CDK_LOCK_MINUTES * 60）
  - [x] 2.6 激活成功时使用 `prisma.$transaction` 原子执行：更新 CDK 状态 + 更新用户 VIP
  - [x] 2.7 VIP 到期时间计算：使用毫秒时间戳绝对累加 `new Date(baseDate.getTime() + durationDays * 86400000)`，禁止 `setDate` 跨月/DST 陷阱
  - [x] 2.8 事务成功后重新签发 JWT Token（payload 含更新后的 isVip: true），覆写 Redis session，将新 token 一并返回

- [x] **Task 3: 注册路由** (AC: #2)
  - [x] 3.1 在 `routes/auth.ts` 中添加 `POST /activate-cdk` 路由，应用 `authMiddleware`
  - [x] 3.2 从 `req.user.userId` 取得当前用户 ID，从 `req.body.cdkCode` 取得卡密

- [x] **Task 4: 测试** (AC: #1~#5)
  - [x] 4.1 创建 `services/cdkService.test.ts`：激活成功、CDK 不存在、CDK 已使用、CDK 已作废、VIP 累加、VIP 过期后重新计算、频率锁定
  - [x] 4.2 增强 `routes/auth.test.ts`：activate-cdk 路由集成测试（鉴权拦截、成功激活、错误码）
  - [x] 4.3 验证 Prisma 事务原子性：并发激活同一 CDK 只允许一个成功

## Dev Notes

### 前一个 Story 的关键经验（Story 2.5）

Story 2.5 实现了单会话互踢机制，关键模式参考：

| 经验 | 对本 Story 的影响 |
|------|------------------|
| `config/socketInstance.ts` 解决循环依赖 | 本 Story 无 Socket 操作，不需要此模式 |
| ESM `.js` 后缀强制 | 所有 import 路径必须带 `.js` 后缀 |
| Redis `KEEPTTL` 更新 session | CDK 限流不需要此技巧，使用标准 INCR + TTL |
| authMiddleware Token→Redis 双重验证 | activate-cdk 路由直接复用已有 authMiddleware |

### 已有代码模式（必须遵循）

**1. Prisma schema 命名规范（参考已有 User model）：**
```prisma
model CdkCode {
  id           Int       @id @default(autoincrement())
  code         String    @unique @db.VarChar(32)
  type         String    @db.VarChar(10)       // CdkTimeType: day_1, day_30, day_90
  durationDays Int
  batchId      String    @db.VarChar(36)       // 批次标识（UUID）
  status       String    @default("unused") @db.VarChar(10)  // unused, used, revoked
  activatedBy  Int?
  activatedAt  DateTime?
  createdAt    DateTime  @default(now())

  user         User?     @relation(fields: [activatedBy], references: [id])

  @@map("cdk_codes")
}
```

User model 添加反向关系：
```prisma
model User {
  // ... 已有字段不变
  activatedCdks CdkCode[]   // 新增
  @@map("users")
}
```

**2. cdkService.ts 核心实现：**

```typescript
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, CDK_MAX_ATTEMPTS, CDK_LOCK_MINUTES, TOKEN_EXPIRY_SECONDS } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

export async function activateCdk(
  userId: number,
  cdkCode: string
): Promise<{ token: string; isVip: boolean; vipExpireAt: string }> {
  // 1. 输入校验
  if (!cdkCode || typeof cdkCode !== 'string' || cdkCode.trim().length === 0) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请输入卡密')
  }

  // 2. 检查锁定状态（先查锁，再计数）
  const lockKey = `ratelimit:cdk:lock:${userId}`
  const isLocked = await redisClient.exists(lockKey)
  if (isLocked) {
    throw new AppError(429, ErrorCode.CDK_LOCKED, '激活尝试过于频繁，请 30 分钟后再试')
  }

  // 3. 查询 CDK
  const cdk = await prisma.cdkCode.findUnique({ where: { code: cdkCode.trim() } })

  if (!cdk) {
    await incrementCdkFailure(userId)
    throw new AppError(400, ErrorCode.CDK_INVALID, '该卡密不存在或已作废')
  }

  if (cdk.status === 'revoked') {
    await incrementCdkFailure(userId)
    throw new AppError(400, ErrorCode.CDK_INVALID, '该卡密不存在或已作废')
  }

  if (cdk.status === 'used') {
    await incrementCdkFailure(userId)
    throw new AppError(400, ErrorCode.CDK_USED, '该卡密已被使用')
  }

  // 4. 原子事务：更新 CDK + 更新用户 VIP
  const result = await prisma.$transaction(async (tx) => {
    // 4a. 标记 CDK 为已使用
    await tx.cdkCode.update({
      where: { code: cdkCode.trim() },
      data: {
        status: 'used',
        activatedBy: userId,
        activatedAt: new Date(),
      },
    })

    // 4b. 计算新的 vipExpireAt
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } })
    const now = new Date()
    const baseDate = (user.vipExpireAt && user.vipExpireAt > now)
      ? user.vipExpireAt  // VIP 未过期，从当前到期日累加
      : now               // 非 VIP 或已过期，从现在开始

    // ✅ 使用毫秒时间戳绝对累加（禁止 setDate — 跨月/DST 边界会偏移）
    const newExpireAt = new Date(baseDate.getTime() + cdk.durationDays * 24 * 60 * 60 * 1000)

    // 4c. 更新用户 VIP 状态
    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: { isVip: true, vipExpireAt: newExpireAt },
    })

    return {
      isVip: updatedUser.isVip,
      vipExpireAt: updatedUser.vipExpireAt!.toISOString(),
      username: updatedUser.username,
    }
  })

  // 5. 重新签发 JWT Token（致命：旧 token payload 中 isVip 仍为 false）
  const newToken = jwt.sign(
    { userId, username: result.username, isVip: result.isVip },
    env.JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY_SECONDS }
  )

  // 6. 覆写 Redis session（新 token，保留原 socketId）
  const sessionStr = await redisClient.get(`user:${userId}:session`)
  const oldSession = sessionStr ? JSON.parse(sessionStr) as { socketId: string | null } : { socketId: null }
  await redisClient.set(
    `user:${userId}:session`,
    JSON.stringify({ token: newToken, socketId: oldSession.socketId }),
    'EX',
    TOKEN_EXPIRY_SECONDS
  )

  logger.info('CDK activated', { userId, cdkCode: cdkCode.trim(), vipExpireAt: result.vipExpireAt })

  return { token: newToken, isVip: result.isVip, vipExpireAt: result.vipExpireAt }
}

/** 递增 CDK 失败计数，超限则设置锁定 */
async function incrementCdkFailure(userId: number): Promise<void> {
  const counterKey = `ratelimit:cdk:${userId}`
  const count = await redisClient.incr(counterKey)

  if (count === 1) {
    // 首次失败，设置 1 小时窗口
    await redisClient.expire(counterKey, 3600)
  }

  if (count >= CDK_MAX_ATTEMPTS) {
    const lockKey = `ratelimit:cdk:lock:${userId}`
    await redisClient.set(lockKey, '1', 'EX', CDK_LOCK_MINUTES * 60)
    logger.warn('CDK activation locked', { userId, failCount: count })
  }
}
```

**3. routes/auth.ts 添加路由：**

```typescript
import { authMiddleware } from '../middleware/authMiddleware.js'
import { activateCdk } from '../services/cdkService.js'

router.post('/activate-cdk', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await activateCdk(req.user!.userId, req.body.cdkCode)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})
```

**4. 限流机制设计：**

```
Redis Key 结构：
┌─────────────────────────────┬────────┬──────────────────────────────┐
│ Key                         │ TTL    │ 用途                         │
├─────────────────────────────┼────────┼──────────────────────────────┤
│ ratelimit:cdk:{userId}      │ 3600s  │ 1 小时内失败计数器（INCR）    │
│ ratelimit:cdk:lock:{userId} │ 1800s  │ 锁定标志（超 5 次后设置）     │
└─────────────────────────────┴────────┴──────────────────────────────┘

流程：
请求进入 → 检查 lock key 存在？→ 是 → 429 CDK_LOCKED
                                → 否 → 执行激活逻辑
                                       → 失败 → INCR counter → count >= 5？→ SET lock key
                                       → 成功 → 返回 VIP 状态
```

**5. VIP 到期时间累加逻辑：**

```
场景 A（非 VIP / 已过期）：
  vipExpireAt = null 或 vipExpireAt < now()
  新到期 = now() + durationDays

场景 B（VIP 未过期，续费累加 FR-108）：
  vipExpireAt = 2026-04-01（还剩 15 天）
  激活 30 天月卡
  新到期 = 2026-04-01 + 30 天 = 2026-05-01
```

### 项目路径

```
drug-tracker/packages/
├── server/
│   ├── prisma/
│   │   └── schema.prisma             # 🔧 新增 CdkCode model + User 反向关系
│   └── src/
│       ├── routes/
│       │   └── auth.ts               # 🔧 新增 POST /activate-cdk 路由
│       ├── services/
│       │   ├── cdkService.ts         # 🆕 CDK 激活核心逻辑
│       │   └── cdkService.test.ts    # 🆕 CDK 激活测试
│       ├── middleware/
│       │   └── authMiddleware.ts     # ✅ 已有，直接复用
│       └── config/
│           ├── database.ts           # ✅ 已有（prisma 实例）
│           └── redis.ts              # ✅ 已有（redisClient）
└── shared/src/
    ├── constants/
    │   ├── errorCodes.ts             # ✅ CDK_INVALID/CDK_USED/CDK_LOCKED 已存在
    │   └── limits.ts                 # ✅ CDK_MAX_ATTEMPTS=5/CDK_LOCK_MINUTES=30 已存在
    └── types/
        └── cdk.ts                    # ✅ CdkStatus/CdkTimeType 枚举已存在
```

### API 契约

**请求：**
```
POST /api/auth/activate-cdk
Authorization: Bearer {token}
Content-Type: application/json

{ "cdkCode": "ABCD-1234-EFGH-5678" }
```

**成功响应（200）：**
```json
{
  "code": 200,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...(新签发，isVip=true)",
    "isVip": true,
    "vipExpireAt": "2026-04-16T12:00:00.000Z"
  }
}
```

**CDK 不存在/已作废（400）：**
```json
{ "code": 400, "error": "CDK_INVALID", "message": "该卡密不存在或已作废" }
```

**CDK 已使用（400）：**
```json
{ "code": 400, "error": "CDK_USED", "message": "该卡密已被使用" }
```

**频率锁定（429）：**
```json
{ "code": 429, "error": "CDK_LOCKED", "message": "激活尝试过于频繁，请 30 分钟后再试" }
```

**未登录（401）：**
```json
{ "code": 401, "error": "TOKEN_EXPIRED", "message": "登录已过期，请重新登录" }
```

### 架构约束清单（必须遵守）

1. **Prisma 命名：** Model PascalCase、字段 camelCase、@@map snake_case 复数
2. **事务：** CDK 状态更新 + 用户 VIP 更新必须在 `prisma.$transaction` 内原子执行
3. **错误处理：** 使用 `AppError(httpCode, ErrorCode, message)` 模式
4. **Redis 限流：** 两层 key（计数器 + 锁定标志），不可用单 key 替代
5. **日志：** 使用已有 `logger` 实例，记录激活成功和锁定事件
6. **TypeScript 严格模式：** 禁止 `any`
7. **测试共置：** `cdkService.test.ts` 与 `cdkService.ts` 同目录

### 反模式（禁止）

- ❌ 在客户端执行任何 CDK 校验逻辑（FR-106：全部服务端完成）
- ❌ CDK 查询和用户更新不加事务（并发激活同一 CDK 可能导致双重使用）
- ❌ 使用 `findFirst` 替代 `findUnique` 查 CDK（code 有唯一索引，必须 findUnique）
- ❌ VIP 到期时间计算忽略累加场景（已有 VIP 必须从 vipExpireAt 累加而非从 now() 重置）
- ❌ 在 Prisma schema 中使用 Prisma enum（项目约定用 string + 应用层验证）
- ❌ 把 CDK 激活限流做成中间件（与注册不同，CDK 限流基于 userId 且需要在业务失败后才计数，不适合中间件前置拦截。锁定检查可以提前，但计数必须在业务逻辑失败后执行）
- ❌ import 本地模块时漏掉 `.js` 后缀（项目启用 ESM `"type": "module"`，漏掉后缀直接崩溃）
- ❌ CDK 激活成功后不重签 JWT Token（旧 token payload 中 `isVip: false` 是陈旧数据，后续 authMiddleware 虽查 Redis 但 Socket 认证和其他中间件可能直接读 JWT payload，导致权限不同步）
- ❌ 使用 `setDate(getDate() + durationDays)` 计算到期时间（跨月/DST 边界时间偏移陷阱，必须用毫秒时间戳绝对累加 `baseDate.getTime() + days * 86400000`）

### SM 审查补丁（MUST READ — 优先级最高）

**补丁 1：CDK 限流的锁定检查 vs 计数的拆分（致命级）**

锁定检查（exists lock key）**必须在业务逻辑之前**（省 DB 查询），但失败计数（INCR counter）**必须在业务逻辑失败之后**（只计真正的失败）。绝不能把计数也放在前面——那样每次请求都会计数，无论成功失败。

```
✅ 正确顺序：检查锁 → 查 DB → 失败 → 计数 → 超限 → 设锁
❌ 错误顺序：检查锁 → 计数 → 查 DB → 失败（计数包含了成功请求）
```

**补丁 2：Prisma $transaction 中的竞态条件（防御级）**

`prisma.$transaction` 使用的是交互式事务（Interactive Transaction），MySQL InnoDB 的默认隔离级别是 `REPEATABLE READ`。在极端并发下，两个事务可能同时读到 CDK status='unused' 然后都尝试更新。Prisma 的 `@unique` 约束不能防止这种情况（code 唯一但 status 不唯一）。

**解决方案：** 在事务内部用 `WHERE` 条件做乐观更新，检查 `updateCount`：

```typescript
const updated = await tx.cdkCode.updateMany({
  where: { code: cdkCode.trim(), status: 'unused' },  // 乐观锁：仅 unused 才更新
  data: { status: 'used', activatedBy: userId, activatedAt: new Date() },
})

if (updated.count === 0) {
  // 并发冲突：另一事务已先激活
  throw new AppError(400, ErrorCode.CDK_USED, '该卡密已被使用')
}
```

这比先 `findUnique` 再 `update` 更安全，因为 `updateMany` 的 WHERE 条件在数据库层面保证原子性。

**补丁 3：JWT Payload 数据陈旧导致权限不同步（致命级）**

免费用户激活 CDK 成功后，数据库 `isVip=true`，但手中的旧 JWT Token payload 仍为 `isVip: false`。后续 Socket 认证或其他中间件若直接读 JWT payload（不查 Redis），会判定为免费用户拒绝服务。

**解决方案：** 激活成功后**必须重新签发 JWT Token**（payload 含 `isVip: true`），覆写 Redis session，并将新 token 返回给前端。前端收到后覆盖 auth Store 和 Electron 本地存储。

**补丁 4：`setDate` 跨月/DST 日期偏移陷阱（防御级）**

`new Date().setDate(getDate() + 30)` 在跨月边界（如 1 月 31 日 + 30 天）或 DST 切换时可能产生 1 天偏移。

**解决方案：** 使用毫秒时间戳绝对累加：
```typescript
// ✅ 绝对安全
const newExpireAt = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000)

// ❌ 跨月/DST 陷阱
newExpireAt.setDate(newExpireAt.getDate() + durationDays)
```

### 依赖情况

**无需安装新依赖。** 所有需要的库已存在：
- `prisma` / `@prisma/client` — ORM（需运行 migrate）
- `ioredis` — Redis 客户端
- `jsonwebtoken` — JWT 验证（authMiddleware 已有）
- shared 包已有 `ErrorCode.CDK_*` 和 `CDK_MAX_ATTEMPTS` / `CDK_LOCK_MINUTES` 常量

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **2.7（CDK 界面 - 客户端）** | 调用 `POST /api/auth/activate-cdk`，展示返回的 isVip/vipExpireAt |
| **7.2（CDK 批量生成 - 管理后台）** | 使用同一 `CdkCode` model，批量插入 CDK 记录 |
| **7.3（CDK 管理查询 - 管理后台）** | 查询/导出/批量作废 CDK 记录 |

### Project Structure Notes

- `cdkService.ts` 放在 `services/` 目录，与 `authService.ts`、`captchaService.ts` 并列
- CDK 路由加在 `routes/auth.ts` 中（与注册/登录同属鉴权模块），不新建路由文件
- Prisma schema 在已有文件基础上新增 model，不新建 schema 文件
- 不修改客户端代码
- 不修改 shared 包（ErrorCode、limits、types 已在 Story 1.6 中预定义完毕）

### References

- [Source: epics.md#Story 2.6 — CDK 激活 VIP（服务端）]
- [Source: epics.md#Story 2.3 — 登录 API（authMiddleware 复用）]
- [Source: architecture.md#Authentication & Security — JWT Token 策略]
- [Source: prd.md#FR-106 — CDK 验证逻辑全部服务端完成]
- [Source: prd.md#FR-107 — CDK 激活 5 次失败锁定 30 分钟]
- [Source: prd.md#FR-108 — VIP 到期时间累加]
- [Source: shared/constants/errorCodes.ts — CDK_INVALID/CDK_USED/CDK_LOCKED 已定义]
- [Source: shared/constants/limits.ts — CDK_MAX_ATTEMPTS=5/CDK_LOCK_MINUTES=30 已定义]
- [Source: shared/types/cdk.ts — CdkStatus/CdkTimeType 枚举已定义]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

无异常。Prisma migrate、测试套件均一次通过。

### Completion Notes List

- ✅ Task 1: Prisma CdkCode model 创建完成，migration `20260317104510_add_cdk_codes` 生成并应用，SQL 含 cdk_codes 表 + FK 约束
- ✅ Task 2: cdkService.ts 实现完整 CDK 激活逻辑：输入校验、锁定检查、CDK 查询（findUnique）、乐观锁事务更新（updateMany WHERE status='unused'）、VIP 毫秒时间戳累加、JWT 重签、Redis session 覆写
- ✅ Task 3: POST /activate-cdk 路由注册于 routes/auth.ts，应用 authMiddleware，提取 req.user.userId 和 req.body.cdkCode
- ✅ Task 4: 18 个新测试用例通过 — cdkService.test.ts（13 个单元测试覆盖激活成功/累加/锁定/竞态/校验）+ auth.test.ts（5 个路由集成测试覆盖鉴权拦截/成功/错误码）
- 全部 129 个测试通过（server 84 + shared 45），0 回归

### Change Log

- 2026-03-17: Story 2.6 CDK 激活 VIP（服务端）实现完成 — 新增 CdkCode Prisma model、cdkService.ts 核心激活逻辑、activate-cdk 路由、完整单元测试和集成测试

### File List

- `packages/server/prisma/schema.prisma` — 修改：新增 CdkCode model + User 反向关系 activatedCdks
- `packages/server/prisma/migrations/20260317104510_add_cdk_codes/migration.sql` — 新增：迁移 SQL
- `packages/server/src/services/cdkService.ts` — 新增：CDK 激活核心逻辑
- `packages/server/src/services/cdkService.test.ts` — 新增：CDK 激活单元测试（13 cases）
- `packages/server/src/routes/auth.ts` — 修改：新增 POST /activate-cdk 路由
- `packages/server/src/routes/auth.test.ts` — 修改：新增 activate-cdk 路由集成测试（5 cases）
