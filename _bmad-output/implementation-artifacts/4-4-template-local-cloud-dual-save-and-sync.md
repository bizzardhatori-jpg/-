# Story 4.4: 模板本地/云端双轨保存与同步

Status: review

<!-- 前置依赖：Story 4.3（默认万金油模板与自定义显隐）必须先完成，本 Story 依赖其创建的 configStore.currentTemplate 状态和 updateTemplate action。 -->

## Story

As a 玩家,
I want 我的药品模板配置被可靠地保存下来，VIP 换设备时自动同步,
So that 免费用户不丢失本地配置，VIP 用户跨设备无缝切换。

## Acceptance Criteria

1. **AC-1: 免费用户本地持久化**
   Given 当前用户为免费用户
   When 用户在 DrugTemplateEditor 中点击"保存"
   Then 模板数据序列化为 JSON 存入 `localStorage`（key: `drug_template`）
   And 下次启动应用时自动从 `localStorage` 加载恢复到 `configStore.currentTemplate`

2. **AC-2: VIP 用户双轨保存（本地 + 云端）**
   Given 当前用户为 VIP
   When 用户保存自定义模板
   Then 模板数据通过 `PUT /api/users/drug-template` 上传至云端（需 JWT 鉴权 + VIP 校验）
   And 同时保存一份到 `localStorage` 作为本地缓存
   And 云端保存失败时模板仍保留在 localStorage 不丢失，Toast 提示用户"云端同步失败，配置已暂存在本机"，下次保存时自动重试

3. **AC-3: VIP 登录时云端模板拉取**
   Given VIP 用户登录成功
   When 客户端初始化加载模板
   Then 调用 `GET /api/users/drug-template` 拉取云端模板
   And 云端有模板 → 以云端为准覆盖本地缓存并应用到 `configStore.currentTemplate`
   And 云端无模板（返回 null） → 使用本地缓存模板，若本地也无则使用默认万金油配置

4. **AC-4: 免费用户激活 CDK 升级 VIP 后自动迁移**
   Given 免费用户激活 CDK 首次成为 VIP（云端模板为空）
   When VIP 状态变更后客户端检测到身份升级
   Then 检查 `localStorage` 是否有已保存的模板
   And 若本地有模板，自动执行一次 `PUT /api/users/drug-template` 将本地模板上传至云端
   And 若本地无模板，不执行任何操作

5. **AC-5: 服务端模板存储 API**
   Given 服务端接收模板请求
   When `PUT /api/users/drug-template` 接收合法的模板 JSON
   Then 将模板数据存入 User 记录的 `drugTemplate` 字段（Prisma `Json?` 类型）
   And 仅 VIP 用户可访问此端点，非 VIP 返回 `{ code: 403, error: "VIP_REQUIRED" }`
   When `GET /api/users/drug-template` 请求
   Then 返回 `{ code: 200, data: { template: DrugTemplate | null } }`

## Tasks / Subtasks

