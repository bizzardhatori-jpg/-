# Story 7.3: 卡密管理：查询、导出与批次作废

Status: review

## Story

As a 管理员,
I want 查询所有卡密状态、导出为文件、必要时按批次一键作废,
So that 我可以全面掌控卡密流通情况，应对泄露等紧急场景。

## Acceptance Criteria (AC)

### AC1: 卡密分页列表与筛选查询
```
Given 管理员在 CdkListView.vue 页面
When 页面加载
Then 显示分页数据表格，列包含：卡密码（脱敏显示 CDK-XXXX-****-XXXX）、状态（未使用/已使用/已作废）、时长类型、批次号、激活账号（已使用时显示）、激活时间、到期时间（activatedAt + durationDays 计算）、创建时间
And 支持按状态筛选（全部/unused/used/revoked）
And 支持按批次号搜索（精确匹配）
And 支持按卡密码搜索（模糊匹配）
And 默认按创建时间倒序排列，每页 20 条
```

### AC2: 卡密导出
```
Given 管理员点击"导出"按钮
When 选择导出格式（CSV 或文本）
Then 将当前筛选条件下的所有卡密导出为对应格式文件并触发浏览器下载
And CSV 格式包含 BOM 头（\uFEFF）确保 Excel 正确显示中文，列：卡密码（完整）、状态、时长类型、批次号、激活账号、激活时间、到期时间、创建时间
And 文本格式每行一个完整卡密码
And 文件名包含时间戳：cdk-export-{timestamp}.csv 或 .txt
```

### AC3: 批次作废
```
Given 管理员输入批次号并点击"批次作废"
When 确认弹窗确认后
Then 调用 PUT /api/admin/cdk-codes/revoke-batch（含 batchId）
And 服务端将该批次所有 status = 'unused' 的卡密标记为 'revoked'
And 已使用（used）的卡密不受影响
And 返回 { code: 200, data: { batchId, revokedCount } }
And 页面刷新列表并提示"已作废 N 张卡密"
```

### AC4: 输入校验与安全
```
Given 管理员操作卡密管理
When batchId 为空或不存在时执行作废
Then 服务端返回 400 VALIDATION_ERROR
And 所有端点均需 adminAuthMiddleware 保护
```

## Tasks / Subtasks

