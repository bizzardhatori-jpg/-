# Story 4.1: 药品字典后台配置与 API 下发

Status: review

## Story

As a 管理员,
I want 在管理后台维护药品/特技字典并提供带缓存保护的客户端拉取接口,
So that 客户端可以动态获取最新的记药配置，高并发拉取不会击穿数据库，同时保留历史对局数据的完整性。

## Acceptance Criteria

1. **AC-1: DrugConfig Prisma 模型与数据库迁移**
   Given 服务端已启动
   When Prisma migrate 执行后
   Then 数据库生成 `drug_configs` 表，包含字段：
   - `id` (Int, 自增主键)
   - `key` (String, 唯一标识，如 `dajin`)
   - `name` (String, 显示名，如"大金")
   - `category` (String, 分类：恢复/控制/法宝等)
   - `sortOrder` (Int, 排序权重)
   - `isActive` (Boolean, 是否启用，默认 true)
   - `createdAt` (DateTime)
   - `updatedAt` (DateTime)

2. **AC-2: 管理后台 CRUD 与软删除**
   Given 管理员在 DrugDictView.vue 页面操作
   When 新增一条药品记录（填写 key、name、category、sortOrder）
   Then 调用管理 API 写入数据库，列表实时刷新显示新增项
   And 支持编辑已有药品的 name、category、sortOrder、isActive 状态
   And 停用操作必须使用软删除（`UPDATE isActive = false`），绝不物理删除
   And 任何写操作成功后，服务端必须执行 `del cache:drug_dictionary` 清理缓存

3. **AC-3: GET /api/drugs/dictionary 带缓存保护的公开 API**
   Given 客户端或管理后台请求 `GET /api/drugs/dictionary`
   When 服务端处理请求
   Then 优先命中 Redis 缓存（key: `cache:drug_dictionary`，TTL 86400s）
   And Cache Miss 时穿透查库（`isActive = true`，按 `sortOrder asc`），回写 Redis 后返回
   And 响应格式 `{ code: 200, data: { drugs: [{ key, name, category, sortOrder }] } }`

4. **AC-4: Seed 默认药品字典**
   Given 数据库中已通过 seed.ts 初始化默认药品字典
   When 首次部署完成
   Then 默认药品包含：大金、九转、五龙、蛇蝎、无魂、灵宝、保心丹、定神、发瘟匣、惊魂铃、黑玉

## Tasks / Subtasks