- [x] **Task 1: Prisma User 模型新增 drugTemplate 字段** (AC: #5)
  - [x] 1.1 在 `packages/server/prisma/schema.prisma` 的 User 模型中新增 `drugTemplate Json?`（可空 JSON 字段，默认 null 表示无自定义模板）
  - [x] 1.2 执行 `npx prisma migrate dev --name add_drug_template`（生成迁移文件并同步物理表结构），**然后**执行 `npx prisma generate` 重新生成 Prisma Client 类型。若本地无数据库连接，可用 `npx prisma db push` 热更新物理表。**注意：`prisma generate` 只更新 TS 类型定义，不会修改 MySQL 物理表——必须先 migrate 或 db push！**

- [x] **Task 2: 创建服务端 routes/users.ts** (AC: #5)
  - [x] 2.1 创建 `packages/server/src/routes/users.ts`
  - [x] 2.2 实现 `GET /drug-template`：authMiddleware → VIP 校验 → **先查 Redis 缓存**（key: `user:{userId}:prefs`，TTL 7 天）→ 缓存未命中再查 MySQL → 回写 Redis → 返回
  - [x] 2.3 实现 `PUT /drug-template`：authMiddleware → VIP 校验 → 校验请求体结构 → 写入 User.drugTemplate → **同步刷新 Redis 缓存** → 返回
  - [x] 2.4 VIP 校验：若 `req.user!.isVip === false`，抛出 `AppError(403, ErrorCode.VIP_REQUIRED, '...')`
  - [x] 2.5 请求体校验：验证 `drugs` 为 `string[]` 且 `targets` 为 `string[]`，长度合理（drugs ≤ 20, targets ≤ 10）

- [x] **Task 3: 注册 users 路由到 app.ts** (AC: #5)
  - [x] 3.1 在 `packages/server/src/app.ts` 中导入 `usersRouter` 并挂载到 `/api/users`

- [x] **Task 4: 升级 configStore 模板持久化** (AC: #1, #2, #3)
  - [x] 4.1 修改 `configStore.updateTemplate()` → 保存后立即写入 `localStorage`（key: `drug_template`）
  - [x] 4.2 新增 `saveTemplateToCloud()` 方法：VIP 时调用 `apiClient.put('/api/users/drug-template', template)`，失败时通过 `useToast()` 提示用户"云端同步失败，配置已暂存在本机"
  - [x] 4.3 修改 `updateTemplate()` → 保存后若 `authStore.isVip === true`，静默调用 `saveTemplateToCloud()`（不阻塞 UI）
  - [x] 4.4 新增 `loadTemplate()` 方法：从 `localStorage` 加载模板，若存在则应用到 `currentTemplate`，若不存在则保持 DEFAULT_TEMPLATE
  - [x] 4.5 新增 `fetchCloudTemplate()` 方法：VIP 时调用 `apiClient.get('/api/users/drug-template')`，云端有数据则覆盖 currentTemplate + localStorage，静默 catch
  - [x] 4.6 Store 初始化时调用 `loadTemplate()` 从 localStorage 恢复

- [x] **Task 5: VIP 登录时云端模板拉取** (AC: #3)
  - [x] 5.1 在 `LobbyPage.vue` 的 `onMounted` 中（已有 `fetchDictionary()` 调用处），追加：若 `authStore.isVip` 则调用 `configStore.fetchCloudTemplate()`
  - [x] 5.2 `fetchCloudTemplate()` 内部实现优先级：云端有 → 用云端；云端无 → 保持本地/默认

- [x] **Task 6: 免费转 VIP 自动迁移** (AC: #4)
  - [x] 6.1 在 `configStore` 中新增 `migrateTemplateToCloud()` 方法：读取 localStorage 模板，若存在则 PUT 到云端
  - [x] 6.2 在 `authStore.activateCdk()` 成功后（`isVip` 变为 true 时），调用 `configStore.migrateTemplateToCloud()`
  - [x] 6.3 迁移失败时静默处理，下次保存时自然重试

- [x] **Task 7: 测试** (AC: #1-5)
  - [x] 7.1 服务端 `users.test.ts`：GET/PUT /drug-template VIP 成功、非 VIP 返回 403、无模板返回 null
  - [x] 7.2 客户端 `configStore.test.ts`：updateTemplate 写入 localStorage、loadTemplate 恢复数据、ensureFallback 优先级链
  - [x] 7.3 客户端：fetchCloudTemplate 云端有数据覆盖本地、云端无数据保持本地
  - [x] 7.4 客户端：migrateTemplateToCloud 本地有模板时上传、无模板时不调用 API

## Dev Notes

### 关键架构对齐

**共享类型（已存在，直接导入）：**
```typescript
// packages/shared/src/types/drug.ts
export interface DrugTemplate {
  templateId?: string
  drugs: string[]    // drugKey 列表
  targets: string[]  // 目标称呼列表
}
```

**架构决策（architecture.md 补充决策 2）：**
- 新增 REST 端点：`GET /api/users/drug-template`（拉取）+ `PUT /api/users/drug-template`（保存）
- 归入 `server/src/routes/` 新建 `users.ts`
- 仅 VIP 用户可访问（authMiddleware + VIP 校验）

**authMiddleware 已挂载的 req.user 结构：**
```typescript
// packages/server/src/middleware/authMiddleware.ts:52-56
req.user = {
  userId: number,    // 用户 ID（查询 User 表用）
  username: string,
  isVip: boolean,    // ← VIP 校验直接用这个
}
```

**错误码（已存在）：**
- `ErrorCode.VIP_REQUIRED` — `packages/shared/src/constants/errorCodes.ts` 中已定义

**Prisma JSON 字段类型：**
MySQL 的 JSON 列通过 Prisma `Json?` 类型映射。nullable 表示"无自定义模板"。Prisma 读取时返回 `unknown` 类型，需要手动断言为 `DrugTemplate`。

### 🚨 SM 强制执行补丁（防灾指南）

**补丁 1：Prisma User 模型变更（精确位置）**
在 `packages/server/prisma/schema.prisma` 的 User 模型中，紧接 `vipExpireAt` 之后添加：
```prisma
model User {
  id            Int       @id @default(autoincrement())
  username      String    @unique @db.VarChar(20)
  passwordHash  String    @db.VarChar(72)
  isVip         Boolean   @default(false)
  vipExpireAt   DateTime?
  drugTemplate  Json?                          // ← 新增：VIP 云端模板存储
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  activatedCdks CdkCode[]

  @@map("users")
}
```
- 使用 `Json?`（可空），`null` 表示用户从未自定义模板
- **禁止**使用 `String` 类型手动 `JSON.stringify/parse`——Prisma 的 `Json` 类型自动处理序列化

**补丁 2：routes/users.ts 完整骨架（核心防灾 — 含 Redis 缓存防击穿）**
VIP 模板端点与 4.1 的字典端点一样面临高并发风险（VIP 玩家进大厅/掉线重连都会触发 GET）。**必须**加入用户维度的 Redis 缓存层，禁止裸查 MySQL。
```typescript
import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { authMiddleware } from '../middleware/authMiddleware.js'
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

const router = Router()

const PREFS_TTL = 7 * 24 * 3600  // 7 天

// GET /drug-template — 拉取云端模板（Cache-Aside 模式）
router.get('/drug-template', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user!.isVip) {
      throw new AppError(403, ErrorCode.VIP_REQUIRED, '仅 VIP 用户可使用云端模板同步')
    }

    const userId = req.user!.userId
    const cacheKey = `user:${userId}:prefs`

    // 1. 尝试读 Redis 缓存
    const cached = await redisClient.get(cacheKey)
    if (cached) {
      return res.json({ code: 200, data: { template: JSON.parse(cached) } })
    }

    // 2. 缓存未命中 → 穿透查 MySQL
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { drugTemplate: true },
    })

    // 3. 回写 Redis（仅当有数据时缓存）
    if (user?.drugTemplate) {
      await redisClient.set(cacheKey, JSON.stringify(user.drugTemplate), 'EX', PREFS_TTL)
    }

    // drugTemplate 为 null 表示用户从未自定义
    res.json({ code: 200, data: { template: user?.drugTemplate ?? null } })
  } catch (err) {
    next(err)
  }
})

// PUT /drug-template — 保存模板到云端（双写 MySQL + Redis）
router.put('/drug-template', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user!.isVip) {
      throw new AppError(403, ErrorCode.VIP_REQUIRED, '仅 VIP 用户可使用云端模板同步')
    }

    const { drugs, targets } = req.body

    // 基础校验：防止注入垃圾 JSON
    if (!Array.isArray(drugs) || !Array.isArray(targets)) {
      throw new AppError(400, ErrorCode.VALIDATION_ERROR, '模板格式无效')
    }
    if (drugs.length > 20 || targets.length > 10) {
      throw new AppError(400, ErrorCode.VALIDATION_ERROR, '模板数据超出合理范围')
    }
    if (!drugs.every((d: unknown) => typeof d === 'string') ||
        !targets.every((t: unknown) => typeof t === 'string')) {
      throw new AppError(400, ErrorCode.VALIDATION_ERROR, '模板字段必须为字符串数组')
    }

    const templateData = { drugs, targets }

    // 双写：MySQL + Redis
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { drugTemplate: templateData },
    })
    // 🚨 强制同步刷新 Redis 缓存
    await redisClient.set(`user:${req.user!.userId}:prefs`, JSON.stringify(templateData), 'EX', PREFS_TTL)

    logger.info('Drug template saved', { userId: req.user!.userId })
    res.json({ code: 200, data: { message: '模板已保存' } })
  } catch (err) {
    next(err)
  }
})

export default router
```

**关键点：**
- 导入路径使用 `.js` 后缀（ESM 规范，项目惯例）
- `prisma` 从 `../config/database.js` 导入（**禁止** `new PrismaClient()`）
- `redisClient` 从 `../config/redis.js` 导入（与 Story 4.1 字典缓存同源）
- **GET 使用 Cache-Aside 模式**：先读 Redis → 未命中才查 MySQL → 回写 Redis（TTL 7 天）
- **PUT 使用双写模式**：写 MySQL + 同步刷新 Redis，确保下次 GET 立即命中新数据
- Redis key 格式 `user:{userId}:prefs`，与现有的 `user:{userId}:session` 命名风格一致
- VIP 校验使用 `req.user!.isVip`（authMiddleware 已验证 JWT）
- 请求体校验：验证 `drugs` 和 `targets` 为 `string[]`，防止任意 JSON 注入
- `AppError` 和 `ErrorCode` 遵循项目错误处理模式

**补丁 3：app.ts 路由注册（精确位置）**
```typescript
// 在 app.ts 的路由导入区域追加：
import usersRouter from './routes/users.js'

// 在路由注册区域（app.use('/api/admin/drugs', ...) 之后）追加：
app.use('/api/users', usersRouter)
```

**补丁 4：VALIDATION_ERROR 错误码检查**
PUT 端点需要 `VALIDATION_ERROR` 错误码。检查 `packages/shared/src/constants/errorCodes.ts` 中是否已有此错误码。若不存在，需新增：
```typescript
VALIDATION_ERROR = 'VALIDATION_ERROR',
```
**但优先检查现有错误码**——如果已有通用校验错误码（如 `INVALID_INPUT`），直接复用，不要重复定义。

**补丁 5：configStore 模板持久化逻辑（核心防灾）**
Story 4.3 的 `updateTemplate()` 仅更新内存。本 Story 需要扩展为：

```typescript
// packages/client/src/renderer/src/stores/config.ts — 新增/修改的方法

const TEMPLATE_STORAGE_KEY = 'drug_template'

// 修改 updateTemplate：写内存 + 写 localStorage + 可选写云端
function updateTemplate(newTemplate: DrugTemplate): void {
  currentTemplate.value = { ...newTemplate }

  // 持久化到 localStorage
  localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(newTemplate))

  // VIP 用户静默同步到云端（不阻塞 UI）
  const authStore = useAuthStore()
  if (authStore.isVip) {
    saveTemplateToCloud(newTemplate)
  }
}

// 云端保存（乐观更新：不阻塞 UI，但失败时必须 Toast 通知用户降级状态）
async function saveTemplateToCloud(template: DrugTemplate): Promise<void> {
  try {
    await apiClient.put('/api/users/drug-template', {
      drugs: template.drugs,
      targets: template.targets,
    })
  } catch {
    // 🚨 必须通知用户——否则用户以为云端已同步，换设备后发现配置丢失会投诉
    const toast = useToast()
    toast.error('云端同步失败，配置已暂存在本机')
  }
}

// 应用启动时从 localStorage 恢复模板
function loadTemplate(): void {
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DrugTemplate
      if (Array.isArray(parsed.drugs) && Array.isArray(parsed.targets)) {
        currentTemplate.value = parsed
      }
    }
  } catch {
    // JSON 解析失败，保持 DEFAULT_TEMPLATE
  }
}

// VIP 登录时拉取云端模板
async function fetchCloudTemplate(): Promise<void> {
  try {
    const res = await apiClient.get('/api/users/drug-template')
    const template = res.data.data.template
    if (template && Array.isArray(template.drugs) && Array.isArray(template.targets)) {
      // 云端有数据 → 覆盖本地
      currentTemplate.value = template
      localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(template))
    }
    // 云端无数据（null）→ 保持当前本地模板/默认模板，不做任何操作
  } catch {
    // 静默——拉取失败保持本地数据
  }
}

// 免费转 VIP 时自动迁移本地模板到云端
async function migrateTemplateToCloud(): Promise<void> {
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DrugTemplate
      if (Array.isArray(parsed.drugs) && Array.isArray(parsed.targets)) {
        await saveTemplateToCloud(parsed)
      }
    }
  } catch {
    // 静默——迁移失败不影响正常使用
  }
}
```

**关键设计决策：**
- `updateTemplate()` 是同步的（内存 + localStorage），云端保存是 fire-and-forget
- **云端保存失败时必须 Toast 通知用户**（"云端同步失败，配置已暂存在本机"），不能完全静默——用户需要知道自己的配置尚未上云，否则换设备后会以为是 Bug
- `fetchCloudTemplate()` 仅在 VIP 登录后的大厅页调用一次
- `migrateTemplateToCloud()` 仅在 CDK 激活成功后调用一次

**补丁 6：Store 初始化时恢复模板**
configStore 的 setup 函数中，在 `drugDictionary` 初始化之后，调用 `loadTemplate()` 从 localStorage 恢复模板：
```typescript
export const useConfigStore = defineStore('config', () => {
  // ... existing state ...
  const currentTemplate = ref<DrugTemplate>({ ...DEFAULT_TEMPLATE })

  // 启动时恢复：localStorage → currentTemplate
  loadTemplate()

  // ... methods ...
  return { /* ... */ }
})
```
**注意：** `loadTemplate()` 在 Store 定义时同步调用，因为 localStorage 是同步 API，不会阻塞。

**补丁 7：VIP 升级迁移触发点（精确代码位置）**
迁移逻辑的触发点在 `authStore.activateCdk()` 成功之后。**不要**使用 Vue `watch` 监听 `isVip` 变化——因为 `watch` 会在页面刷新后重新触发（VIP 从 storage 恢复时 `isVip` 也会变为 true），导致每次启动都重复迁移。

正确做法是在 `activateCdk()` 的 `.then()` 链中精确触发：
```typescript
// packages/client/src/renderer/src/stores/auth.ts — activateCdk 方法末尾追加
async function activateCdk(cdkCode: string): Promise<void> {
  const response = await apiClient.post<ApiResponse<ActivateCdkResponseData>>(
    '/api/auth/activate-cdk',
    { cdkCode }
  )
  const data = response.data.data

  // 原有逻辑：更新 token 和 user
  token.value = data.token
  if (user.value) {
    user.value = { ...user.value, isVip: data.isVip, vipExpireAt: data.vipExpireAt }
  }
  await saveToStorage()

  // ← 新增：免费转 VIP 自动迁移本地模板到云端
  if (data.isVip) {
    const configStore = useConfigStore()
    configStore.migrateTemplateToCloud()  // fire-and-forget，不 await
  }
}
```

**补丁 8：LobbyPage.vue 云端模板拉取触发点 + 并发安全说明**
在 `LobbyPage.vue` 的 `onMounted` 中，Story 4.2 已添加 `configStore.fetchDictionary()` 调用。在其之后追加 VIP 模板拉取：
```typescript
// packages/client/src/renderer/src/features/room/LobbyPage.vue — onMounted
onMounted(() => {
  // Story 4.2 已有：静默拉取字典
  configStore.fetchDictionary()

  // Story 4.4 新增：VIP 用户拉取云端模板
  if (authStore.isVip) {
    configStore.fetchCloudTemplate()  // fire-and-forget
  }
})
```

**并发安全说明（时序护栏）：**
`fetchDictionary()` 和 `fetchCloudTemplate()` 并行发送是**完全安全的**，不需要写丑陋的 `await` 串行。原因：
- 模板的列渲染依赖字典数据（GridHeader 的交集过滤需要 `drugDictionary`）
- 但即使模板先拉取回来、字典尚未就绪，Story 4.3 在 `GridHeader.vue` 中写的 TS 类型守卫（`dictionary.find(d => d.key === key)` + `filter((drug): drug is DrugConfig => drug !== undefined)`）已经能安全地屏蔽 `undefined`，不会报错
- 当字典随后拉取完毕，Vue 的 Computed 响应式会自动重算 `activeDrugColumns`，界面自动更新
- 因此两个请求可以放心大胆地并发，无需等待

**补丁 9：localStorage key 命名规范**
项目中 localStorage key 的已有惯例：
- `drug_dictionary` — 字典缓存（Story 4.2）
- `drug_template` — 模板缓存（本 Story，**必须**与 Story 4.2 风格一致，使用 snake_case）

**禁止**使用 `drugTemplate`、`template`、`user_template` 等其他命名。

**补丁 10：Prisma Json 类型读取需要类型断言**
Prisma 的 `Json` 类型在 TypeScript 中映射为 `JsonValue`（即 `string | number | boolean | null | JsonObject | JsonArray`），不是 `DrugTemplate`。读取时需要手动断言：
```typescript
// 服务端读取
const user = await prisma.user.findUnique({
  where: { id: userId },
  select: { drugTemplate: true },
})
// user.drugTemplate 类型是 Prisma.JsonValue | null
// 直接返回给客户端，客户端自行断言
res.json({ code: 200, data: { template: user?.drugTemplate ?? null } })

// 客户端读取响应
const template = res.data.data.template as DrugTemplate | null
```
**不要**在服务端做 `as DrugTemplate` 断言后再二次序列化——直接透传 JSON 即可。

**补丁 11：useAuthStore 循环依赖防范**
`configStore` 中调用 `useAuthStore()` 检查 VIP 状态时，**必须**在函数内部调用（惰性获取），**禁止**在 Store 顶层调用：
```typescript
// ✅ 正确：在 action/方法内部获取
function updateTemplate(newTemplate: DrugTemplate): void {
  currentTemplate.value = { ...newTemplate }
  localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(newTemplate))

  const authStore = useAuthStore()  // ← 在函数内部惰性获取
  if (authStore.isVip) {
    saveTemplateToCloud(newTemplate)
  }
}

// ❌ 错误：在 Store 顶层获取（可能导致循环依赖）
export const useConfigStore = defineStore('config', () => {
  const authStore = useAuthStore()  // ← 禁止！Store 初始化顺序不确定
  // ...
})
```

### 遗留基础复用对照表

| 复用对象 | 来源 | 用途 |
|---------|------|------|
| `DrugTemplate` | `@drug-tracker/shared` (`types/drug.ts`) | 模板类型（drugs/targets） |
| `ErrorCode.VIP_REQUIRED` | `@drug-tracker/shared` (`constants/errorCodes.ts`) | VIP 权限不足错误码 |
| `authMiddleware` | `packages/server/src/middleware/authMiddleware.ts` | JWT 验证 + req.user 挂载 |
| `AppError` | `packages/server/src/middleware/errorHandler.ts` | 服务端统一错误抛出 |
| `prisma` | `packages/server/src/config/database.ts` | Prisma 客户端实例 |
| `redisClient` | `packages/server/src/config/redis.ts` | Redis 客户端（模板缓存读写，与 Story 4.1 字典缓存同源） |
| `logger` | `packages/server/src/config/logger.ts` | Winston 日志 |
| `apiClient` | `@/shared/composables/useApi` | 客户端 HTTP 请求（自动 Bearer token 注入） |
| `useToast` | `@/shared/composables/useToast` | 客户端 Toast 通知（云端同步失败时提示用户） |
| `useAuthStore` | `@/stores/auth` | VIP 状态检查 + CDK 激活触发点 |
| `useConfigStore` | `@/stores/config` | 模板状态管理（Story 4.3 已添加 currentTemplate） |
| `localStorage` | 浏览器原生 API（Electron renderer 可用） | 模板本地缓存 |

### 现有文件状态速查

| 文件 | 当前状态 | 本 Story 操作 |
|-----|---------|-------------|
| `packages/server/prisma/schema.prisma` | User 模型无 drugTemplate 字段 | 新增 `drugTemplate Json?` 字段 |
| `packages/server/src/routes/users.ts` | 不存在 | **新建**，GET/PUT /drug-template + Redis Cache-Aside |
| `packages/server/src/app.ts` | 5 条路由（health/auth/rooms/drugs/admin-drugs） | 新增 `usersRouter` 挂载 |
| `packages/client/src/renderer/src/stores/config.ts` | Story 4.3 已有 currentTemplate + updateTemplate | 扩展 updateTemplate（持久化）+ 新增 loadTemplate / fetchCloudTemplate / saveTemplateToCloud / migrateTemplateToCloud |
| `packages/client/src/renderer/src/stores/auth.ts` | activateCdk 方法已完整 | 末尾追加 configStore.migrateTemplateToCloud() 调用 |
| `packages/client/src/renderer/src/features/room/LobbyPage.vue` | onMounted 有 fetchDictionary() | 追加 VIP 条件的 fetchCloudTemplate() 调用 |
| `packages/shared/src/constants/errorCodes.ts` | 已有 VIP_REQUIRED | 可能需新增 VALIDATION_ERROR（检查是否已存在） |

### Project Structure Notes

- `routes/users.ts` 放在 `packages/server/src/routes/` 下，与 `auth.ts`、`drugs.ts`、`rooms.ts` 同级，符合架构文档的路由组织规范
- 架构文档还规划了 `features/settings/useTemplate.ts` composable。本 Story 的持久化逻辑全部放在 configStore 中（与 drugDictionary 的 localStorage 持久化模式一致）。`useTemplate.ts` 可在后续 Story 需要更复杂的模板管理逻辑时创建，本 Story 不创建以避免过度抽象
- 模板 API 挂载路径 `/api/users/drug-template` 为 User 资源的子路由，语义清晰

### References

- [Source: _bmad-output/planning-artifacts/epics.md:890-928 — Story 4.4 源 AC 定义]
- [Source: _bmad-output/planning-artifacts/architecture.md:748-752 — 补充决策 2: VIP 云端模板同步端点]
- [Source: packages/server/prisma/schema.prisma:19-30 — 现有 User 模型（无 drugTemplate）]
- [Source: packages/server/src/middleware/authMiddleware.ts:52-56 — req.user 结构含 isVip]
- [Source: packages/server/src/app.ts:43-47 — 现有路由注册]
- [Source: packages/shared/src/types/drug.ts:17-21 — DrugTemplate 接口定义]
- [Source: packages/shared/src/constants/errorCodes.ts — VIP_REQUIRED 已存在]
- [Source: packages/client/src/renderer/src/stores/auth.ts:98-111 — activateCdk 方法（迁移触发点）]
- [Source: packages/client/src/renderer/src/shared/composables/useApi.ts — apiClient 配置]
- [Source: packages/server/src/config/redis.ts — redisClient 导出（模板缓存 + 字典缓存同源）]
- [Source: _bmad-output/implementation-artifacts/4-1-drug-dictionary-admin-config-and-api.md — Cache-Aside 模式参考]
- [Source: _bmad-output/implementation-artifacts/4-3-default-template-and-custom-visibility.md — 前置 Story configStore 扩展 + GridHeader 交集过滤安全保证]
- [Source: _bmad-output/implementation-artifacts/4-2-client-dictionary-fetch-and-local-cache.md — localStorage 持久化模式参考]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- Task 1.2: `prisma migrate dev` 失败（本地无 MySQL），手动创建迁移 SQL 文件 + `prisma generate` 成功更新 TS 类型
- Task 6.2: 使用动态 `await import('@/stores/config')` 避免 auth.ts ↔ config.ts 循环导入

### Completion Notes List

- ✅ Task 1: Prisma User 模型新增 `drugTemplate Json?` 字段，迁移文件 `20260319000000_add_drug_template` 已创建，Prisma Client 已重新生成
- ✅ Task 2: `routes/users.ts` 已创建 — GET/PUT /drug-template，含 Redis Cache-Aside (7天TTL)、VIP 校验、请求体结构校验
- ✅ Task 3: `usersRouter` 已注册到 app.ts `/api/users` 路径
- ✅ Task 4: configStore 模板持久化全面升级 — updateTemplate 写 localStorage + VIP 云端同步，新增 loadTemplate/saveTemplateToCloud/fetchCloudTemplate/migrateTemplateToCloud，Store 初始化时自动从 localStorage 恢复
- ✅ Task 5: LobbyPage.vue onMounted 追加 VIP 云端模板拉取（fire-and-forget，与 fetchDictionary 并发安全）
- ✅ Task 6: authStore.activateCdk() 成功后自动迁移本地模板到云端（动态导入避免循环依赖）
- ✅ Task 7: 服务端 users.test.ts 10 个测试全通过，客户端 config.test.ts 39 个测试全通过（含 17 个新增模板持久化测试）
- 回归测试：服务端 140/141 pass（1 个预存 integration.test.ts 失败需 Redis），客户端 161/161 pass

### File List

- `drug-tracker/packages/server/prisma/schema.prisma` — 修改：User 模型新增 drugTemplate Json? 字段
- `drug-tracker/packages/server/prisma/migrations/20260319000000_add_drug_template/migration.sql` — 新建：ALTER TABLE 迁移 SQL
- `drug-tracker/packages/server/src/routes/users.ts` — 新建：GET/PUT /drug-template 路由（Redis Cache-Aside + VIP 校验）
- `drug-tracker/packages/server/src/app.ts` — 修改：导入并注册 usersRouter 到 /api/users
- `drug-tracker/packages/client/src/renderer/src/stores/config.ts` — 修改：扩展 updateTemplate 持久化 + 新增 loadTemplate/saveTemplateToCloud/fetchCloudTemplate/migrateTemplateToCloud
- `drug-tracker/packages/client/src/renderer/src/stores/auth.ts` — 修改：activateCdk 成功后调用 migrateTemplateToCloud
- `drug-tracker/packages/client/src/renderer/src/features/room/LobbyPage.vue` — 修改：onMounted 追加 VIP 云端模板拉取
- `drug-tracker/packages/server/src/routes/users.test.ts` — 新建：10 个测试用例
- `drug-tracker/packages/client/src/renderer/src/stores/config.test.ts` — 修改：新增 17 个模板持久化测试