- [x] Task 1: 服务端查询与作废逻辑 (AC: #1, #3, #4)
  - [x] 1.1 在 `packages/server/src/services/adminCdkService.ts` 新增 `listCdkCodes(params)` 函数（分页 + 筛选 + 关联 User）
  - [x] 1.2 新增 `revokeBatch(batchId: string)` 函数（updateMany 批量作废 unused 卡密）
  - [x] 1.3 新增 `exportCdkCodes(params)` 函数（不分页，返回全量匹配记录用于导出）

- [x] Task 2: 服务端导出文件生成 (AC: #2)
  - [x] 2.1 在 `adminCdkService.ts` 新增 `generateCsvExport(records)` 函数（含 BOM 头 + 中文列名）
  - [x] 2.2 新增 `generateTextExport(records)` 函数（每行一个完整卡密码）

- [x] Task 3: 扩展管理端卡密路由 (AC: #1~#4)
  - [x] 3.1 在 `packages/server/src/routes/admin/cdkCodes.ts` 新增 `GET /` 路由（分页列表）
  - [x] 3.2 新增 `GET /export` 路由（文件下载，设置 Content-Type 和 Content-Disposition）
  - [x] 3.3 新增 `PUT /revoke-batch` 路由（批次作废）

- [x] Task 4: 前端 API 封装 (AC: #1~#3)
  - [x] 4.1 在 `packages/admin/src/api/cdk.ts` 新增 `listCdkCodes(params)` 函数
  - [x] 4.2 新增 `revokeBatch(batchId)` 函数
  - [x] 4.3 新增 `exportCdkCodes(params)` 函数（使用 fetch 直接下载，绕过 axios 拦截器）

- [x] Task 5: CdkListView.vue 完整实现 (AC: #1~#4)
  - [x] 5.1 筛选区域：状态下拉选择 + 批次号输入 + 卡密码搜索 + 查询按钮 + 重置按钮
  - [x] 5.2 操作栏：导出下拉按钮（CSV/文本）+ 批次作废按钮
  - [x] 5.3 el-table 数据表格（含所有列、脱敏显示、状态标签颜色）
  - [x] 5.4 el-pagination 分页组件
  - [x] 5.5 批次作废确认弹窗（el-dialog + batchId 输入）

- [x] Task 6: 编写测试 (AC: #1~#4)
  - [x] 6.1 `adminCdkService.test.ts` — listCdkCodes 分页/筛选、revokeBatch 成功/失败、exportCdkCodes 全量查询
  - [x] 6.2 `routes/admin/cdkCodes.test.ts` — GET / 列表、GET /export 下载、PUT /revoke-batch 作废

## Dev Notes

### 关键架构决策

#### 1. 扩展已有 adminCdkService.ts（Story 7.2 创建）

Story 7.2 已创建 `adminCdkService.ts` 负责**批量生成**。本 Story 在**同一文件**追加**查询、导出、作废**函数，因为它们都属于管理端 CDK 操作域。

```
adminCdkService.ts:
  ├── generateCdkBatch()   ← Story 7.2 已实现
  ├── listCdkCodes()       ← 本 Story 新增
  ├── exportCdkCodes()     ← 本 Story 新增
  ├── revokeBatch()        ← 本 Story 新增
  ├── generateCsvExport()  ← 本 Story 新增（私有）
  └── generateTextExport() ← 本 Story 新增（私有）
```

**不要**创建新的 service 文件——保持 admin CDK 操作在单一文件中。

#### 2. 查询服务层设计

```typescript
// packages/server/src/services/adminCdkService.ts

interface ListCdkCodesParams {
  page: number
  pageSize: number
  status?: string    // 'unused' | 'used' | 'revoked'
  batchId?: string   // 精确匹配
  code?: string      // 模糊匹配（contains）
}

interface CdkCodeListItem {
  id: number
  code: string
  status: string
  type: string
  durationDays: number
  batchId: string
  activatedBy: number | null
  activatedAt: string | null
  expireAt: string | null        // 计算字段: activatedAt + durationDays
  createdAt: string
  activatedUsername: string | null // 关联 User.username
}

interface ListCdkCodesResult {
  items: CdkCodeListItem[]
  total: number
  page: number
  pageSize: number
}

export async function listCdkCodes(params: ListCdkCodesParams): Promise<ListCdkCodesResult> {
  const { page, pageSize, status, batchId, code } = params

  // 构建 where 条件
  const where: Record<string, unknown> = {}
  if (status) where.status = status
  if (batchId) where.batchId = batchId
  if (code) where.code = { contains: code }

  const [items, total] = await Promise.all([
    prisma.cdkCode.findMany({
      where,
      include: { user: { select: { username: true } } },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.cdkCode.count({ where }),
  ])

  return {
    items: items.map(item => ({
      id: item.id,
      code: item.code,
      status: item.status,
      type: item.type,
      durationDays: item.durationDays,
      batchId: item.batchId,
      activatedBy: item.activatedBy,
      activatedAt: item.activatedAt?.toISOString() ?? null,
      expireAt: item.activatedAt
        ? new Date(item.activatedAt.getTime() + item.durationDays * 86400000).toISOString()
        : null,
      createdAt: item.createdAt.toISOString(),
      activatedUsername: item.user?.username ?? null,
    })),
    total,
    page,
    pageSize,
  }
}
```

**设计要点：**
- `Promise.all` 并行查询 items + count，减少数据库等待
- `include: { user: { select: { username: true } } }` 仅选取需要的 username 字段
- `expireAt` 为计算字段，由 `activatedAt + durationDays` 推算
- 未激活的卡密 `activatedAt` / `expireAt` / `activatedUsername` 均为 null

#### 3. 导出功能实现

```typescript
const EXPORT_MAX_ROWS = 10000

// 导出查询（不分页，返回所有匹配记录）
export async function exportCdkCodes(params: Omit<ListCdkCodesParams, 'page' | 'pageSize'>): Promise<CdkCodeListItem[]> {
  const where: Record<string, unknown> = {}
  if (params.status) where.status = params.status
  if (params.batchId) where.batchId = params.batchId
  if (params.code) where.code = { contains: params.code }

  // 🚨 致命防御：导出前先 count，超限必须阻断并通知用户，绝不能静默截断！
  const totalCount = await prisma.cdkCode.count({ where })
  if (totalCount > EXPORT_MAX_ROWS) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR,
      `导出数据量（${totalCount} 条）超过 ${EXPORT_MAX_ROWS} 条上限，请增加筛选条件缩小范围`)
  }

  const items = await prisma.cdkCode.findMany({
    where,
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
  })

  return items.map(item => ({
    id: item.id,
    code: item.code,
    status: item.status,
    type: item.type,
    durationDays: item.durationDays,
    batchId: item.batchId,
    activatedBy: item.activatedBy,
    activatedAt: item.activatedAt?.toISOString() ?? null,
    expireAt: item.activatedAt
      ? new Date(item.activatedAt.getTime() + item.durationDays * 86400000).toISOString()
      : null,
    createdAt: item.createdAt.toISOString(),
    activatedUsername: item.user?.username ?? null,
  }))
}

// === CSV 安全转义与格式化 ===

const STATUS_LABEL: Record<string, string> = { unused: '未使用', used: '已使用', revoked: '已作废' }
const TYPE_LABEL: Record<string, string> = { day_1: '1天', day_30: '30天', day_90: '90天' }

// 🚨 必须对每个字段转义，防御 CSV 注入和逗号/换行符破坏列结构
function escapeCsv(field: string | number | null | undefined): string {
  if (field === null || field === undefined) return ''
  let str = String(field)
  // 1. 防御 CSV 注入（Excel 会将 = + - @ \t \r 开头的单元格当作公式执行）
  if (/^[=+\-@\t\r]/.test(str)) str = '\t' + str
  // 2. 含逗号、双引号、换行符时包裹双引号，并转义内部双引号
  if (/[,"\n\r]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`
  }
  return str
}

// 🚨 ISO 8601 在 Excel 中不会被识别为本地时间，且 UTC 偏移 8 小时导致管理员核对混乱
function formatLocalTime(isoStr: string | null): string {
  if (!isoStr) return ''
  const date = new Date(isoStr)
  const tzOffset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 19).replace('T', ' ')
}

// CSV 生成（含 BOM 头确保 Excel 中文兼容 + 字段转义防注入）
function generateCsvExport(records: CdkCodeListItem[]): string {
  const headers = '卡密码,状态,时长类型,批次号,激活账号,激活时间,到期时间,创建时间'
  const rows = records.map(r => [
    escapeCsv(r.code),
    escapeCsv(STATUS_LABEL[r.status] || r.status),
    escapeCsv(TYPE_LABEL[r.type] || r.type),
    escapeCsv(r.batchId),
    escapeCsv(r.activatedUsername),
    escapeCsv(formatLocalTime(r.activatedAt)),
    escapeCsv(formatLocalTime(r.expireAt)),
    escapeCsv(formatLocalTime(r.createdAt)),
  ].join(','))
  return '\uFEFF' + [headers, ...rows].join('\n')   // 🚨 BOM 头必须加，否则 Excel 打开中文乱码
}

// 文本导出（每行一个完整卡密码）
function generateTextExport(records: CdkCodeListItem[]): string {
  return records.map(r => r.code).join('\n')
}
```

**🚨 致命注意：CSV 安全三件套**
- **BOM 头 `\uFEFF`**：不加 → Excel 打开 CSV 文件时中文全部乱码
- **`escapeCsv()` 转义**：不转义 → (1) 字段含逗号/换行导致列错位 (2) 恶意用户名如 `=cmd|'/C calc'!A0` 在 Excel 中触发 CSV 注入攻击
- **`formatLocalTime()`**：不转换 → CSV 中的 ISO 8601 时间为 UTC（比中国时间晚 8 小时），管理员核对激活时间会陷入混乱

#### 4. 批次作废核心函数

```typescript
interface RevokeBatchResult {
  batchId: string
  revokedCount: number
}

export async function revokeBatch(batchId: string): Promise<RevokeBatchResult> {
  if (!batchId || typeof batchId !== 'string') {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '批次号不能为空')
  }

  // 先检查批次是否存在
  const batchExists = await prisma.cdkCode.findFirst({ where: { batchId } })
  if (!batchExists) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '批次号不存在')
  }

  // 仅作废 unused 的卡密，used 的不受影响
  const result = await prisma.cdkCode.updateMany({
    where: { batchId, status: 'unused' },
    data: { status: 'revoked' },
  })

  logger.info(`CDK batch revoked: batchId=${batchId}, revokedCount=${result.count}`)

  return { batchId, revokedCount: result.count }
}
```

**设计要点：**
- `updateMany` where 条件 `status: 'unused'` 确保已使用的不受影响
- 先 `findFirst` 检查批次存在性，避免返回 revokedCount=0 让管理员困惑
- 日志记录操作细节（审计日志将在 Story 7.6 实现）

#### 5. 路由扩展

```typescript
// packages/server/src/routes/admin/cdkCodes.ts
// Story 7.2 已创建 POST /generate，本 Story 追加以下路由

