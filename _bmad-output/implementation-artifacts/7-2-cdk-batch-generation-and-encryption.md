# Story 7.2: 卡密批量生成与加密格式

Status: review

## Story

As a 管理员,
I want 批量生成指定数量和时长的卡密，卡密格式使用加密规则,
So that 我可以安全地生产卡密用于销售分发。

## Acceptance Criteria (AC)

### AC1: 批量生成 API
```
Given 管理员已登录管理后台
When 调用 POST /api/admin/cdk-codes/generate（含 count、durationType）
Then 服务端使用加密规则生成卡密（格式 CDK-XXXX-XXXX-XXXX，含校验位）
And 所有卡密以同一 batchId（UUID）标识本次批次
And 批量写入数据库，status 初始为 unused
And 返回 { code: 200, data: { batchId, count, durationType, codes: string[] } }
```

### AC2: 卡密格式加密规则
```
Given 服务端生成卡密
When 使用加密规则
Then 每个卡密格式为 CDK-XXXX-XXXX-XXXX（12 有效字符 + 分隔符）
And 使用 crypto.randomInt 生成无模偏差的均匀随机索引
And 使用自定义字母表（排除易混淆字符 0/O/1/I/l）编码
And 最后一位为校验位（前 11 位的简单校验和 mod 字母表长度）
And 格式非简单随机字符串，含可验证的校验位
```

### AC3: 前端生成页面
```
Given 管理员在 CdkGenerateView.vue 页面
When 填写生成参数（数量、时长类型：1天/30天/90天）并点击"生成"
Then 调用生成 API 并展示结果
And 显示本次生成的 batchId、数量、时长类型
And 提供"复制全部卡密"按钮（一键复制到剪贴板）
```

### AC4: 输入校验与安全
```
Given 管理员填写生成参数
When count <= 0 或 count > 500 或 durationType 不在枚举范围
Then 服务端返回 400 VALIDATION_ERROR
And 前端表单校验阻止无效提交
```

## Tasks / Subtasks

