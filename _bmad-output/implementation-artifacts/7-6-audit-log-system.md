# Story 7.6: 审计日志系统

Status: review

## Story

As a 管理员,
I want 所有敏感操作都被自动记录，我可以随时查看审计日志,
So that 平台运营有完整的操作追溯能力。

## Acceptance Criteria (AC)

### AC1: 数据库审计日志模型
```
Given 服务端已启动
When Prisma migrate 执行后
Then 数据库生成 audit_logs 表，包含字段：
  - id (自增主键)
  - operatorId (可选，关联 Admin.id，onDelete: SetNull — 管理员删除后日志保留)
  - operatorName (操作人用户名，冗余存储避免 JOIN，即使 operatorId 置空仍可追溯)
  - action (操作类型枚举：BAN_VIP / DISSOLVE_ROOM / GENERATE_CDK / REVOKE_CDK_BATCH)
  - targetType (操作对象类型：User / Room / CdkBatch)
  - targetId (操作对象标识，字符串类型)
  - detail (JSON 补充信息)
  - createdAt (操作时间)
```

### AC2: 敏感操作自动写入审计日志
```
Given 管理后台执行任何敏感操作（封停 VIP、解散房间、批量生成卡密、批次作废）
When 操作执行成功后
Then 服务端自动写入一条审计日志记录（FR-708），包含操作时间、操作人、操作对象、操作类型
And 日志写入不影响主操作的响应时间（同事务内轻量插入）
```

### AC3: 审计日志查看页面
```
Given 管理员在 AuditLogView.vue 页面
When 页面加载
Then 显示审计日志分页列表，列包含：操作时间、操作人、操作类型、操作对象、详情
And 支持按操作类型筛选
And 支持按时间范围筛选
And 支持按操作人搜索
```

### AC4: 安全与鉴权
```
Given 审计日志 API 端点
When 请求不含有效 admin token
Then 返回 401
And 所有端点均需 adminAuthMiddleware 保护
```

## Tasks / Subtasks