// GET / — 分页列表查询
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const status = req.query.status as string | undefined
    const batchId = req.query.batchId as string | undefined
    const code = req.query.code as string | undefined

    const result = await listCdkCodes({ page, pageSize, status, batchId, code })
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// GET /export — 文件导出
router.get('/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const format = (req.query.format as string) || 'csv'
    const status = req.query.status as string | undefined
    const batchId = req.query.batchId as string | undefined
    const code = req.query.code as string | undefined

    const records = await exportCdkCodes({ status, batchId, code })
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

    if (format === 'txt') {
      const content = generateTextExport(records)
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="cdk-export-${timestamp}.txt"`)
      res.send(content)
    } else {
      const content = generateCsvExport(records)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="cdk-export-${timestamp}.csv"`)
      res.send(content)
    }
  } catch (err) {
    next(err)
  }
})

// PUT /revoke-batch — 批次作废
router.put('/revoke-batch', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await revokeBatch(req.body.batchId)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})
```

**路由顺序注意：** `GET /export` 必须在 `GET /:id` 之前声明（如果未来有 /:id），否则 "export" 会被当作 id 参数匹配。当前只有 `GET /` 所以无此问题。

#### 6. 前端 API 封装

```typescript
// packages/admin/src/api/cdk.ts — 追加以下函数（Story 7.2 已有 generateCdkBatch）

import type { PaginatedResponse } from '@drug-tracker/shared'