- [x] Task 1: 服务端 CDK 生成逻辑 (AC: #1, #2)
  - [x] 1.1 新建 `packages/server/src/services/adminCdkService.ts`
  - [x] 1.2 实现 `generateCdkBatch(data: { count: number; durationType: CdkTimeType })` 函数
  - [x] 1.3 实现 `generateCdkCode()` 加密生成单个卡密（crypto.randomInt 无模偏差 + 自定义字母表 + 校验位）
  - [x] 1.4 实现 `validateCdkChecksum(code: string): boolean` 校验函数（导出到 shared 供后续复用）
  - [x] 1.5 批量 Prisma createMany 写入数据库

- [x] Task 2: 创建管理端卡密路由 (AC: #1, #4)
  - [x] 2.1 新建 `packages/server/src/routes/admin/cdkCodes.ts`
  - [x] 2.2 实现 `POST /generate` 路由（adminAuthMiddleware 保护）
  - [x] 2.3 输入校验（count 范围 1-500、durationType 枚举校验）
  - [x] 2.4 在 `app.ts` 中挂载到 `/api/admin/cdk-codes`

- [x] Task 3: 前端 API 封装 (AC: #3)
  - [x] 3.1 新建 `packages/admin/src/api/cdk.ts`
  - [x] 3.2 封装 `generateCdkBatch(count, durationType)` 函数

- [x] Task 4: 前端 CdkGenerateView.vue 实现 (AC: #3, #4)
  - [x] 4.1 实现 Element Plus 表单（数量输入 + 时长类型下拉选择 + 生成按钮）
  - [x] 4.2 表单验证（数量 1-500，时长类型必选）
  - [x] 4.3 生成结果展示区（batchId、数量、时长类型、卡密列表）
  - [x] 4.4 "复制全部卡密"按钮（navigator.clipboard.writeText + isSecureContext 安全检测降级）

- [x] Task 5: shared 包补充导出 (AC: #1)
  - [x] 5.1 确认 `CdkTimeType` 枚举包含 DAY_1/DAY_30/DAY_90 及对应 durationDays 映射
  - [x] 5.2 在 shared 中新增 `CDK_BATCH_MAX_COUNT = 500` 常量
  - [x] 5.3 确认 shared/index.ts 导出新增内容

- [x] Task 6: 编写测试 (AC: #1~#4)
  - [x] 6.1 `adminCdkService.test.ts` — 批量生成成功、格式校验、校验位验证、参数校验
  - [x] 6.2 `routes/admin/cdkCodes.test.ts` — 完整生成流程集成测试

## Dev Notes

### 关键架构决策

#### 1. 独立的 adminCdkService.ts（非复用 cdkService.ts）

已有的 `cdkService.ts` 负责**用户侧卡密激活**（activateCdk），管理端的**批量生成**是完全不同的业务领域。

| 维度 | cdkService.ts（用户侧） | adminCdkService.ts（管理侧） |
|------|------------------------|------------------------------|
| 职责 | 激活卡密、VIP 续期 | 批量生成卡密 |
| 调用者 | authMiddleware 保护的用户 API | adminAuthMiddleware 保护的管理 API |
| 数据操作 | 读取 + 更新单条 CdkCode | 批量创建 CdkCode |

**不要**在 cdkService.ts 里追加生成逻辑——保持职责单一。

#### 2. 卡密加密生成算法

```typescript
// packages/server/src/services/adminCdkService.ts
import crypto from 'node:crypto'

// 自定义字母表 — 排除易混淆字符: 0/O/1/I/l
const CDK_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'  // 31 个字符
const CDK_CHAR_COUNT = 31

/**
 * 生成单个加密卡密
 * 格式: CDK-XXXX-XXXX-XXXX（12 有效字符 + 3 分隔符 + 前缀）
 * 前 11 位: crypto.randomInt 均匀随机（无模偏差）
 * 第 12 位: 校验位（前 11 位字符在字母表中索引之和 mod 31）
 */
function generateCdkCode(): string {
  const chars: string[] = []
  let checksum = 0

  for (let i = 0; i < 11; i++) {
    // 🚨 必须使用 randomInt 杜绝模偏差（randomBytes % 31 会导致索引 0-7 概率偏高 12.5%）
    const idx = crypto.randomInt(0, CDK_CHAR_COUNT)
    chars.push(CDK_ALPHABET[idx])
    checksum += idx
  }

  // 校验位
  chars.push(CDK_ALPHABET[checksum % CDK_CHAR_COUNT])

  // 格式化: CDK-XXXX-XXXX-XXXX
  return `CDK-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`
}
```

**设计要点：**
- `crypto.randomInt(0, N)` — Node.js 内置密码学安全随机整数，内部使用拒绝采样（rejection sampling）彻底消除模偏差。**禁止使用 `randomBytes[i] % N`**（256 非 31 的整数倍，索引 0-7 概率偏高 12.5%，降低熵值）
- 31 字符字母表 — 排除 0/O/1/I/l 避免手抄/截图误认
- 校验位 — 简单 mod 校验和，可在客户端快速验证格式合法性（Story 7.3 查询时可用）
- 12 位有效字符 × 31 种选择 ≈ 31^11 ≈ 2.5×10^16 种可能，碰撞概率极低

#### 3. CdkTimeType 到 durationDays 映射

已有的 shared 类型 `CdkTimeType` 枚举:
```typescript
export enum CdkTimeType {
  DAY_1 = 'day_1',     // 1天
  DAY_30 = 'day_30',   // 30天
  DAY_90 = 'day_90',   // 90天
}
```

在 adminCdkService.ts 中定义映射:
```typescript
const CDK_DURATION_MAP: Record<CdkTimeType, number> = {
  [CdkTimeType.DAY_1]: 1,
  [CdkTimeType.DAY_30]: 30,
  [CdkTimeType.DAY_90]: 90,
}
```

#### 4. 批量生成核心函数

```typescript
import { v4 as uuidv4 } from 'uuid'
import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, CdkTimeType } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

const CDK_BATCH_MAX_COUNT = 500

interface GenerateBatchInput {
  count: number
  durationType: CdkTimeType
}

interface GenerateBatchResult {
  batchId: string
  count: number
  durationType: CdkTimeType
  codes: string[]
}

export async function generateCdkBatch(data: GenerateBatchInput): Promise<GenerateBatchResult> {
  const { count, durationType } = data

  // 1. 输入校验
  if (!count || count < 1 || count > CDK_BATCH_MAX_COUNT) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, `生成数量需在 1-${CDK_BATCH_MAX_COUNT} 之间`)
  }
  if (!Object.values(CdkTimeType).includes(durationType)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '无效的时长类型')
  }

  const durationDays = CDK_DURATION_MAP[durationType]
  const batchId = uuidv4()

  // 2. 生成卡密（含唯一性校验）
  const codesSet = new Set<string>()
  while (codesSet.size < count) {
    codesSet.add(generateCdkCode())
  }
  const codes = Array.from(codesSet)

  // 3. 批量写入数据库
  await prisma.cdkCode.createMany({
    data: codes.map(code => ({
      code,
      type: durationType,
      durationDays,
      batchId,
      status: 'unused',
    })),
  })

  logger.info(`CDK batch generated: batchId=${batchId}, count=${count}, type=${durationType}`)

  return { batchId, count, durationType, codes }
}
```

**重要注意事项：**
- `createMany` 是 Prisma 原生批量插入，性能远优于循环 `create`
- `Set<string>` 保证批次内无重复（31^11 碰撞概率极低但防御性编程）
- `uuid` 包项目中已有依赖（cdkService.ts 未使用但 package.json 中有）——如果没有，使用 `crypto.randomUUID()` 替代（Node.js 19+ 内置）

**检查 uuid 依赖：** 先检查 `packages/server/package.json` 是否包含 `uuid`。如果没有，使用 `crypto.randomUUID()` 替代 `uuidv4()`，无需额外安装。

#### 5. 管理端卡密路由

```typescript
// packages/server/src/routes/admin/cdkCodes.ts
import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import { generateCdkBatch } from '../../services/adminCdkService.js'

const router = Router()

// 所有 admin/cdk-codes 路由需要管理员鉴权
router.use(adminAuthMiddleware)

// POST /api/admin/cdk-codes/generate — 批量生成卡密
router.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await generateCdkBatch(req.body)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
```

**app.ts 挂载：**
```typescript
import adminCdkCodesRouter from './routes/admin/cdkCodes.js'
app.use('/api/admin/cdk-codes', adminCdkCodesRouter)
```

**路径命名：** 根据架构规范 `/api/admin/cdk-codes`（kebab-case 复数名词）。

#### 6. 前端 API 封装

```typescript
// packages/admin/src/api/cdk.ts
import request from './index'
import type { CdkTimeType } from '@drug-tracker/shared'

interface GenerateCdkResponse {
  code: 200
  data: {
    batchId: string
    count: number
    durationType: CdkTimeType
    codes: string[]
  }
}

export function generateCdkBatch(count: number, durationType: CdkTimeType): Promise<GenerateCdkResponse> {
  return request.post('/admin/cdk-codes/generate', { count, durationType })
}
```

**注意：** `request` 已配置 `baseURL: '/api'`，所以路径不含 `/api` 前缀。

#### 7. 前端 CdkGenerateView.vue 实现

```vue
<!-- packages/admin/src/views/cdk/CdkGenerateView.vue -->
<template>
  <div class="cdk-generate">
    <el-card>
      <template #header>
        <span>批量生成卡密</span>
      </template>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
        style="max-width: 500px"
      >
        <el-form-item label="生成数量" prop="count">
          <el-input-number
            v-model="form.count"
            :min="1"
            :max="500"
            :step="10"
            style="width: 200px"
          />
        </el-form-item>

        <el-form-item label="时长类型" prop="durationType">
          <el-select v-model="form.durationType" placeholder="请选择时长" style="width: 200px">
            <el-option label="1 天" value="day_1" />
            <el-option label="30 天" value="day_30" />
            <el-option label="90 天" value="day_90" />
          </el-select>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleGenerate">
            生成卡密
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 生成结果 -->
    <el-card v-if="result" style="margin-top: 16px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>生成结果</span>
          <el-button type="success" size="small" @click="handleCopyAll">
            复制全部卡密
          </el-button>
        </div>
      </template>

      <el-descriptions :column="3" border>
        <el-descriptions-item label="批次号">{{ result.batchId }}</el-descriptions-item>
        <el-descriptions-item label="数量">{{ result.count }}</el-descriptions-item>
        <el-descriptions-item label="时长类型">{{ durationLabel(result.durationType) }}</el-descriptions-item>
      </el-descriptions>

      <div style="margin-top: 16px; max-height: 400px; overflow-y: auto">
        <el-tag
          v-for="code in result.codes"
          :key="code"
          style="margin: 4px; font-family: monospace"
        >
          {{ code }}
        </el-tag>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { generateCdkBatch } from '@/api/cdk'
import type { CdkTimeType } from '@drug-tracker/shared'

const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  count: 10,
  durationType: '' as CdkTimeType | '',
})

const rules: FormRules = {
  count: [{ required: true, message: '请输入生成数量', trigger: 'blur' }],
  durationType: [{ required: true, message: '请选择时长类型', trigger: 'change' }],
}

interface GenerateResult {
  batchId: string
  count: number
  durationType: CdkTimeType
  codes: string[]
}

const result = ref<GenerateResult | null>(null)

function durationLabel(type: string): string {
  const map: Record<string, string> = { day_1: '1 天', day_30: '30 天', day_90: '90 天' }
  return map[type] || type
}

async function handleGenerate() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  result.value = null   // 🚨 致命防御：清空上次残留结果，防止错发旧卡密
  loading.value = true
  try {
    const res = await generateCdkBatch(form.count, form.durationType as CdkTimeType)
    result.value = res.data
    ElMessage.success(`成功生成 ${res.data.count} 个卡密`)
  } catch {
    // axios 响应拦截器已自动 ElMessage.error
  } finally {
    loading.value = false
  }
}

async function handleCopyAll() {
  if (!result.value) return
  const text = result.value.codes.join('\n')

  // 🚨 必须进行 API 存在性探测，防内网 HTTP 部署环境崩溃
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success('已复制全部卡密到剪贴板')
    } catch {
      ElMessage.error('复制失败，请手动选择复制')
    }
  } else {
    ElMessage.warning('当前网络环境非 HTTPS，请手动框选复制')
  }
}
</script>
```

**UI 约束：**
- 使用 Element Plus 组件（ElCard、ElForm、ElInputNumber、ElSelect、ElTag、ElDescriptions）
- 结果区域使用 ElTag 展示每个卡密（等宽字体 monospace 便于辨认）
- 最大高度 400px + 滚动条防止大量卡密撑爆页面
- "复制全部卡密"使用 `navigator.clipboard.writeText`（需 `isSecureContext` 探测 + 非安全上下文降级提示），每行一个卡密

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `schema.prisma` CdkCode 模型 | 已有完整模型 | **不修改** — code/type/durationDays/batchId/status 字段齐全 |
| `cdkService.ts` | 用户侧激活逻辑 | **不修改** — 管理端使用独立 service |
| `shared/types/cdk.ts` | 已有 CdkTimeType/CdkStatus 枚举 | **不修改** — 直接使用 |
| `shared/constants/errorCodes.ts` | 已有 VALIDATION_ERROR | **不修改** — 直接使用 |
| `shared/constants/limits.ts` | 已有 CDK 相关常量 | **修改** — 新增 CDK_BATCH_MAX_COUNT = 500 |
| `shared/index.ts` | 统一导出 | **可能修改** — 确认新增常量已导出 |
| `adminAuthMiddleware.ts` | Story 7.1 创建 | **不修改** — 直接使用（前置依赖） |
| `app.ts` | 已有路由挂载 | **修改** — 新增 adminCdkCodesRouter 挂载 |
| `admin/CdkGenerateView.vue` | el-empty 占位 | **修改** — 实现完整生成表单和结果展示 |
| `admin/api/index.ts` | axios 实例+拦截器 | **不修改** — 已有 admin_token 注入和 401 处理 |
| `admin/router/index.ts` | 已有 /cdk/generate 路由 | **不修改** — 路由已配置 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **新建** | `packages/server/src/services/adminCdkService.ts` | 批量生成核心逻辑（generateCdkBatch + generateCdkCode） |
| **新建** | `packages/server/src/routes/admin/cdkCodes.ts` | POST /generate 管理端卡密生成路由 |
| **修改** | `packages/server/src/app.ts` | 新增 adminCdkCodesRouter 路由挂载 |
| **修改** | `packages/shared/src/constants/limits.ts` | 新增 CDK_BATCH_MAX_COUNT = 500 |
| **修改** | `packages/admin/src/views/cdk/CdkGenerateView.vue` | 实现完整生成表单和结果展示 |
| **新建** | `packages/admin/src/api/cdk.ts` | generateCdkBatch API 封装 |
| **新建** | `packages/server/src/services/adminCdkService.test.ts` | 生成 service 单元测试 |
| **新建** | `packages/server/src/routes/admin/cdkCodes.test.ts` | 生成路由集成测试 |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）：**
```typescript
// ✅ 正确（服务端内部导入必须带 .js）
import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { logger } from '../config/logger.js'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
```

**2. AppError 错误模式：**
```typescript
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
throw new AppError(400, ErrorCode.VALIDATION_ERROR, '生成数量需在 1-500 之间')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await generateCdkBatch(req.body)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})
```

**4. 服务层模式（导出命名函数，非 class）：**
```typescript
export async function generateCdkBatch(data: GenerateBatchInput): Promise<GenerateBatchResult> { ... }
```

**5. Admin 路由中间件模式（router.use 全局挂载）：**
```typescript
// 参考 admin/drugs.ts 模式（Story 7.1 替换后）
router.use(adminAuthMiddleware)
```

**6. API 响应格式：**
```typescript
// 成功
{ code: 200, data: { batchId, count, durationType, codes } }
// 错误
{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }
```

**7. 前端 API 封装模式：**
```typescript
import request from './index'
export function generateCdkBatch(count: number, durationType: CdkTimeType): Promise<SomeResponse> {
  return request.post('/admin/cdk-codes/generate', { count, durationType })
}
```

**8. Node.js 内置模块导入：**
```typescript
import crypto from 'node:crypto'  // ✅ node: 前缀（ESM 最佳实践）
```

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 卡密碰撞（重复 code 写入） | **双重防护** — (1) Set 保证批次内无重复 (2) DB unique 索引兜底，createMany 遇重复会报错 |
| 未鉴权访问生成接口 | **致命** — 路由必须使用 `adminAuthMiddleware`，不能用 `authMiddleware` |
| 模偏差降低卡密熵值 | **致命** — **禁止** `randomBytes[i] % 31`（256 非 31 整数倍，索引 0-7 概率偏高 12.5%）。**必须** 使用 `crypto.randomInt(0, 31)` 拒绝采样消除偏差 |
| 重复发货（旧结果残留） | **致命** — `handleGenerate` 第一行必须 `result.value = null` 清空上次结果，防止请求失败时管理员误复制旧卡密 |
| uuid 依赖不存在 | **必须检查** — 先查 package.json，不存在则使用 `crypto.randomUUID()` 替代 |
| Prisma createMany 不支持 | **无风险** — MySQL + Prisma 支持 createMany，且 CdkCode 模型已存在 |
| 卡密格式前端显示乱码 | **已处理** — 使用 monospace 等宽字体 + ElTag 组件 |
| 生成数量过大导致超时 | **已限制** — 最大 500 个，createMany 批量插入性能足够 |
| 前端复制崩溃（非 HTTPS 内网环境） | **致命** — 内网 HTTP 部署时 `navigator.clipboard` 为 `undefined`，直接访问属性会白屏。**必须** 先检测 `navigator.clipboard && window.isSecureContext`，不满足则降级提示手动复制 |
| admin/drugs.ts 仍使用旧 authMiddleware | **Story 7.1 负责** — 本 Story 不修改，确认 7.1 已完成替换 |
| shared 常量未导出 | **必须** — 新增 CDK_BATCH_MAX_COUNT 后确认 shared/index.ts 包含导出 |
| batchId 泄露后可被枚举 | **无风险** — UUID v4 不可预测，且接口有 adminAuthMiddleware 保护 |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）
**测试执行目录：** `packages/server`

**adminCdkService.test.ts：**
1. 批量生成成功：指定 count=10, durationType=day_30，返回 10 个卡密 + batchId
2. 卡密格式验证：所有生成的卡密匹配 `CDK-XXXX-XXXX-XXXX` 正则
3. 校验位验证：每个卡密的最后一位是正确的校验位
4. 批次内无重复：10 个卡密互不相同
5. 参数校验 — count 为 0：返回 400
6. 参数校验 — count 超过 500：返回 400
7. 参数校验 — durationType 无效：返回 400
8. Prisma createMany 被正确调用（count 条记录、status=unused、正确 batchId）

**routes/admin/cdkCodes.test.ts：**
1. 完整生成流程：POST /api/admin/cdk-codes/generate → 200 + 结果
2. 未携带 Admin Token → 401
3. 无效参数 → 400

**Mock 策略：**
```typescript
// adminCdkService.test.ts
vi.mock('../config/database.js', () => ({
  prisma: { cdkCode: { createMany: vi.fn().mockResolvedValue({ count: 10 }) } }
}))
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), error: vi.fn() }
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **7.1** 管理员登录认证 | **前置依赖** | adminAuthMiddleware 由 7.1 创建，本 Story 直接使用 |
| **2.6** CDK 激活 VIP | **参考** | CdkCode 模型和 cdkService.ts 由 2.6 创建，本 Story 不修改已有代码 |
| **7.3** 卡密查询/导出/作废 | **后续 Story** | 7.3 将新增查询和作废端点，复用 adminCdkService 或新建函数 |
| **7.6** 审计日志 | **后续 Story** | 7.6 将为批量生成操作添加审计日志记录，本 Story 暂不实现审计 |

### 上一故事关键经验（来自 Story 7.1）

- **Admin 与 User 完全隔离**：Admin 使用独立 JWT payload（adminId + role: 'admin'）和 Redis key 前缀（admin:）
- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **服务层导出命名函数**（非 class）
- **路由 handler 模式**：try/catch + next(err)
- **adminAuthMiddleware 已创建**：验证 Admin JWT + Redis session 比对 + role='admin' 校验
- **app.ts 路由挂载**：`app.use('/api/admin/auth', adminAuthRouter)` — 本 Story 类推 `/api/admin/cdk-codes`
- **前端 API 封装**：`request.post('/admin/xxx', data)` — baseURL 已含 `/api`
- **禁止 any 类型**
- **co-located 测试**
- **从 `packages/server` 执行测试**

### Project Structure Notes

- `adminCdkService.ts` 新建在 `packages/server/src/services/` — 与 cdkService.ts 平级
- `routes/admin/cdkCodes.ts` 新建在 `packages/server/src/routes/admin/` — 与 admin/drugs.ts、admin/auth.ts 平级
- `admin/src/api/cdk.ts` 新建在管理后台 `src/api/` — 与 auth.ts、index.ts 平级
- `admin/CdkGenerateView.vue` 修改已有占位文件（位于 `src/views/cdk/`）
- `CDK_BATCH_MAX_COUNT` 追加到 `packages/shared/src/constants/limits.ts`

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 7.2: 卡密批量生成与加密格式]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-702 批量生成卡密]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-03 安全: CDK 加密生成支持批次作废]
- [Source: _bmad-output/planning-artifacts/architecture.md # routes/admin/cdkCodes.ts]
- [Source: _bmad-output/planning-artifacts/architecture.md # services/cdkService.ts]
- [Source: _bmad-output/planning-artifacts/architecture.md # types/cdk.ts — CdkCode/CdkBatch]
- [Source: _bmad-output/planning-artifacts/architecture.md # API Naming: kebab-case 复数名词]
- [Source: _bmad-output/planning-artifacts/architecture.md # 管理 API 需 Admin Token]
- [Source: packages/server/prisma/schema.prisma # CdkCode 模型（已有 code/type/durationDays/batchId/status 字段）]
- [Source: packages/server/src/services/cdkService.ts # 用户侧 activateCdk 模式参考]
- [Source: packages/shared/src/types/cdk.ts # CdkTimeType/CdkStatus 枚举]
- [Source: packages/shared/src/constants/errorCodes.ts # VALIDATION_ERROR]
- [Source: packages/shared/src/constants/limits.ts # CDK_MAX_ATTEMPTS 等现有常量]
- [Source: packages/admin/src/views/cdk/CdkGenerateView.vue # 占位页面]
- [Source: packages/admin/src/api/index.ts # axios 实例 baseURL='/api' + admin_token 注入]
- [Source: packages/admin/src/router/index.ts # /cdk/generate 路由已配置]
- [Source: _bmad-output/implementation-artifacts/7-1-admin-login-authentication.md # 前置 Story 参考]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

无调试问题，一次通过。

### Completion Notes List

- ✅ Task 1: 新建 `adminCdkService.ts`，实现 `generateCdkBatch`、`generateCdkCode`、`validateCdkChecksum` 三个函数。使用 `crypto.randomInt` 无模偏差 + 31 字符自定义字母表 + 校验位。使用 `crypto.randomUUID()` 替代 uuid 包（项目未安装 uuid）。
- ✅ Task 2: 新建 `routes/admin/cdkCodes.ts`，POST /generate 路由，adminAuthMiddleware 保护。修改 `app.ts` 挂载到 `/api/admin/cdk-codes`。
- ✅ Task 3: 新建 `admin/src/api/cdk.ts`，封装 `generateCdkBatch` API 调用。
- ✅ Task 4: 重写 `CdkGenerateView.vue`，实现 Element Plus 表单（数量 + 时长类型）、结果展示（batchId/数量/时长/卡密列表 ElTag）、复制全部卡密按钮（含 isSecureContext 安全检测降级）。
- ✅ Task 5: 在 `shared/constants/limits.ts` 新增 `CDK_BATCH_MAX_COUNT = 500`，shared/index.ts 已有通配导出无需修改。
- ✅ Task 6: 编写 18 个单元测试（adminCdkService.test.ts）+ 3 个集成测试（cdkCodes.test.ts），共 21 个新测试全部通过。全套件 232 测试零回归。

### Change Log

- 2026-03-23: Story 7.2 完整实现 — 服务端批量生成 + 加密卡密 + 管理端路由 + 前端页面 + 测试

### File List

- `drug-tracker/packages/server/src/services/adminCdkService.ts` — **新建** 批量生成核心逻辑
- `drug-tracker/packages/server/src/routes/admin/cdkCodes.ts` — **新建** 管理端卡密路由
- `drug-tracker/packages/server/src/app.ts` — **修改** 新增路由导入和挂载
- `drug-tracker/packages/shared/src/constants/limits.ts` — **修改** 新增 CDK_BATCH_MAX_COUNT
- `drug-tracker/packages/admin/src/api/cdk.ts` — **新建** 前端 API 封装
- `drug-tracker/packages/admin/src/views/cdk/CdkGenerateView.vue` — **修改** 实现完整生成页面
- `drug-tracker/packages/server/src/services/adminCdkService.test.ts` — **新建** 18 个单元测试
- `drug-tracker/packages/server/src/routes/admin/cdkCodes.test.ts` — **新建** 3 个集成测试