- [x] Task 1: Prisma Schema 新增 AuditLog 模型 + 迁移 (AC: #1)
  - [x] 1.1 在 `schema.prisma` 新增 `AuditLog` 模型
  - [x] 1.2 在 `Admin` 模型新增 `auditLogs AuditLog[]` 关系（Admin 删除时审计日志保留，operatorId 置空）
  - [x] 1.3 执行 `npx prisma migrate dev --name add-audit-log`

- [x] Task 2: 审计日志服务层 (AC: #2)
  - [x] 2.1 新建 `packages/server/src/services/adminAuditLogService.ts`
  - [x] 2.2 实现 `writeAuditLog()` — 内部写入函数
  - [x] 2.3 实现 `listAuditLogs()` — 分页查询 + 筛选

- [x] Task 3: 修改现有管理服务签名 + 埋入审计日志 (AC: #2)
  - [x] 3.1 **修改服务函数签名**：为 `adminCdkService.generateBatch`、`adminCdkService.revokeBatch`、`adminUserService.banVip`、`adminRoomService.forceDissolve` 追加 `operator: { id: number; username: string }` 参数（统一结构体，不散传）
  - [x] 3.2 **修改路由 handler**：在 `routes/admin/cdkCodes.ts`、`routes/admin/users.ts`、`routes/admin/rooms.ts` 中，从 `req.admin!` 提取 `{ id: req.admin!.adminId, username: req.admin!.username }` 透传给服务函数
  - [x] 3.3 在 `adminCdkService.ts` generateBatch 核心逻辑成功后调用 `writeAuditLog`（GENERATE_CDK）
  - [x] 3.4 在 `adminCdkService.ts` revokeBatch 核心逻辑成功后调用 `writeAuditLog`（REVOKE_CDK_BATCH）
  - [x] 3.5 在 `adminUserService.ts` banVip 核心逻辑成功后调用 `writeAuditLog`（BAN_VIP）
  - [x] 3.6 在 `adminRoomService.ts` forceDissolve 核心逻辑成功后调用 `writeAuditLog`（DISSOLVE_ROOM）

- [x] Task 4: 服务端路由 (AC: #3, #4)
  - [x] 4.1 新建 `packages/server/src/routes/admin/auditLogs.ts`
  - [x] 4.2 实现 `GET /` — 分页查询审计日志（支持 action/operatorName/startDate/endDate 筛选）
  - [x] 4.3 在 `app.ts` 注册路由

- [x] Task 5: 前端 API 封装 (AC: #3)
  - [x] 5.1 新建 `packages/admin/src/api/auditLog.ts`

- [x] Task 6: AuditLogView.vue 完整实现 (AC: #3)
  - [x] 6.1 筛选区域（操作类型下拉、操作人搜索、时间范围选择器）
  - [x] 6.2 分页数据表格（操作时间、操作人、操作类型、操作对象、详情）
  - [x] 6.3 分页控件

## Dev Notes

### 关键架构决策

#### 1. AuditLog Prisma 模型

```prisma
// packages/server/prisma/schema.prisma

model AuditLog {
  id           Int      @id @default(autoincrement())
  operatorId   Int?
  operatorName String   @db.VarChar(20)
  action       String   @db.VarChar(30)
  targetType   String   @db.VarChar(20)
  targetId     String   @db.VarChar(50)
  detail       String?  @db.Text
  createdAt    DateTime @default(now())
  operator     Admin?   @relation(fields: [operatorId], references: [id], onDelete: SetNull)

  @@index([action])
  @@index([operatorId])
  @@index([createdAt])
  @@map("audit_logs")
}
```

同时在 Admin 模型追加关系字段：

```prisma
model Admin {
  // ... 已有字段
  auditLogs   AuditLog[]     // ← 本 Story 新增
}
```

**设计要点：**
- `operatorId` 可选 + `onDelete: SetNull` — **审计日志安全红线**：管理员被删除时日志保留，operatorId 置空，operatorName 冗余字段仍可追溯操作人
- `operatorName` 冗余存储，查询时无需 JOIN Admin 表，且作为 operatorId 置空后的兜底追溯字段
- `action` 使用 VarChar 而非 Prisma enum，方便后续扩展操作类型
- `targetId` 用 VarChar(50) 字符串类型，兼容 int 型 userId 和 string 型 batchId。**调用时必须 `String(userId)` 显式转换，禁止隐式传递 number**
- `detail` 用 Text 存 JSON 字符串，包含操作补充信息（如 revokedCount、durationType 等）
- 三个索引：`action` 加速类型筛选、`operatorId` 加速操作人查询、`createdAt` 加速时间范围查询

#### 2. 审计日志操作类型常量

```typescript
// 在 adminAuditLogService.ts 中定义，不放 shared 包（仅后端使用）
export const AuditAction = {
  BAN_VIP: 'BAN_VIP',
  DISSOLVE_ROOM: 'DISSOLVE_ROOM',
  GENERATE_CDK: 'GENERATE_CDK',
  REVOKE_CDK_BATCH: 'REVOKE_CDK_BATCH',
} as const

export type AuditActionType = (typeof AuditAction)[keyof typeof AuditAction]

export const AuditTargetType = {
  USER: 'User',
  ROOM: 'Room',
  CDK_BATCH: 'CdkBatch',
} as const

export type AuditTargetTypeValue = (typeof AuditTargetType)[keyof typeof AuditTargetType]
```

#### 3. adminAuditLogService.ts — 审计日志服务

```typescript
// packages/server/src/services/adminAuditLogService.ts

import { prisma } from '../config/database.js'
import { logger } from '../config/logger.js'

// ========== 常量 ==========

export const AuditAction = {
  BAN_VIP: 'BAN_VIP',
  DISSOLVE_ROOM: 'DISSOLVE_ROOM',
  GENERATE_CDK: 'GENERATE_CDK',
  REVOKE_CDK_BATCH: 'REVOKE_CDK_BATCH',
} as const

export type AuditActionType = (typeof AuditAction)[keyof typeof AuditAction]

export const AuditTargetType = {
  USER: 'User',
  ROOM: 'Room',
  CDK_BATCH: 'CdkBatch',
} as const

export type AuditTargetTypeValue = (typeof AuditTargetType)[keyof typeof AuditTargetType]

// ========== 公共类型 ==========

export interface AuditOperator {
  id: number
  username: string
}

// ========== 写入审计日志 ==========

interface WriteAuditLogParams {
  operatorId: number
  operatorName: string
  action: AuditActionType
  targetType: AuditTargetTypeValue
  targetId: string
  detail?: Record<string, unknown>
}

export async function writeAuditLog(params: WriteAuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        operatorId: params.operatorId,
        operatorName: params.operatorName,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        detail: params.detail ? JSON.stringify(params.detail) : null,
      },
    })
  } catch (err) {
    // 审计日志写入失败不能阻塞主业务流程，仅记录错误
    logger.error('Failed to write audit log', {
      params,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

// ========== 查询审计日志 ==========

interface ListAuditLogsParams {
  page: number
  pageSize: number
  action?: string
  operatorName?: string
  startDate?: string  // ISO 格式
  endDate?: string    // ISO 格式
}

interface AuditLogItem {
  id: number
  operatorId: number | null
  operatorName: string
  action: string
  targetType: string
  targetId: string
  detail: Record<string, unknown> | null
  createdAt: string
}

interface ListAuditLogsResult {
  items: AuditLogItem[]
  total: number
  page: number
  pageSize: number
}

export async function listAuditLogs(params: ListAuditLogsParams): Promise<ListAuditLogsResult> {
  const { page, pageSize, action, operatorName, startDate, endDate } = params

  const where: Record<string, unknown> = {}

  if (action) {
    where.action = action
  }
  if (operatorName) {
    where.operatorName = { contains: operatorName }
  }
  if (startDate || endDate) {
    where.createdAt = {
      ...(startDate ? { gte: new Date(startDate) } : {}),
      ...(endDate ? { lte: new Date(endDate) } : {}),
    }
  }

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ])

  return {
    items: items.map(item => ({
      id: item.id,
      operatorId: item.operatorId,
      operatorName: item.operatorName,
      action: item.action,
      targetType: item.targetType,
      targetId: item.targetId,
      detail: item.detail ? JSON.parse(item.detail) as Record<string, unknown> : null,
      createdAt: item.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  }
}
```

**设计要点：**
- `writeAuditLog` 内部 try/catch，写入失败仅 `logger.error`，**绝不抛异常阻塞主业务**
- `listAuditLogs` 支持四种筛选条件组合：action、operatorName（模糊搜索）、startDate、endDate
- `detail` 存储时 `JSON.stringify`，读取时 `JSON.parse`
- `Promise.all` 并行查询数据 + 计数

#### 4. 在现有服务中埋入审计日志

**统一 operator 结构体（所有服务函数使用同一类型）：**
```typescript
// 定义在 adminAuditLogService.ts 中，各 Service 导入使用
export interface AuditOperator {
  id: number
  username: string
}
```

**第一步：修改服务函数签名（追加 operator 参数）**

所有需要审计的服务函数**必须**追加 `operator: AuditOperator` 参数。这是**强制要求**，不是"检查是否需要"：

```typescript
// adminCdkService.ts — 修改前
export async function generateBatch(count: number, durationType: string): Promise<...>
// adminCdkService.ts — 修改后
export async function generateBatch(count: number, durationType: string, operator: AuditOperator): Promise<...>

// adminCdkService.ts — 修改前
export async function revokeBatch(batchId: string): Promise<...>
// adminCdkService.ts — 修改后
export async function revokeBatch(batchId: string, operator: AuditOperator): Promise<...>

// adminUserService.ts — 修改前
export async function banVip(userId: number): Promise<...>
// adminUserService.ts — 修改后
export async function banVip(userId: number, operator: AuditOperator): Promise<...>

// adminRoomService.ts — 修改前
export async function forceDissolve(roomId: string): Promise<...>
// adminRoomService.ts — 修改后
export async function forceDissolve(roomId: string, operator: AuditOperator): Promise<...>
```

**注意：** 以上签名是推测的，Dev agent 必须先读取实际文件确认原始签名，再追加 `operator` 参数。参数名和位置以实际代码为准，`operator` 一律放在最后一个参数。

**第二步：修改路由 handler（透传 req.admin 信息）**

```typescript
// routes/admin/users.ts — 示例
// 修改前
const result = await adminUserService.banVip(userId)
// 修改后
const operator = { id: req.admin!.adminId, username: req.admin!.username }
const result = await adminUserService.banVip(userId, operator)

// routes/admin/cdkCodes.ts — generateBatch
const operator = { id: req.admin!.adminId, username: req.admin!.username }
const result = await adminCdkService.generateBatch(count, durationType, operator)

// routes/admin/cdkCodes.ts — revokeBatch
const operator = { id: req.admin!.adminId, username: req.admin!.username }
const result = await adminCdkService.revokeBatch(batchId, operator)

// routes/admin/rooms.ts — forceDissolve
const operator = { id: req.admin!.adminId, username: req.admin!.username }
const result = await adminRoomService.forceDissolve(roomId, operator)
```

**第三步：在服务核心逻辑成功后调用 writeAuditLog**

**adminCdkService.ts — generateBatch：**
```typescript
import { writeAuditLog, AuditAction, AuditTargetType } from './adminAuditLogService.js'
import type { AuditOperator } from './adminAuditLogService.js'

// 批量生成卡密成功后，return 之前
await writeAuditLog({
  operatorId: operator.id,
  operatorName: operator.username,
  action: AuditAction.GENERATE_CDK,
  targetType: AuditTargetType.CDK_BATCH,
  targetId: batchId,
  detail: { count, durationType },
})
```

**adminCdkService.ts — revokeBatch：**
```typescript
// 批次作废成功后
await writeAuditLog({
  operatorId: operator.id,
  operatorName: operator.username,
  action: AuditAction.REVOKE_CDK_BATCH,
  targetType: AuditTargetType.CDK_BATCH,
  targetId: batchId,
  detail: { revokedCount: result.count },
})
```

**adminUserService.ts — banVip：**
```typescript
// 封停 VIP 成功后
await writeAuditLog({
  operatorId: operator.id,
  operatorName: operator.username,
  action: AuditAction.BAN_VIP,
  targetType: AuditTargetType.USER,
  targetId: String(userId),  // 🚨 强制 String() 转换，userId 是 Int！
  detail: { username: user.username },
})
```

**adminRoomService.ts — forceDissolve：**
```typescript
// 强制解散房间成功后
await writeAuditLog({
  operatorId: operator.id,
  operatorName: operator.username,
  action: AuditAction.DISSOLVE_ROOM,
  targetType: AuditTargetType.ROOM,
  targetId: String(roomId),  // 🚨 强制 String() 转换，确保类型安全
  detail: { memberCount },
})
```

#### 5. 路由实现

```typescript
// packages/server/src/routes/admin/auditLogs.ts

import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminAuditLogService from '../../services/adminAuditLogService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET / — 分页查询审计日志
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const action = req.query.action as string | undefined
    const operatorName = req.query.operatorName as string | undefined
    const startDate = req.query.startDate as string | undefined
    const endDate = req.query.endDate as string | undefined

    const result = await adminAuditLogService.listAuditLogs({
      page,
      pageSize,
      action,
      operatorName,
      startDate,
      endDate,
    })

    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
```

**注册路由（app.ts 追加）：**
```typescript
import adminAuditLogsRouter from './routes/admin/auditLogs.js'

app.use('/api/admin/audit-logs', adminAuditLogsRouter)
```

#### 6. 前端 API 封装

```typescript
// packages/admin/src/api/auditLog.ts

import request from './index'

export interface AuditLogItem {
  id: number
  operatorId: number | null
  operatorName: string
  action: string
  targetType: string
  targetId: string
  detail: Record<string, unknown> | null
  createdAt: string
}

export interface ListAuditLogsParams {
  page: number
  pageSize: number
  action?: string
  operatorName?: string
  startDate?: string
  endDate?: string
}

export interface ListAuditLogsResponse {
  items: AuditLogItem[]
  total: number
  page: number
  pageSize: number
}

export function listAuditLogs(params: ListAuditLogsParams) {
  return request.get<{ code: number; data: ListAuditLogsResponse }>('/admin/audit-logs', { params })
}
```

#### 7. AuditLogView.vue 完整实现

```vue
<!-- packages/admin/src/views/audit/AuditLogView.vue -->
<template>
  <div class="view-container">
    <!-- 筛选区域 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true">
        <el-form-item label="操作类型">
          <el-select v-model="filters.action" clearable placeholder="全部" style="width: 180px">
            <el-option label="封停 VIP" value="BAN_VIP" />
            <el-option label="解散房间" value="DISSOLVE_ROOM" />
            <el-option label="生成卡密" value="GENERATE_CDK" />
            <el-option label="作废卡密" value="REVOKE_CDK_BATCH" />
          </el-select>
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="filters.operatorName" clearable placeholder="搜索操作人" style="width: 160px" />
        </el-form-item>
        <el-form-item label="时间范围">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DDTHH:mm:ss"
            style="width: 280px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据表格 -->
    <el-card>
      <el-table :data="tableData" border stripe v-loading="loading">
        <el-table-column label="操作时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作人" prop="operatorName" width="120" />
        <el-table-column label="操作类型" width="130">
          <template #default="{ row }">
            <el-tag :type="actionTagType(row.action)">{{ actionLabel(row.action) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="对象类型" width="110">
          <template #default="{ row }">{{ targetTypeLabel(row.targetType) }}</template>
        </el-table-column>
        <el-table-column label="对象 ID" prop="targetId" width="160" />
        <el-table-column label="详情">
          <template #default="{ row }">
            <span v-if="row.detail">{{ formatDetail(row.detail) }}</span>
            <span v-else style="color: #999">-</span>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div style="display: flex; justify-content: flex-end; margin-top: 16px">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :total="pagination.total"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          @size-change="fetchData"
          @current-change="fetchData"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { listAuditLogs } from '@/api/auditLog'
import type { AuditLogItem } from '@/api/auditLog'

const loading = ref(false)
const tableData = ref<AuditLogItem[]>([])
const dateRange = ref<[string, string] | null>(null)

const filters = reactive({
  action: '',
  operatorName: '',
})

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0,
})

const ACTION_LABELS: Record<string, string> = {
  BAN_VIP: '封停 VIP',
  DISSOLVE_ROOM: '解散房间',
  GENERATE_CDK: '生成卡密',
  REVOKE_CDK_BATCH: '作废卡密',
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  User: '用户',
  Room: '房间',
  CdkBatch: '卡密批次',
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] || action
}

function actionTagType(action: string): 'danger' | 'warning' | 'success' | 'info' {
  if (action === 'BAN_VIP' || action === 'DISSOLVE_ROOM') return 'danger'
  if (action === 'REVOKE_CDK_BATCH') return 'warning'
  return 'success'
}

function targetTypeLabel(type: string): string {
  return TARGET_TYPE_LABELS[type] || type
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN')
}

function formatDetail(detail: Record<string, unknown>): string {
  const parts: string[] = []
  for (const [key, value] of Object.entries(detail)) {
    parts.push(`${key}: ${value}`)
  }
  return parts.join(', ')
}

async function fetchData() {
  loading.value = true
  try {
    const res = await listAuditLogs({
      page: pagination.page,
      pageSize: pagination.pageSize,
      action: filters.action || undefined,
      operatorName: filters.operatorName || undefined,
      startDate: dateRange.value?.[0] || undefined,
      endDate: dateRange.value?.[1] || undefined,
    })
    tableData.value = res.data.items
    pagination.total = res.data.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.page = 1
  fetchData()
}

function handleReset() {
  filters.action = ''
  filters.operatorName = ''
  dateRange.value = null
  pagination.page = 1
  fetchData()
}

onMounted(fetchData)
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
```

**UI 约束：**
- 使用 Element Plus 组件：ElCard、ElForm、ElSelect、ElInput、ElDatePicker、ElTable、ElTag、ElPagination
- 操作类型用彩色 Tag 区分（danger=封停/解散，warning=作废，success=生成）
- 时间范围使用 daterange 选择器
- 分页控件含 total + sizes + prev/pager/next
- loading 状态使用 v-loading 指令

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `schema.prisma` Admin 模型 | 已有 id/username/passwordHash/createdAt | **修改** — 新增 `auditLogs AuditLog[]` 关系 |
| `AuditLog` 模型 | **不存在** | **新建** — id/operatorId/operatorName/action/targetType/targetId/detail/createdAt |
| `adminAuditLogService.ts` | **不存在** | **新建** — writeAuditLog + listAuditLogs |
| `adminCdkService.ts` | 已有 generateBatch/revokeBatch | **修改** — 追加 `operator: AuditOperator` 参数 + 审计日志写入 |
| `adminUserService.ts` | 已有 banVip | **修改** — 追加 `operator: AuditOperator` 参数 + 审计日志写入 |
| `adminRoomService.ts` | 已有 forceDissolve | **修改** — 追加 `operator: AuditOperator` 参数 + 审计日志写入 |
| `routes/admin/cdkCodes.ts` | 已有 generate/revoke handler | **修改** — 从 `req.admin!` 构建 operator 结构体透传给服务函数 |
| `routes/admin/users.ts` | 已有 ban-vip handler | **修改** — 同上 |
| `routes/admin/rooms.ts` | 已有 dissolve handler | **修改** — 同上 |
| `routes/admin/auditLogs.ts` | **不存在** | **新建** — GET / 分页查询 |
| `app.ts` | 已有 admin 路由注册 | **修改** — 追加 adminAuditLogsRouter |
| `admin/src/api/auditLog.ts` | **不存在** | **新建** — listAuditLogs |
| `admin/AuditLogView.vue` | el-empty 占位 | **修改** — 完整实现审计日志页面 |
| `adminAuthMiddleware.ts` | Story 7.1 创建 | **不修改** — 路由声明 `router.use(adminAuthMiddleware)` |
| `admin/router/index.ts` | 已有 /audit 路由 | **不修改** — 路由已配置 |
| `admin/layout/Sidebar.vue` | 已有审计日志菜单项 | **不修改** — 菜单已配置 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/server/prisma/schema.prisma` | 新增 AuditLog 模型 + Admin 关系字段 |
| **新建** | `packages/server/prisma/migrations/*_add_audit_log/` | Prisma 迁移文件 |
| **新建** | `packages/server/src/services/adminAuditLogService.ts` | writeAuditLog + listAuditLogs |
| **修改** | `packages/server/src/services/adminCdkService.ts` | 追加 `operator` 参数 + 审计日志写入 |
| **修改** | `packages/server/src/services/adminUserService.ts` | 追加 `operator` 参数 + 审计日志写入 |
| **修改** | `packages/server/src/services/adminRoomService.ts` | 追加 `operator` 参数 + 审计日志写入 |
| **修改** | `packages/server/src/routes/admin/cdkCodes.ts` | 从 req.admin 构建 operator 透传给服务函数 |
| **修改** | `packages/server/src/routes/admin/users.ts` | 从 req.admin 构建 operator 透传给服务函数 |
| **修改** | `packages/server/src/routes/admin/rooms.ts` | 从 req.admin 构建 operator 透传给服务函数 |
| **新建** | `packages/server/src/routes/admin/auditLogs.ts` | GET / 分页查询 |
| **修改** | `packages/server/src/app.ts` | 追加 adminAuditLogsRouter |
| **新建** | `packages/admin/src/api/auditLog.ts` | listAuditLogs |
| **修改** | `packages/admin/src/views/audit/AuditLogView.vue` | 完整实现审计日志页面 |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）：**
```typescript
import { prisma } from '../config/database.js'
import { logger } from '../config/logger.js'
import { AppError } from '../middleware/errorHandler.js'
```

**2. AppError 错误模式：**
```typescript
throw new AppError(400, ErrorCode.VALIDATION_ERROR, '参数无效')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try { ... } catch (err) { next(err) }
})
```

**4. API 响应格式：**
```typescript
{ code: 200, data: { ... } }
```

**5. 服务层导出命名函数（非 class）：**
```typescript
export async function writeAuditLog(params: WriteAuditLogParams): Promise<void> { ... }
```

**6. 前端 API 封装模式：**
```typescript
export function listAuditLogs(params: ListAuditLogsParams) {
  return request.get('/admin/audit-logs', { params })
}
```

**7. Vue 组件模式：**
```typescript
const loading = ref(false)
async function fetchData() {
  loading.value = true
  try { ... } finally { loading.value = false }
}
onMounted(fetchData)
```

**8. 禁止 any 类型 — 使用 unknown + 类型守卫**

**9. Node.js 内置模块导入：** `import crypto from 'node:crypto'`

**10. co-located 测试**

**11. 分页查询模式（参考 cdkCodes.ts 路由）：**
```typescript
const page = Math.max(1, Number(req.query.page) || 1)
const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
```

**12. 前端 API response 拦截器已处理 code !== 200 情况：**
前端 axios 拦截器统一处理错误（弹 ElMessage + 401 跳登录），API 调用成功时返回的是 `{ code: 200, data: {...} }` 结构（已解包 response.data）。

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| **审计日志写入失败阻塞主业务** | **致命** — `writeAuditLog` 内部 try/catch 捕获所有异常，仅 `logger.error` 记录，**绝不向外抛异常** |
| **现有服务函数缺少 operator 参数（幽灵操作）** | **致命** — 所有需要审计的服务函数**必须**追加 `operator: AuditOperator` 参数。这不是"检查是否需要"，而是**强制修改**。同步修改路由 handler 从 `req.admin!` 透传。参考 Task 3 的三步骤执行 |
| **targetId 类型不匹配崩溃（number vs string）** | **致命** — `targetId` 在 DB 中是 String，但 `User.id` / `Room.id` 是 Int。调用 `writeAuditLog` 时**绝对禁止**隐式传递 number，**必须** `String(userId)` / `String(roomId)` 显式转换，否则 Prisma 强类型校验直接报错 500 |
| **级联删除毁灭审计日志（审计安全红线）** | **致命** — `operatorId` **必须**是可选字段（`Int?`），关系使用 `onDelete: SetNull`。**绝对禁止** `onDelete: Cascade`！管理员删除时日志保留、operatorId 置空，operatorName 冗余字段保证可追溯 |
| **路由 handler 中 req.admin 未传递** | 所有需要审计的路由 handler 必须从 `req.admin!` 取 adminId 和 username 构建 `{ id, username }` 结构体传给服务函数 |
| **detail 字段 JSON 解析失败** | `listAuditLogs` 中 `JSON.parse(item.detail)` 用 try/catch 包裹，解析失败返回 null |
| **分页参数越界** | `Math.max(1, ...)` 和 `Math.min(100, ...)` 双重保护 |
| **operatorName 模糊搜索注入** | Prisma 的 `contains` 自动参数化，无 SQL 注入风险 |
| **时间范围筛选 endDate 精度问题** | 前端传 `YYYY-MM-DDTHH:mm:ss` 格式，如果用户选择日期范围，endDate 应为当天 23:59:59。检查 el-date-picker 的 value-format 是否正确处理 |
| **audit_logs 表膨胀** | 当前阶段数据量可控（仅管理员操作）。如需清理可后续追加定时任务 |
| **并发写入审计日志** | Prisma create 是原子操作，无并发问题 |
| **前端 API response 结构** | 注意 axios 拦截器已解包，实际拿到的是 `{ code, data }` 对象。`res.data.items` 的 `res` 是拦截器返回的对象 |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）
**测试执行目录：** `packages/server`

**adminAuditLogService.test.ts：**
1. writeAuditLog — 成功写入审计日志（验证 prisma.auditLog.create 被调用且参数正确）
2. writeAuditLog — detail 为 undefined 时传 null
3. writeAuditLog — prisma 写入失败时不抛异常（验证 logger.error 被调用）
4. listAuditLogs — 返回分页数据（items + total + page + pageSize）
5. listAuditLogs — action 筛选正确传递 where 条件
6. listAuditLogs — operatorName 模糊搜索正确使用 contains
7. listAuditLogs — startDate/endDate 时间范围筛选正确
8. listAuditLogs — detail 字段正确 JSON.parse

**routes/admin/auditLogs.test.ts：**
1. GET /api/admin/audit-logs — 200 + 分页数据
2. GET /api/admin/audit-logs?action=BAN_VIP — 200 + 筛选结果
3. 无 Token → 401

**Mock 策略：**
```typescript
vi.mock('../config/database.js', () => ({
  prisma: {
    auditLog: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
  }
}))
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **7.1** 管理员登录认证 | **前置依赖** | adminAuthMiddleware、Admin 模型由 7.1 创建 |
| **7.2** 卡密批量生成 | **需修改** | adminCdkService.generateBatch 追加审计日志 |
| **7.3** 卡密管理查询 | **需修改** | adminCdkService.revokeBatch 追加审计日志 |
| **7.4** 用户管控 | **需修改** | adminUserService.banVip + adminRoomService.forceDissolve 追加审计日志 |
| **7.5** 运营数据看板 | **无依赖** | 看板不涉及审计日志 |
| **Epic 8** 客户端打包 | **无依赖** | 版本更新不涉及审计日志 |

### 上一故事关键经验（来自 Story 7.5）

- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **AppError 模式**：`throw new AppError(code, ErrorCode.XXX, message)`
- **路由 try/catch + next**：统一错误处理
- **adminAuthMiddleware**：`router.use(adminAuthMiddleware)` 全局保护
- **前端 API**：`request.get/put/post` 走 axios 实例（baseURL 已含 `/api`）
- **Element Plus 组件**：ElCard + ElTable + ElTag + ElPagination
- **禁止 any 类型**
- **co-located 测试**
- **数据库**：MariaDB via Prisma，PrismaClient 从 `../../generated/prisma/client.js` 导入
- **Prisma 命名**：Model PascalCase 单数，字段 camelCase，表名 @@map snake_case 复数

### Project Structure Notes

- `AuditLog` 新增于 `schema.prisma`（与 Admin 同文件）
- `adminAuditLogService.ts` 新建于 `packages/server/src/services/`（与 adminCdkService.ts 同级）
- `routes/admin/auditLogs.ts` 新建于 `packages/server/src/routes/admin/`（与 cdkCodes.ts 同级）
- `admin/src/api/auditLog.ts` 新建于管理后台 `src/api/`（与 cdk.ts 同级）
- `admin/AuditLogView.vue` 已存在（占位页面）— 本 Story 完整重写
- `app.ts` 追加一行路由注册
- 四个现有管理服务追加审计日志写入调用
- 对应路由 handler 可能需要传递 admin 信息
- **无新增 npm 依赖**

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 7.6: 审计日志系统]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-708 敏感操作审计日志]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-03 管理后台敏感操作审计日志]
- [Source: packages/server/prisma/schema.prisma # Admin 模型]
- [Source: packages/server/src/services/adminCdkService.ts # generateBatch + revokeBatch]
- [Source: packages/server/src/services/adminUserService.ts # banVip]
- [Source: packages/server/src/services/adminRoomService.ts # forceDissolve]
- [Source: packages/server/src/middleware/adminAuthMiddleware.ts # req.admin = { adminId, username }]
- [Source: packages/server/src/middleware/errorHandler.ts # AppError 类]
- [Source: packages/server/src/routes/admin/cdkCodes.ts # admin 路由模式参考]
- [Source: packages/server/src/app.ts # 路由注册模式]
- [Source: packages/admin/src/api/index.ts # axios 实例 baseURL='/api' + admin_token 注入]
- [Source: packages/admin/src/views/audit/AuditLogView.vue # 当前占位页面]
- [Source: packages/admin/src/router/index.ts # /audit 路由已配置]
- [Source: packages/admin/src/layout/components/Sidebar.vue # 审计日志菜单项已配置]
- [Source: _bmad-output/implementation-artifacts/7-5-operations-dashboard.md # 前置 Story 参考]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- 全部 328 测试通过，0 回归，0 失败

### Completion Notes List

- ✅ Task 1: AuditLog Prisma 模型已创建，包含 3 个索引（action, operatorId, createdAt），onDelete: SetNull 确保审计安全红线
- ✅ Task 2: adminAuditLogService.ts 实现 writeAuditLog（内部 try/catch 不阻塞主业务）+ listAuditLogs（支持 4 种筛选），11 个单元测试全部通过
- ✅ Task 3: 四个服务函数追加 AuditOperator 参数，对应路由 handler 从 req.admin 透传 operator，审计日志在操作成功后写入。所有现有测试已同步更新
- ✅ Task 4: 新建 auditLogs.ts 路由 + app.ts 注册，adminAuthMiddleware 保护，3 个路由测试通过
- ✅ Task 5: 新建 admin/src/api/auditLog.ts，遵循项目 axios 封装模式
- ✅ Task 6: AuditLogView.vue 完整实现：筛选区域（操作类型/操作人/时间范围）+ 分页表格 + 彩色 Tag + 分页控件
- ✅ 全量回归测试通过：41 个测试文件，328 个测试用例，0 失败

### File List

- **修改** `packages/server/prisma/schema.prisma` — 新增 AuditLog 模型 + Admin 关系字段
- **新建** `packages/server/prisma/migrations/20260323025713_add_audit_log/migration.sql` — Prisma 迁移文件
- **新建** `packages/server/src/services/adminAuditLogService.ts` — writeAuditLog + listAuditLogs
- **新建** `packages/server/src/services/adminAuditLogService.test.ts` — 11 个单元测试
- **修改** `packages/server/src/services/adminCdkService.ts` — 追加 operator 参数 + 审计日志写入
- **修改** `packages/server/src/services/adminCdkService.test.ts` — 更新测试适配新签名
- **修改** `packages/server/src/services/adminUserService.ts` — 追加 operator 参数 + 审计日志写入
- **修改** `packages/server/src/services/adminUserService.test.ts` — 更新测试适配新签名
- **修改** `packages/server/src/services/adminRoomService.ts` — 追加 operator 参数 + 审计日志写入
- **修改** `packages/server/src/services/adminRoomService.test.ts` — 更新测试适配新签名
- **修改** `packages/server/src/routes/admin/cdkCodes.ts` — 从 req.admin 构建 operator 透传
- **修改** `packages/server/src/routes/admin/cdkCodes.test.ts` — 更新测试断言
- **修改** `packages/server/src/routes/admin/users.ts` — 从 req.admin 构建 operator 透传
- **修改** `packages/server/src/routes/admin/users.test.ts` — 更新测试断言
- **修改** `packages/server/src/routes/admin/rooms.ts` — 从 req.admin 构建 operator 透传
- **修改** `packages/server/src/routes/admin/rooms.test.ts` — 更新测试断言
- **新建** `packages/server/src/routes/admin/auditLogs.ts` — GET / 分页查询
- **新建** `packages/server/src/routes/admin/auditLogs.test.ts` — 3 个路由测试
- **修改** `packages/server/src/app.ts` — 追加 adminAuditLogsRouter
- **新建** `packages/admin/src/api/auditLog.ts` — listAuditLogs API 封装
- **修改** `packages/admin/src/views/audit/AuditLogView.vue` — 完整实现审计日志页面