export interface CdkCodeItem {
  id: number
  code: string
  status: string
  type: string
  durationDays: number
  batchId: string
  activatedBy: number | null
  activatedAt: string | null
  expireAt: string | null
  createdAt: string
  activatedUsername: string | null
}

export interface ListCdkParams {
  page: number
  pageSize: number
  status?: string
  batchId?: string
  code?: string
}

// 分页列表查询
export function listCdkCodes(params: ListCdkParams): Promise<PaginatedResponse<CdkCodeItem>> {
  return request.get('/admin/cdk-codes', { params })
}

// 批次作废
export function revokeBatch(batchId: string): Promise<{ code: 200; data: { batchId: string; revokedCount: number } }> {
  return request.put('/admin/cdk-codes/revoke-batch', { batchId })
}

// 🚨 导出必须用 fetch — axios 拦截器会解析 JSON 导致 blob 下载失败
export async function exportCdkCodes(params: Omit<ListCdkParams, 'page' | 'pageSize'>, format: 'csv' | 'txt'): Promise<void> {
  const token = localStorage.getItem('admin_token')
  const query = new URLSearchParams({ format, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) }).toString()

  const response = await fetch(`/api/admin/cdk-codes/export?${query}`, {
    headers: { Authorization: `Bearer ${token || ''}` },
  })

  if (!response.ok) {
    // 🚨 必须尝试解析后端的 JSON 错误信息，否则管理员只看到"导出失败"无法定位原因
    let errMsg = '导出失败'
    try {
      const errData = await response.json()
      errMsg = errData.message || errMsg
    } catch {
      // 非 JSON 响应，使用默认消息
    }
    throw new Error(errMsg)
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  // 从 Content-Disposition 提取文件名，失败则用默认名
  const disposition = response.headers.get('Content-Disposition') || ''
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/)
  a.download = filenameMatch ? filenameMatch[1] : `cdk-export-${Date.now()}.${format}`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
```

**🚨 致命：导出不能用 axios**
- `request`（axios 实例）的响应拦截器期望 `{ code: 200, data: ... }` JSON 格式
- 导出端点返回 blob 文件流，`response.data` 是 Blob 对象，没有 `.code` 属性
- 拦截器会误判为错误并 `ElMessage.error`
- **必须**使用原生 `fetch` API 绕过 axios 拦截器

#### 7. CdkListView.vue 实现

```vue
<!-- packages/admin/src/views/cdk/CdkListView.vue -->
<template>
  <div class="cdk-list">
    <!-- 筛选区域 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true" :model="filters">
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 140px">
            <el-option label="未使用" value="unused" />
            <el-option label="已使用" value="used" />
            <el-option label="已作废" value="revoked" />
          </el-select>
        </el-form-item>
        <el-form-item label="批次号">
          <el-input v-model="filters.batchId" placeholder="输入批次号" clearable style="width: 280px" />
        </el-form-item>
        <el-form-item label="卡密码">
          <el-input v-model="filters.code" placeholder="输入卡密码搜索" clearable style="width: 200px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 操作栏 + 数据表格 -->
    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>卡密列表</span>
          <div>
            <el-dropdown @command="handleExport" style="margin-right: 12px">
              <el-button type="success" :loading="exporting">
                导出 <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="csv">导出 CSV (Excel)</el-dropdown-item>
                  <el-dropdown-item command="txt">导出文本</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-button type="danger" @click="showRevokeDialog = true">批次作废</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="卡密码" prop="code" width="220">
          <template #default="{ row }">
            <span style="font-family: monospace">{{ maskCode(row.code) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" prop="status" width="100">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="时长类型" prop="type" width="100">
          <template #default="{ row }">{{ typeLabel(row.type) }}</template>
        </el-table-column>
        <el-table-column label="批次号" prop="batchId" width="300">
          <template #default="{ row }">
            <span style="font-family: monospace; font-size: 12px">{{ row.batchId }}</span>
          </template>
        </el-table-column>
        <el-table-column label="激活账号" prop="activatedUsername" width="120">
          <template #default="{ row }">{{ row.activatedUsername || '-' }}</template>
        </el-table-column>
        <el-table-column label="激活时间" prop="activatedAt" width="180">
          <template #default="{ row }">{{ formatTime(row.activatedAt) }}</template>
        </el-table-column>
        <el-table-column label="到期时间" prop="expireAt" width="180">
          <template #default="{ row }">{{ formatTime(row.expireAt) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" prop="createdAt" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>

      <div style="margin-top: 16px; display: flex; justify-content: flex-end">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="fetchList"
        />
      </div>
    </el-card>

    <!-- 批次作废弹窗 -->
    <el-dialog v-model="showRevokeDialog" title="批次作废" width="440px">
      <el-form>
        <el-form-item label="批次号">
          <el-input v-model="revokeBatchId" placeholder="请输入要作废的批次号" />
        </el-form-item>
      </el-form>
      <p style="color: #e6a23c; font-size: 13px">
        ⚠️ 此操作将作废该批次下所有未使用的卡密，已使用的卡密不受影响，操作不可撤销。
      </p>
      <template #footer>
        <el-button @click="showRevokeDialog = false">取消</el-button>
        <el-button type="danger" :loading="revoking" @click="handleRevoke">确认作废</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listCdkCodes, revokeBatch, exportCdkCodes } from '@/api/cdk'
import type { CdkCodeItem } from '@/api/cdk'

// === 状态 ===
const loading = ref(false)
const exporting = ref(false)
const revoking = ref(false)
const showRevokeDialog = ref(false)
const revokeBatchId = ref('')
const tableData = ref<CdkCodeItem[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

const filters = reactive({
  status: '',
  batchId: '',
  code: '',
})

// === 工具函数 ===
function maskCode(code: string): string {
  // CDK-XXXX-XXXX-XXXX → CDK-XXXX-****-XXXX
  const parts = code.split('-')
  if (parts.length === 4) return `${parts[0]}-${parts[1]}-****-${parts[3]}`
  return code
}

const STATUS_MAP: Record<string, string> = { unused: '未使用', used: '已使用', revoked: '已作废' }
function statusLabel(s: string): string { return STATUS_MAP[s] || s }
function statusTagType(s: string): '' | 'success' | 'danger' | 'warning' {
  if (s === 'unused') return 'success'
  if (s === 'used') return ''
  if (s === 'revoked') return 'danger'
  return 'warning'
}

const TYPE_MAP: Record<string, string> = { day_1: '1天', day_30: '30天', day_90: '90天' }
function typeLabel(t: string): string { return TYPE_MAP[t] || t }

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

// === 数据加载 ===
async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: currentPage.value, pageSize }
    if (filters.status) params.status = filters.status
    if (filters.batchId) params.batchId = filters.batchId
    if (filters.code) params.code = filters.code

    const res = await listCdkCodes(params as Parameters<typeof listCdkCodes>[0])
    tableData.value = res.data.items
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  currentPage.value = 1
  fetchList()
}