- [x] **Task 1: Prisma 模型与迁移** (AC: #1)
  - [x] 1.1 在 `packages/server/prisma/schema.prisma` 新增 `DrugConfig` 模型，字段完全匹配 AC-1 定义，`@@map("drug_configs")`
  - [x] 1.2 执行 `npx prisma generate` 生成 Prisma Client 类型（迁移文件需数据库可用时执行）
  - [x] 1.3 验证 `packages/server/generated/prisma/` 下的生成类型包含 `DrugConfig`

- [x] **Task 2: Seed 默认药品数据** (AC: #4)
  - [x] 2.1 创建 `packages/server/prisma/seed.ts`，使用 `upsert`（基于 key 字段）插入 11 种默认药品
  - [x] 2.2 seed 数据清单完全匹配 AC-4 要求的 11 种药品
  - [x] 2.3 在 `packages/server/package.json` 的 `prisma.seed` 字段配置 seed 命令
  - [x] 2.4 seed 需数据库可用时执行验证

- [x] **Task 3: 更新 Shared 类型与错误码** (AC: #2, #3)
  - [x] 3.1 更新 `packages/shared/src/types/drug.ts` 中 `DrugConfig` 接口，字段对齐 Prisma 模型（key, name, category, sortOrder）
  - [x] 3.2 在 `packages/shared/src/constants/errorCodes.ts` 新增：`DRUG_KEY_EXISTS = 'DRUG_KEY_EXISTS'`、`DRUG_NOT_FOUND = 'DRUG_NOT_FOUND'`

- [x] **Task 4: 服务端 drugService.ts** (AC: #2, #3)
  - [x] 4.1 创建 `packages/server/src/services/drugService.ts`
  - [x] 4.2 实现 `getDictionary()`: 查询 `isActive = true`，按 `sortOrder asc` 排序，返回 `{ key, name, category, sortOrder }` 投影
  - [x] 4.3 实现 `createDrug(data)`: 创建新药品，key 重复时抛出 409 `DRUG_KEY_EXISTS`
  - [x] 4.4 实现 `updateDrug(id, data)`: 更新药品字段（name/category/sortOrder/isActive），id 不存在时抛出 404 `DRUG_NOT_FOUND`
  - [x] 4.5 实现 `listAllDrugs(page, pageSize)`: 查询所有药品（含停用），分页返回，供管理后台使用

- [x] **Task 5: 服务端路由（公开 + 管理分离）** (AC: #2, #3)
  - [x] 5.1 更新已有的 `packages/server/src/routes/drugs.ts`，仅保留公开端点：
    - `GET /dictionary` → 无需鉴权，Cache-Aside 模式（详见补丁 1）
  - [x] 5.2 创建 `packages/server/src/routes/admin/drugs.ts`，管理端点：
    - `GET /` → 需鉴权，调用 `drugService.listAllDrugs()`，分页返回
    - `POST /` → 需鉴权，调用 `drugService.createDrug()`，成功后执行缓存失效
    - `PUT /:id` → 需鉴权，调用 `drugService.updateDrug()`，成功后执行缓存失效
  - [x] 5.3 在 `packages/server/src/app.ts` 注册两条路由：
    - `app.use('/api/drugs', drugsRouter)` — 公开
    - `app.use('/api/admin/drugs', adminDrugsRouter)` — 管理

- [x] **Task 6: 管理后台 DrugDictView.vue** (AC: #2)
  - [x] 6.1 重写 `packages/admin/src/views/drugs/DrugDictView.vue`，实现完整 CRUD 界面
  - [x] 6.2 el-table 列表展示所有药品（key、name、category、sortOrder、isActive 状态标签、操作按钮）
  - [x] 6.3 "新增药品"按钮 → el-dialog 弹窗表单（key/name/category/sortOrder 四个字段），提交后调用 `POST /api/admin/drugs`
  - [x] 6.4 "编辑"按钮 → 同一个 dialog 表单，回填数据，提交后调用 `PUT /api/admin/drugs/:id`
  - [x] 6.5 "停用/启用" → el-switch 开关，调用 `PUT /api/admin/drugs/:id` 切换 `isActive`
  - [x] 6.6 使用 admin API client（`import request from '@/api'`），调用路径为 `/admin/drugs`（baseURL 已配置 `/api`）

- [x] **Task 7: 测试** (AC: #1-4)
  - [x] 7.1 服务端 `drugService.test.ts`：测试 getDictionary（仅返回 active + sortOrder 排序）、createDrug（含 key 唯一约束冲突）、updateDrug（含 id 不存在）
  - [x] 7.2 服务端 drugs 路由测试：GET /api/drugs/dictionary 缓存命中 + 缓存穿透两种场景
  - [x] 7.3 服务端 admin/drugs 路由测试：CRUD 操作 + 写后缓存失效验证

## Dev Notes

### 关键架构对齐

**Prisma 模型命名规范（项目已建立）：**
- Model 名：PascalCase 单数 → `DrugConfig`
- 字段名：camelCase → `sortOrder`, `isActive`
- 表名映射：`@@map("drug_configs")` snake_case 复数

**服务层模式（遵循 roomService.ts / authService.ts）：**
```typescript
// drugService.ts 标准导入头
import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'
```

**路由分离策略：**
- 公开路由 `routes/drugs.ts` → 挂载到 `/api/drugs` → 仅 `GET /dictionary`
- 管理路由 `routes/admin/drugs.ts` → 挂载到 `/api/admin/drugs` → CRUD（为 Epic 7 adminMiddleware 预留干净挂载点）

**app.ts 路由注册（在已有三条路由之后追加）：**
```typescript
import drugsRouter from './routes/drugs.js'
import adminDrugsRouter from './routes/admin/drugs.js'
app.use('/api/drugs', drugsRouter)
app.use('/api/admin/drugs', adminDrugsRouter)
```

**API 响应格式（零造轮子，复用 shared 类型）：**
- 列表接口：`ApiResponse<{ drugs: DrugConfig[] }>`
- 分页接口：`PaginatedResponse<DrugConfig>`
- 错误响应：抛出 `AppError`，使用 `ErrorCode` 枚举，严禁散落魔法字符串

### 🚨 SM 强制执行补丁（防灾指南）

**补丁 1：Cache-Aside 缓存防击穿（核心防灾）**
`GET /api/drugs/dictionary` 是全员高频只读接口（每次登录 + 每次进房），NFR-01 要求 500 并发房间，无缓存 = 数据库裸奔。
**强制在 `routes/drugs.ts` 中实现以下骨架：**
```typescript
import { redisClient } from '../config/redis.js'

const CACHE_KEY = 'cache:drug_dictionary'
const CACHE_TTL = 86400 // 24 小时

router.get('/dictionary', async (req, res, next) => {
  try {
    // 1. 尝试读缓存
    const cached = await redisClient.get(CACHE_KEY)
    if (cached) {
      return res.json({ code: 200, data: { drugs: JSON.parse(cached) } })
    }

    // 2. Cache Miss → 穿透查库
    const drugs = await drugService.getDictionary()

    // 3. 回写缓存
    await redisClient.setex(CACHE_KEY, CACHE_TTL, JSON.stringify(drugs))

    // 4. 响应
    return res.json({ code: 200, data: { drugs } })
  } catch (err) { next(err) }
})
```

**补丁 2：写后缓存强制失效（Admin CRUD 联动）**
`routes/admin/drugs.ts` 中的任何 POST / PUT 操作成功后，**必须**执行：
```typescript
await redisClient.del('cache:drug_dictionary')
```
遗漏此行 = 管理员改了字典但客户端还在读旧缓存，最长延迟 24 小时才刷新。

**补丁 3：软删除禁止物理删除（跨 Story 灾难预防）**
Epic 6（Story 6.2）中客户端 SQLite 会按 `drugKey` 存储历史对局数据。如果 `drug_configs` 表物理删除了某药品行，历史对局中引用该 `drugKey` 的记录将无法渲染（前端空指针/崩溃）。
**绝对禁止** `prisma.drugConfig.delete()`。停用药品只能：
```typescript
await prisma.drugConfig.update({
  where: { id: targetId },
  data: { isActive: false }
})
```

**补丁 4：Prisma 客户端导入路径（项目陷阱）**
项目使用自定义 output 路径生成 Prisma Client。**必须**从已有的 `config/database.ts` 导入 prisma 实例：
```typescript
import { prisma } from '../config/database.js'
// 禁止: import { PrismaClient } from '@prisma/client'
// 禁止: import { PrismaClient } from '../../generated/prisma'
```

**补丁 5：Seed 使用 upsert 防重复执行爆炸**
seed.ts 必须使用 `prisma.drugConfig.upsert({ where: { key }, create: {...}, update: {...} })`，确保 `npx prisma db seed` 可重复执行不报错。**禁止** `createMany`（key 重复会抛唯一约束异常）。

**补丁 6：GET /api/drugs/dictionary 必须是公开接口**
此端点供客户端（Story 4.2）在登录后静默拉取字典，**不能**加 authMiddleware。字典数据是公共数据，设计上不应绑定认证流程。管理端点 `/api/admin/drugs/*` 才需要鉴权。

**补丁 7：管理员权限暂用 authMiddleware 占位**
项目中尚未实现专用 adminMiddleware（Story 7.1 才实现管理员鉴权）。当前阶段 `/api/admin/drugs` 暂用 `authMiddleware` 进行 JWT 验证。**不要**自行发明 admin 鉴权逻辑。

**补丁 8：Admin API 调用模式**
管理后台所有 HTTP 请求必须通过 `import request from '@/api'`（即 `packages/admin/src/api/index.ts` 的 axios 实例）。已配置：
- 自动注入 `Bearer {admin_token}` 到 Authorization header
- baseURL 为 `/api`（调用路径为 `/admin/drugs`，不是 `/api/admin/drugs`）
- 响应拦截器自动处理 `code !== 200` 的错误弹窗 + 401 跳转登录

**补丁 9：Admin 开发服务器代理**
检查 `packages/admin/vite.config.ts` 中是否已配置 `server.proxy`。如果没有，需要添加：
```typescript
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:3000',
      changeOrigin: true,
    }
  }
}
```

### 遗留基础复用对照表

| 复用对象 | 来源 | 用途 |
|---------|------|------|
| `AppError` | `packages/server/src/middleware/errorHandler.ts` | 服务端统一错误抛出 |
| `ErrorCode` | `packages/shared/src/constants/errorCodes.ts` | 错误码枚举 |
| `authMiddleware` | `packages/server/src/middleware/authMiddleware.ts` | 管理接口临时鉴权 |
| `logger` | `packages/server/src/config/logger.ts` | Winston 日志 |
| `prisma` | `packages/server/src/config/database.ts` | Prisma 客户端实例 |
| `redisClient` | `packages/server/src/config/redis.ts` | Redis 客户端（缓存读写） |
| `request` (axios) | `packages/admin/src/api/index.ts` | 管理后台 HTTP 客户端 |
| `ElTable` / `ElDialog` / `ElSwitch` | `element-plus` | 管理后台 UI 组件 |
| `ApiResponse<T>` | `packages/shared/src/types/api.ts` | 标准 API 响应类型 |
| `PaginatedResponse<T>` | `packages/shared/src/types/api.ts` | 分页响应类型 |

### 现有文件状态速查

| 文件 | 当前状态 | 本 Story 操作 |
|-----|---------|-------------|
| `packages/server/prisma/schema.prisma` | 3 个模型 (SystemStatus, User, CdkCode) | 新增 DrugConfig 模型 |
| `packages/server/src/routes/drugs.ts` | 空骨架 (仅 `Router()` + `export`) | 实现公开 `GET /dictionary` + 缓存 |
| `packages/server/src/routes/admin/drugs.ts` | 不存在 | **新建**，管理 CRUD 端点 |
| `packages/server/src/services/drugService.ts` | 不存在 | **新建**，业务逻辑层 |
| `packages/server/src/app.ts` | 注册了 health/auth/rooms 路由 | 新增 drugs + admin/drugs 路由 |
| `packages/admin/src/views/drugs/DrugDictView.vue` | 占位文字"功能开发中..." | 重写为完整 CRUD |
| `packages/shared/src/types/drug.ts` | DrugConfig 缺 sortOrder 字段 | 补全字段 |
| `packages/shared/src/constants/errorCodes.ts` | 无 Drug 相关错误码 | 新增 DRUG_KEY_EXISTS / DRUG_NOT_FOUND |

### ESM 导入规范提醒

项目所有 `.ts` 文件的 import 路径使用 `.js` 后缀（ESM 规范，项目已建立此惯例）：
```typescript
import { prisma } from '../config/database.js'      // ✅
import { prisma } from '../config/database'          // ❌
import { prisma } from '../config/database.ts'       // ❌
```

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Epic 4 Story 4.1]
- [Source: packages/server/prisma/schema.prisma — 现有 3 模型]
- [Source: packages/server/src/services/roomService.ts — 服务层模式 + WATCH/MULTI 事务]
- [Source: packages/server/src/routes/auth.ts — 路由层模式]
- [Source: packages/server/src/config/redis.ts — Redis 客户端导出]
- [Source: packages/admin/src/api/index.ts — Admin API 客户端]
- [Source: packages/shared/src/types/drug.ts — 现有 Drug 类型骨架]
- [Source: packages/shared/src/types/api.ts — ApiResponse / PaginatedResponse]
- [Source: _bmad-output/implementation-artifacts/3-6-room-member-management-and-kick.md — 前置故事]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- integration.test.ts 失败是 Redis 连接不可用导致的预先存在问题，与本 Story 无关

### Completion Notes List

- Task 1: 在 schema.prisma 新增 DrugConfig 模型，字段完全匹配 AC-1（id, key, name, category, sortOrder, isActive, createdAt, updatedAt），使用 @@map("drug_configs")。Prisma Client 已生成并验证包含 DrugConfig 类型。数据库迁移需在 Docker 环境下执行。
- Task 2: 创建 seed.ts，使用 upsert 模式插入 11 种默认药品，支持重复执行。配置 prisma.seed 命令为 "tsx prisma/seed.ts"。
- Task 3: DrugConfig 接口字段从 drugKey/drugName 重命名为 key/name 并新增 sortOrder，与 Prisma 模型对齐。新增 DRUG_KEY_EXISTS / DRUG_NOT_FOUND 错误码。同步更新了 shared 包测试。shared 包 45 个测试全部通过。
- Task 4: 创建 drugService.ts，实现 getDictionary/createDrug/updateDrug/listAllDrugs 四个方法。严格遵循项目服务层模式，使用 AppError + ErrorCode 枚举抛出错误。无 prisma.drugConfig.delete() 调用（补丁 3 合规）。
- Task 5: 实现公开路由 routes/drugs.ts（GET /dictionary + Cache-Aside 模式，CACHE_KEY='cache:drug_dictionary'，TTL=86400s）。创建管理路由 routes/admin/drugs.ts（GET/POST/PUT + authMiddleware + 写后缓存失效）。在 app.ts 注册两条路由。
- Task 6: 重写 DrugDictView.vue，实现完整 CRUD（el-table 列表 + el-dialog 新增/编辑 + el-switch 停用/启用）。使用 import request from '@/api' 调用 /admin/drugs 路径。
- Task 7: 创建 drugService.test.ts（9 个测试）、drugs.test.ts（2 个测试：缓存命中+穿透）、admin/drugs.test.ts（3 个测试：CRUD+缓存失效）。所有 14 个新增测试通过，全项目 130 个单元测试通过（1 个 integration 测试因 Redis 不可用失败，为预先存在问题）。
- 补丁合规检查：✅ 补丁 1-9 全部满足。vite.config.ts 已有 proxy 配置，无需修改。

### File List

- drug-tracker/packages/server/prisma/schema.prisma (修改)
- drug-tracker/packages/server/prisma/seed.ts (新建)
- drug-tracker/packages/server/package.json (修改)
- drug-tracker/packages/shared/src/types/drug.ts (修改)
- drug-tracker/packages/shared/src/constants/errorCodes.ts (修改)
- drug-tracker/packages/shared/src/__tests__/index.test.ts (修改)
- drug-tracker/packages/server/src/services/drugService.ts (新建)
- drug-tracker/packages/server/src/routes/drugs.ts (修改)
- drug-tracker/packages/server/src/routes/admin/drugs.ts (新建)
- drug-tracker/packages/server/src/app.ts (修改)
- drug-tracker/packages/admin/src/views/drugs/DrugDictView.vue (修改)
- drug-tracker/packages/server/src/services/drugService.test.ts (新建)
- drug-tracker/packages/server/src/routes/drugs.test.ts (新建)
- drug-tracker/packages/server/src/routes/admin/drugs.test.ts (新建)

### Change Log

- 2026-03-19: Story 4.1 实现完成 — 药品字典后台配置与 API 下发。新增 DrugConfig Prisma 模型、drugService 业务逻辑层、公开/管理双路由架构、Cache-Aside 缓存保护、DrugDictView.vue 完整 CRUD 界面、14 个测试用例。