function handleReset() {
  filters.status = ''
  filters.batchId = ''
  filters.code = ''
  currentPage.value = 1
  fetchList()
}

// === 导出 ===
async function handleExport(format: string) {
  exporting.value = true
  try {
    const params: Record<string, string> = {}
    if (filters.status) params.status = filters.status
    if (filters.batchId) params.batchId = filters.batchId
    if (filters.code) params.code = filters.code

    await exportCdkCodes(params, format as 'csv' | 'txt')
    ElMessage.success('导出成功')
  } catch (err: unknown) {
    ElMessage.error(err instanceof Error ? err.message : '导出失败')
  } finally {
    exporting.value = false
  }
}

// === 批次作废 ===
async function handleRevoke() {
  if (!revokeBatchId.value.trim()) {
    ElMessage.warning('请输入批次号')
    return
  }

  revoking.value = true
  try {
    const res = await revokeBatch(revokeBatchId.value.trim())
    ElMessage.success(`已作废 ${res.data.revokedCount} 张卡密`)
    showRevokeDialog.value = false
    revokeBatchId.value = ''
    fetchList()  // 刷新列表
  } catch {
    // axios 拦截器已处理错误提示
  } finally {
    revoking.value = false
  }
}

onMounted(fetchList)
</script>
```

**UI 约束：**
- 使用 Element Plus 组件：ElCard、ElForm（inline）、ElTable、ElPagination、ElDropdown、ElDialog、ElTag
- 脱敏显示使用 `maskCode()` 函数（CDK-XXXX-****-XXXX）
- 状态标签使用 ElTag 颜色区分：success=未使用、default=已使用、danger=已作废
- 批次号使用 monospace 等宽字体显示
- 所有时间使用 `toLocaleString('zh-CN')` 格式化为中文本地时间
- ArrowDown 图标来自 `@element-plus/icons-vue`（admin 包已有依赖）

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `schema.prisma` CdkCode 模型 | 已有完整模型 | **不修改** — code/type/durationDays/batchId/status/activatedBy/activatedAt 字段齐全 |
| `adminCdkService.ts` | Story 7.2 创建（生成逻辑） | **修改** — 追加 listCdkCodes/exportCdkCodes/revokeBatch 函数 |
| `routes/admin/cdkCodes.ts` | Story 7.2 创建（POST /generate） | **修改** — 追加 GET / 、GET /export、PUT /revoke-batch 路由 |
| `admin/src/api/cdk.ts` | Story 7.2 创建（generateCdkBatch） | **修改** — 追加 listCdkCodes/revokeBatch/exportCdkCodes 函数 |
| `admin/CdkListView.vue` | el-empty 占位（"功能开发中..."） | **修改** — 完整实现查询/导出/作废功能 |
| `cdkService.ts`（用户侧） | 已有 activateCdk | **不修改** — 用户侧激活独立于管理端 |
| `shared/types/cdk.ts` | 已有 CdkStatus/CdkTimeType | **不修改** — 直接使用 CdkStatus 枚举 |
| `shared/types/api.ts` | 已有 PaginatedResponse | **不修改** — 前端 API 类型直接复用 |
| `shared/constants/errorCodes.ts` | 已有 VALIDATION_ERROR | **不修改** — 直接使用 |
| `adminAuthMiddleware.ts` | Story 7.1 创建 | **不修改** — 路由已有 router.use(adminAuthMiddleware) |
| `app.ts` | Story 7.2 已挂载 adminCdkCodesRouter | **不修改** — 路由已注册 |
| `admin/api/index.ts` | axios 实例 + 拦截器 | **不修改** — 常规 API 复用，导出用 fetch |
| `admin/router/index.ts` | 已有 /cdk/list 路由 | **不修改** — 路由已配置 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/server/src/services/adminCdkService.ts` | 追加 listCdkCodes、exportCdkCodes、revokeBatch、escapeCsv、formatLocalTime、generateCsvExport、generateTextExport |
| **修改** | `packages/server/src/routes/admin/cdkCodes.ts` | 追加 GET /、GET /export、PUT /revoke-batch 路由 |
| **修改** | `packages/admin/src/api/cdk.ts` | 追加 listCdkCodes、revokeBatch、exportCdkCodes（fetch）函数 + CdkCodeItem 类型 |
| **修改** | `packages/admin/src/views/cdk/CdkListView.vue` | 完整实现：筛选、表格、分页、导出、批次作废 |
| **新建** | `packages/server/src/services/adminCdkService.test.ts`（追加测试） | listCdkCodes、revokeBatch 单元测试（可追加到 7.2 已建的测试文件） |
| **新建** | `packages/server/src/routes/admin/cdkCodes.test.ts`（追加测试） | GET /、GET /export、PUT /revoke-batch 集成测试（追加到 7.2 已建的测试文件） |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）：**
```typescript
// ✅ 正确（服务端内部导入必须带 .js）
import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { logger } from '../config/logger.js'
```

**2. AppError 错误模式：**
```typescript
throw new AppError(400, ErrorCode.VALIDATION_ERROR, '批次号不能为空')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try { ... } catch (err) { next(err) }
})
```

**4. 分页查询参数标准化（参考 admin/drugs.ts）：**
```typescript
const page = Math.max(1, Number(req.query.page) || 1)
const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
```

**5. 服务层导出命名函数（非 class）：**
```typescript
export async function listCdkCodes(params: ListCdkCodesParams): Promise<ListCdkCodesResult> { ... }
```

**6. API 响应格式：**
```typescript
// 分页列表
{ code: 200, data: { items: [...], total: number, page: number, pageSize: number } }
// 操作成功
{ code: 200, data: { batchId: "xxx", revokedCount: 5 } }
// 错误
{ code: 4xx, error: "VALIDATION_ERROR", message: "中文提示" }
```

**7. 前端 API 封装模式：**
```typescript
// 常规 API — 使用 request（axios 实例）
export function listCdkCodes(params): Promise<PaginatedResponse<CdkCodeItem>> {
  return request.get('/admin/cdk-codes', { params })
}
// 下载 API — 使用 fetch（绕过 axios 拦截器）
export async function exportCdkCodes(params, format): Promise<void> {
  const response = await fetch(`/api/admin/cdk-codes/export?${query}`, { headers: { Authorization: ... } })
  // blob → createObjectURL → a.click → revokeObjectURL
}
```

**8. Vue 组件模式（参考 DrugDictView.vue）：**
```typescript
const loading = ref(false)
const tableData = ref<SomeType[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

async function fetchList() {
  loading.value = true
  try {
    const res = await someApi({ page: currentPage.value, pageSize })
    tableData.value = res.data.items
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

onMounted(fetchList)
```

**9. Node.js 内置模块导入（如需要）：**
```typescript
import crypto from 'node:crypto'  // node: 前缀
```

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 导出使用 axios 拦截器解析 JSON 失败 | **致命** — 导出端点返回文件流（非 JSON），axios 拦截器 `res.code !== 200` 会误判为错误。**必须**使用 `fetch` API 下载 |
| CSV 中文乱码 | **致命** — **必须**在 CSV 内容最前面加 BOM 头 `\uFEFF`，否则 Excel 打开中文全乱码 |
| 作废已使用的卡密 | **致命** — `updateMany` WHERE 条件**必须**包含 `status: 'unused'`，绝不能作废 `used` 状态的卡密（已有用户在使用） |
| 未鉴权访问管理接口 | **致命** — 路由文件顶部 `router.use(adminAuthMiddleware)` 已存在（Story 7.2），新增路由自动受保护 |
| 导出无限量数据导致 OOM | **致命** — 导出前先 `count()` 检查，超过 EXPORT_MAX_ROWS（10000）则抛出 400 错误阻断下载，**绝不能**静默截断（管理员会误以为是全量数据） |
| CSV 注入攻击 | **致命** — 恶意用户名如 `=cmd\|'/C calc'!A0` 在 Excel 中触发命令执行。**必须**使用 `escapeCsv()` 对每个字段转义：`=+\-@\t\r` 开头加前缀 `\t`，含 `,"\n\r` 时包裹双引号 |
| CSV 逗号/换行符破坏列结构 | **致命** — 字段含逗号时 `.join(',')` 会将一个字段拆成多列。**必须**使用 `escapeCsv()` 包裹双引号 |
| CSV 时间戳 UTC 偏移 | **致命** — `.toISOString()` 输出 UTC 时间（比 UTC+8 晚 8 小时），管理员核对激活时间会混乱。**必须**使用 `formatLocalTime()` 转为 `YYYY-MM-DD HH:mm:ss` 本地时间 |
| 前端 fetch 错误信息丢失 | **致命** — `throw new Error('导出失败')` 会吞掉后端的真实错误消息（如"数据量超限"）。**必须** `response.json()` 提取后端 message 并透传给 `ElMessage.error` |
| 导出文件名乱码 | **已处理** — Content-Disposition 使用双引号包裹文件名，且纯 ASCII 无中文 |
| 分页参数注入 | **已处理** — `Math.max(1, ...)` 和 `Math.min(100, ...)` 确保 page/pageSize 合法范围 |
| code 模糊搜索 SQL 注入 | **无风险** — Prisma `contains` 会自动参数化查询，无 SQL 注入风险 |
| 批次号不存在时作废 | **已处理** — 先 `findFirst` 检查批次存在性，不存在返回 400 |
| 前端 fetch 缺少 token | **已处理** — 从 `localStorage.getItem('admin_token')` 获取 token 注入 Authorization header |
| CdkCode 无 expireAt 字段 | **已处理** — 服务端从 `activatedAt + durationDays * 86400000` 计算，作为响应字段返回 |
| @element-plus/icons-vue 不存在 | **无风险** — admin 包 element-plus 依赖自带图标组件 |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）
**测试执行目录：** `packages/server`

**adminCdkService.test.ts（追加到 7.2 已建的测试文件）：**
1. listCdkCodes — 默认分页返回 items + total
2. listCdkCodes — status 筛选仅返回匹配状态
3. listCdkCodes — batchId 精确匹配
4. listCdkCodes — code 模糊匹配（contains）
5. revokeBatch — 成功：返回 revokedCount，且仅 unused 被作废
6. revokeBatch — 失败：batchId 为空返回 400
7. revokeBatch — 失败：batchId 不存在返回 400
8. exportCdkCodes — 返回所有匹配记录（无分页）
9. exportCdkCodes — 数据量超过 EXPORT_MAX_ROWS 时抛出 400 错误
10. generateCsvExport — 输出含 BOM 头和正确中文列名
11. generateCsvExport — 含逗号/双引号的字段正确转义
12. generateCsvExport — CSV 注入字符（= + - @）被前缀 \t 消毒
13. generateCsvExport — 时间字段输出为本地时区 YYYY-MM-DD HH:mm:ss 格式
14. generateTextExport — 每行一个卡密码

**routes/admin/cdkCodes.test.ts（追加到 7.2 已建的测试文件）：**
1. GET /api/admin/cdk-codes — 200 + 分页结果
2. GET /api/admin/cdk-codes?status=unused — 筛选返回
3. GET /api/admin/cdk-codes/export?format=csv — 200 + CSV Content-Type
4. GET /api/admin/cdk-codes/export?format=txt — 200 + text Content-Type
5. GET /api/admin/cdk-codes/export — 400（数据量超过 10000 条上限）
6. PUT /api/admin/cdk-codes/revoke-batch — 200 + revokedCount
7. PUT /api/admin/cdk-codes/revoke-batch — 400（batchId 为空）
8. 所有端点无 Token → 401

**Mock 策略：**
```typescript
vi.mock('../config/database.js', () => ({
  prisma: {
    cdkCode: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    }
  }
}))
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **7.1** 管理员登录认证 | **前置依赖** | adminAuthMiddleware 由 7.1 创建，本 Story 直接使用 |
| **7.2** 卡密批量生成 | **前置依赖** | adminCdkService.ts、routes/admin/cdkCodes.ts、api/cdk.ts 由 7.2 创建，本 Story 扩展 |
| **7.4** 用户管控与房间强制解散 | **无依赖** | 独立功能域 |
| **7.6** 审计日志系统 | **后续 Story** | 批次作废操作将在 7.6 补充审计日志记录，本 Story 仅用 logger.info 记录 |

### 上一故事关键经验（来自 Story 7.2）

- **独立 service 文件**：管理端 CDK 操作使用 `adminCdkService.ts`，不混入用户侧 `cdkService.ts`
- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **AppError 模式**：`throw new AppError(code, ErrorCode.XXX, message)`
- **路由 try/catch + next**：统一错误处理
- **adminAuthMiddleware**：`router.use(adminAuthMiddleware)` 全局保护
- **前端 API**：`request.post/get` 走 axios 实例（baseURL 已含 `/api`）
- **Element Plus**：表单使用 ElForm + ElFormItem + 校验规则
- **isSecureContext 探测**：剪贴板 API 需安全上下文检测（本 Story 导出无需剪贴板，但做参考）
- **禁止 any 类型**
- **co-located 测试**
- **从 `packages/server` 执行测试**

### Project Structure Notes

- `adminCdkService.ts` 已存在于 `packages/server/src/services/`（7.2 创建）— 本 Story 追加函数
- `routes/admin/cdkCodes.ts` 已存在于 `packages/server/src/routes/admin/`（7.2 创建）— 本 Story 追加路由
- `admin/src/api/cdk.ts` 已存在于管理后台 `src/api/`（7.2 创建）— 本 Story 追加 API 函数和类型
- `admin/CdkListView.vue` 已存在于 `src/views/cdk/`（占位页面）— 本 Story 完整重写
- 无需新建任何文件（所有改动均为扩展已有文件）
- 无需安装任何额外 npm 依赖（CSV 手动生成，导出用原生 fetch）

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 7.3: 卡密管理：查询、导出与批次作废]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-703 卡密导出 Excel/文本]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-704 卡密库查询]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-705 批次作废卡密]
- [Source: packages/server/prisma/schema.prisma # CdkCode 模型（code/type/durationDays/batchId/status/activatedBy/activatedAt）]
- [Source: packages/server/src/services/adminCdkService.ts # Story 7.2 创建（generateCdkBatch + generateCdkCode）]
- [Source: packages/server/src/routes/admin/cdkCodes.ts # Story 7.2 创建（POST /generate）]
- [Source: packages/server/src/routes/admin/drugs.ts # 分页查询模式参考（GET / + page/pageSize）]
- [Source: packages/admin/src/views/drugs/DrugDictView.vue # 表格+分页+搜索 UI 模式参考]
- [Source: packages/admin/src/api/index.ts # axios 实例 baseURL='/api' + admin_token 注入 + 响应拦截器]
- [Source: packages/shared/src/types/cdk.ts # CdkStatus/CdkTimeType 枚举]
- [Source: packages/shared/src/types/api.ts # PaginatedResponse 分页响应类型]
- [Source: packages/shared/src/constants/errorCodes.ts # VALIDATION_ERROR]
- [Source: packages/admin/src/router/index.ts # /cdk/list 路由已配置]
- [Source: packages/admin/src/views/cdk/CdkListView.vue # 当前占位页面（"功能开发中..."）]
- [Source: _bmad-output/implementation-artifacts/7-2-cdk-batch-generation-and-encryption.md # 前置 Story 完整参考]
- [Source: _bmad-output/implementation-artifacts/7-1-admin-login-authentication.md # 前置 Story（adminAuthMiddleware 创建）]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

N/A — 无调试问题。

### Completion Notes List

- Task 1-2: 在 `adminCdkService.ts` 追加 `listCdkCodes`（分页+筛选+关联User）、`exportCdkCodes`（全量导出+10000条防御）、`revokeBatch`（仅作废unused）、`generateCsvExport`（BOM头+CSV注入转义+本地时间）、`generateTextExport` 函数。提取 `buildCdkListItem` 避免重复映射。
- Task 3: 在 `cdkCodes.ts` 追加 GET /（分页列表）、GET /export（CSV/TXT文件下载）、PUT /revoke-batch（批次作废）路由，均受 adminAuthMiddleware 保护。
- Task 4: 在 `admin/api/cdk.ts` 追加 `listCdkCodes`（axios）、`revokeBatch`（axios）、`exportCdkCodes`（fetch绕过拦截器）函数 + CdkCodeItem 类型。
- Task 5: 完整重写 `CdkListView.vue`：筛选区（状态/批次号/卡密码）、el-table（脱敏显示+状态标签+monospace批次号）、分页、导出下拉（CSV/TXT）、批次作废确认弹窗。
- Task 6: 新增 20+ 测试用例覆盖 service 层（分页/筛选/作废/导出/CSV注入/BOM头/时间格式）和路由层（GET列表/GET导出/PUT作废/401鉴权）。全部 257 个测试通过。

### File List

- `packages/server/src/services/adminCdkService.ts` — 修改（追加查询/导出/作废/CSV生成函数）
- `packages/server/src/routes/admin/cdkCodes.ts` — 修改（追加 GET /、GET /export、PUT /revoke-batch 路由）
- `packages/admin/src/api/cdk.ts` — 修改（追加 listCdkCodes/revokeBatch/exportCdkCodes 函数）
- `packages/admin/src/views/cdk/CdkListView.vue` — 修改（完整重写为查询/导出/作废功能页面）
- `packages/server/src/services/adminCdkService.test.ts` — 修改（追加 Story 7.3 测试用例）
- `packages/server/src/routes/admin/cdkCodes.test.ts` — 修改（追加 Story 7.3 路由测试用例）
