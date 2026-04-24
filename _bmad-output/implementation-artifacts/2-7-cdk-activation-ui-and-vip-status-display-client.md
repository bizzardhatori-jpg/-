# Story 2.7: CDK 激活界面与 VIP 状态展示（客户端）

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 玩家,
I want 在客户端输入卡密激活 VIP 并清楚看到我的 VIP 状态,
So that 我知道自己的 VIP 是否有效以及还剩多少时间。

## Acceptance Criteria

1. **AC-1: CdkInput 组件渲染（UX-DR13）**
   Given 用户已登录
   When CdkInput.vue 组件渲染
   Then 显示卡密输入框 + "激活"按钮，嵌入个人信息区域

2. **AC-2: CDK 激活成功**
   Given 用户输入卡密并点击"激活"
   When `POST /api/auth/activate-cdk` 返回成功
   Then auth Store 更新 token（新签发）、isVip = true 和 vipExpireAt
   And token 同时持久化至 Electron 本地存储
   And 界面展示"VIP"标识及剩余有效时长（如"VIP 剩余 28 天"）
   And 成功 Toast 提示"VIP 激活成功"

3. **AC-3: CDK 激活失败**
   Given 激活请求返回错误（卡密无效/已使用/被锁定）
   When 客户端收到错误响应
   Then Toast 显示服务端返回的 message 文本
   And 输入框边框变为 #f44336 错误态

4. **AC-4: VIP 过期横幅（UX-DR14）**
   Given 当前用户 VIP 已过期（`vipExpireAt < now()`）
   When VipBanner.vue 组件渲染
   Then 显示全宽警告横幅：背景色 #FFF2F0、边框色 #FFCCC7、文字色 #F5222D、font-weight 600，内容"VIP 已过期，请续费"
   And 右侧"立即激活"按钮点击后拉起 CdkInput 输入框

5. **AC-5: VIP 有效时横幅不渲染**
   Given 当前用户 VIP 有效
   When 检查 VipBanner 渲染条件
   Then 横幅不渲染（v-if 控制）

## Tasks / Subtasks

- [x] **Task 1: 增强 auth Store — 添加 CDK 激活 action 和 VIP 计算** (AC: #2)
  - [x] 1.1 添加 `activateCdk(cdkCode: string)` action：调用 `POST /api/auth/activate-cdk`
  - [x] 1.2 成功后用返回的新 token 覆盖 `token.value`，用返回的 isVip/vipExpireAt 更新 `user.value`
  - [x] 1.3 调用 `saveToStorage()` 持久化新 token 和 user 信息到 Electron
  - [x] 1.4 添加 `vipExpireAt` computed getter
  - [x] 1.5 添加 `vipRemainingDays` computed getter：计算 VIP 剩余天数（向下取整），过期返回 0
  - [x] 1.6 添加 `isVipExpired` computed getter：isVip 曾为 true 但 vipExpireAt < now()
  - [x] 1.7 添加 `vipDisplayStatus` computed getter：`> 0 天` → "剩余 X 天"，`< 1 天但未过期` → "剩余不足 1 天"，过期 → "已过期"
  - [x] 1.8 **致命：** 引入响应式时间 `currentTime` ref（setInterval 每分钟更新），所有 VIP 时间 computed 必须依赖 `currentTime.value` 而非 `Date.now()`，否则跨午夜过期无法实时触发横幅

- [x] **Task 2: 创建 CdkInput.vue 组件** (AC: #1, #2, #3)
  - [x] 2.1 在 `features/auth/` 目录下创建 `CdkInput.vue`
  - [x] 2.2 卡密输入框 + "激活"按钮，遵循已有表单样式（参考 RegisterForm.vue 模式）
  - [x] 2.3 提交时非空校验：空值显示"请输入卡密"
  - [x] 2.4 提交前数据清洗：`cdkCode.trim().toUpperCase()`（玩家从微信/QQ 复制常带空格或小写）
  - [x] 2.5 调用 `authStore.activateCdk(sanitizedCode)`
  - [x] 2.5 成功：toast.success("VIP 激活成功")，清空输入框
  - [x] 2.6 失败：toast.error(服务端 message)，输入框边框 #f44336
  - [x] 2.7 Loading 状态：按钮 spinner + disabled

- [x] **Task 3: 创建 VipBanner.vue 组件** (AC: #4, #5)
  - [x] 3.1 在 `shared/components/` 目录下创建 `VipBanner.vue`
  - [x] 3.2 仅当 `authStore.isVipExpired` 为 true 时渲染（v-if）
  - [x] 3.3 全宽横幅样式：bg #FFF2F0、border #FFCCC7、text #F5222D、font-weight 600
  - [x] 3.4 内容"VIP 已过期，请续费"，右侧"立即激活"按钮
  - [x] 3.5 点击"立即激活" → emit 事件或直接显示 CdkInput 组件

- [x] **Task 4: 创建 VipStatusBadge.vue 组件** (AC: #2)
  - [x] 4.1 在 `shared/components/` 目录下创建 `VipStatusBadge.vue`
  - [x] 4.2 VIP 有效时显示 `authStore.vipDisplayStatus`（"剩余 X 天" 或 "剩余不足 1 天"）
  - [x] 4.3 非 VIP 或已过期时不渲染

- [x] **Task 5: 创建临时测试页面验收** (AC: #1~#5)
  - [x] 5.1 在 LobbyPage.vue 中临时集成 VipBanner + CdkInput + VipStatusBadge 进行可视化验收
  - [x] 5.2 注意：正式嵌入 LobbyLayout.vue 的布局集成留待 Epic 3

- [x] **Task 6: 测试** (AC: #1~#5)
  - [x] 6.1 CdkInput.vue 组件测试：渲染、非空校验、成功激活、失败处理、loading 状态
  - [x] 6.2 VipBanner.vue 组件测试：过期时渲染、有效时不渲染、点击"立即激活"
  - [x] 6.3 auth store 测试：activateCdk action、vipRemainingDays 计算、isVipExpired 计算

## Dev Notes

### 前一个 Story 的关键经验（Story 2.6）

Story 2.6 实现了服务端 CDK 激活 API，以下是直接影响本 Story 的关键信息：

| 经验 | 对本 Story 的影响 |
|------|------------------|
| API: `POST /api/auth/activate-cdk` body `{ cdkCode }` | CdkInput 提交时调用此端点 |
| 成功响应: `{ code: 200, data: { token, isVip, vipExpireAt } }` | auth store 必须用新 token 覆盖旧 token 并持久化 |
| 失败响应: CDK_INVALID / CDK_USED / CDK_LOCKED | Toast 显示 message 字段 |
| **JWT 重签机制**: 激活成功返回新 token（isVip=true） | 客户端必须替换旧 token，否则后续请求仍认为非 VIP |

### 已有代码模式（必须遵循）

**1. auth Store 当前结构（需增强）：**

```typescript
// stores/auth.ts — 当前暴露的接口
return {
  token, user, isVip, userId, isAuthenticated,
  login, setToken, clearAuth, loadFromStorage
}
```

需新增：`activateCdk`、`vipExpireAt`、`vipRemainingDays`、`isVipExpired`、`vipDisplayStatus`、`currentTime`（内部响应式时间源）

**2. activateCdk action 实现：**

```typescript
interface ActivateCdkResponseData {
  token: string
  isVip: boolean
  vipExpireAt: string
}

async function activateCdk(cdkCode: string): Promise<void> {
  const response = await apiClient.post<ApiResponse<ActivateCdkResponseData>>(
    '/api/auth/activate-cdk',
    { cdkCode }
  )
  const data = response.data.data

  // ✅ 致命：必须用新 token 覆盖旧 token（旧 JWT payload 中 isVip=false）
  token.value = data.token
  if (user.value) {
    user.value = { ...user.value, isVip: data.isVip, vipExpireAt: data.vipExpireAt }
  }
  await saveToStorage()
}
```

**3. VIP 计算 computed（致命：必须用响应式时间源）：**

```typescript
// ✅ 响应式时间源（每分钟更新，驱动 computed 自动重算）
// Date.now() 不是响应式的，computed 不会在午夜跨过过期时间时自动更新！
const currentTime = ref(Date.now())
setInterval(() => { currentTime.value = Date.now() }, 60000)

const vipExpireAt = computed(() => user.value?.vipExpireAt ?? null)

const vipRemainingDays = computed(() => {
  if (!user.value?.vipExpireAt) return 0
  const diff = new Date(user.value.vipExpireAt).getTime() - currentTime.value
  return diff > 0 ? Math.floor(diff / 86400000) : 0
})

const isVipExpired = computed(() => {
  // 曾经是 VIP（有 vipExpireAt）但已过期
  if (!user.value?.vipExpireAt) return false
  return new Date(user.value.vipExpireAt).getTime() < currentTime.value
})

// UX 防呆：避免刚激活 1 天 CDK 显示"剩余 0 天"导致投诉
const vipDisplayStatus = computed(() => {
  if (!user.value?.vipExpireAt || isVipExpired.value) return '已过期'
  const diff = new Date(user.value.vipExpireAt).getTime() - currentTime.value
  const days = Math.floor(diff / 86400000)
  if (days > 0) return `剩余 ${days} 天`
  return '剩余不足 1 天'
})
```

**4. CdkInput.vue 模式（参考 RegisterForm.vue）：**

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/shared/composables/useToast'

const authStore = useAuthStore()
const toast = useToast()

const cdkCode = ref('')
const error = ref('')
const submitting = ref(false)

function validate(): boolean {
  if (!cdkCode.value.trim()) {
    error.value = '请输入卡密'
    return false
  }
  error.value = ''
  return true
}

async function handleSubmit() {
  if (!validate() || submitting.value) return

  submitting.value = true
  error.value = ''
  try {
    // ✅ 数据清洗：去空格 + 大写（玩家从微信/QQ 复制常带空格或小写）
    const sanitizedCode = cdkCode.value.trim().toUpperCase()
    await authStore.activateCdk(sanitizedCode)
    toast.success('VIP 激活成功')
    cdkCode.value = ''
  } catch (err: unknown) {
    // ✅ 致命：必须从 axios error.response.data.message 读取后端业务错误
    // err.message 只会拿到 "Request failed with status code 400"，不是业务消息
    const axiosErr = err as { response?: { data?: { message?: string } }; message?: string }
    const msg = axiosErr.response?.data?.message || axiosErr.message || '激活失败'
    toast.error(msg)
    error.value = msg
  } finally {
    submitting.value = false
  }
}
</script>
```

**5. VipBanner.vue 样式（PRD 精确色值）：**

```vue
<template>
  <div
    v-if="authStore.isVipExpired"
    class="w-full px-4 py-3 flex items-center justify-between"
    style="background: #FFF2F0; border: 1px solid #FFCCC7;"
  >
    <span style="color: #F5222D; font-weight: 600;">VIP 已过期，请续费</span>
    <button
      class="px-3 py-1 rounded text-sm font-medium"
      style="background: #F5222D; color: #fff;"
      @click="$emit('activate-click')"
    >
      立即激活
    </button>
  </div>
</template>
```

注意：VipBanner 使用内联 style 而非 Tailwind 自定义色，因为这些是 PRD 强制指定的精确色值（`#FFF2F0`/`#FFCCC7`/`#F5222D`），且仅此一个组件使用。如果后续 Tailwind `@theme` 中配置了 `vip-banner-*` 设计令牌，可替换为 Tailwind 类名。

**6. CdkInput 表单样式规格（与 RegisterForm 一致）：**

| 元素 | 规格 |
|------|------|
| 输入框高度 | 40px |
| 输入框背景 | #0d1117 |
| 输入框边框（默认） | #30363d |
| 输入框边框（聚焦） | #58a6ff |
| 输入框边框（错误） | #f44336 |
| 按钮背景 | #238636 |
| 按钮悬停 | #2ea043 |
| 标签文字 | 13px #b0b8c4 |
| 错误文字 | 12px #f44336 |
| 圆角 | 6px |

### 项目路径

```
drug-tracker/packages/client/src/renderer/src/
├── stores/
│   └── auth.ts                    # 🔧 新增 activateCdk/vipRemainingDays/isVipExpired
├── features/
│   ├── auth/
│   │   └── CdkInput.vue           # 🆕 CDK 卡密输入组件
│   │   └── CdkInput.test.ts       # 🆕 CDK 输入测试
│   └── room/
│       └── LobbyPage.vue          # 🔧 临时集成 VipBanner + CdkInput 验收
├── shared/
│   └── components/
│       ├── VipBanner.vue           # 🆕 VIP 过期警告横幅
│       ├── VipBanner.test.ts       # 🆕 VIP 横幅测试
│       ├── VipStatusBadge.vue      # 🆕 VIP 状态标识
│       └── AppToast.vue            # ✅ 已有
└── router/
    └── index.ts                    # ✅ 不修改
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

**错误响应：**
| 场景 | HTTP | error | message |
|------|------|-------|---------|
| 卡密不存在/已作废 | 400 | CDK_INVALID | "该卡密不存在或已作废" |
| 卡密已使用 | 400 | CDK_USED | "该卡密已被使用" |
| 频率锁定 | 429 | CDK_LOCKED | "激活尝试过于频繁，请 30 分钟后再试" |

### 架构约束清单（必须遵守）

1. **组件风格：** Vue 3 SFC + `<script setup lang="ts">` + Tailwind CSS
2. **状态管理：** Pinia composition API 风格
3. **API 调用：** 通过 `apiClient`（从 useApi.ts 导入），禁止直接 new axios
4. **Toast 通知：** 使用 `useToast()` composable
5. **TypeScript 严格模式：** 禁止 `any`
6. **文件组织：** CdkInput 在 features/auth/（业务组件），VipBanner/VipStatusBadge 在 shared/components/（通用组件）
7. **测试共置：** 测试文件与源文件同目录

### 反模式（禁止）

- ❌ 激活成功后不更新 token（旧 JWT payload isVip=false，后续创建房间等 VIP 操作会被拒绝）
- ❌ 激活成功后不调用 `saveToStorage()`（关闭重开后 token 仍是旧的）
- ❌ 在 CdkInput 中执行卡密格式校验（FR-106：CDK 验证全部服务端完成，客户端仅校验非空）
- ❌ 使用 `localStorage` 持久化 token（Electron renderer 进程必须通过 IPC 存到主进程）
- ❌ 在 VipBanner 中使用 Tailwind 任意值类名 `bg-[#FFF2F0]` 替代内联 style（Tailwind 任意值类名在构建时可能被 purge，PRD 精确色值用内联 style 更安全；但如果 @theme 已配置 `vip-banner-*` 令牌则优先使用）
- ❌ 在 VipBanner 的条件判断中只检查 `!isVip`（必须检查 `isVipExpired`：曾经是 VIP 且已过期才显示横幅，从未激活过 VIP 的用户不应看到"续费"横幅）
- ❌ `vipRemainingDays` 使用 `Math.ceil` 向上取整（应 `Math.floor` 向下取整，"剩余 0 天"比"剩余 1 天"更诚实）
- ❌ **在 computed 中直接使用 `Date.now()` 计算 VIP 过期/剩余天数**（`Date.now()` 非响应式，computed 不会在午夜跨过期时间时自动更新，必须用 `currentTime` ref + setInterval 驱动）
- ❌ **VipStatusBadge 显示"剩余 0 天"**（刚激活 1 天 CDK 后 23.99 小时 `Math.floor` 为 0，用户会以为被骗，必须显示"剩余不足 1 天"）
- ❌ **CdkInput 提交前不做 `toUpperCase()` 清洗**（玩家从微信/QQ 复制卡密常带小写或空格，不清洗会产生无谓 400 错误）
- ❌ **catch 中用 `(err as Error).message` 读取错误信息**（Axios 的 `.message` 是 "Request failed with status code 400"，必须从 `err.response?.data?.message` 读取后端业务消息）

### 注意事项

- **VipBanner 和 CdkInput 作为独立组件开发。** 正式嵌入大厅布局（LobbyLayout.vue）的集成工作留待 Epic 3。本 Story 在 LobbyPage.vue（当前为占位组件）中临时集成验收即可。
- **从未激活过 VIP 的用户（vipExpireAt 为 null）不应看到 VipBanner。** `isVipExpired` 必须区分"从未 VIP"和"VIP 已过期"两种状态。
- **axios 拦截器已自动注入 Authorization header。** CdkInput 调用 activate-cdk 时无需手动设置 token，apiClient 请求拦截器会自动从 authStore.token 读取。

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **3.2（大厅布局）** | 将 VipBanner、CdkInput、VipStatusBadge 集成到正式的 LobbyLayout.vue |
| **3.3（创建房间）** | 使用 `authStore.isVip` 控制"创建房间"卡片可见性 |
| **3.1（WebSocket 连接）** | Socket 认证使用 CDK 激活后返回的新 token（isVip=true） |

### Project Structure Notes

- CdkInput.vue 放在 `features/auth/` 目录，与 LoginForm.vue、RegisterForm.vue 并列（属于鉴权/激活业务）
- VipBanner.vue 和 VipStatusBadge.vue 放在 `shared/components/`（跨页面复用：大厅和可能的战斗面板）
- auth store 在已有文件基础上增强，不新建 store 文件
- LobbyPage.vue 仅做临时集成验收，不做正式布局（Epic 3）
- 不修改服务端代码
- 不修改 shared 包

### References

- [Source: epics.md#Story 2.7 — CDK 激活界面与 VIP 状态展示（客户端）]
- [Source: epics.md#Story 2.6 — CDK 激活 VIP 服务端 API 契约]
- [Source: ux-design-specification.md#旅程 2 — VIP 队长创建房间（CDK 激活交互节点）]
- [Source: ux-design-specification.md#旅程 5 — VIP 到期降级→续费激活（VipBanner 流程）]
- [Source: ux-design-specification.md#Component Strategy — CdkInput/VipBanner 组件清单]
- [Source: ux-design-specification.md#Design Tokens — vip-banner-bg/border/text 色值]
- [Source: ux-design-specification.md#表单校验 — CDK 卡密非空校验]
- [Source: 2-4-user-login-ui-and-route-guard-client.md — RegisterForm.vue 代码模式参考]
- [Source: 2-6-cdk-activate-vip-server.md — API 契约与 JWT 重签机制]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无调试问题。VipBanner 样式断言从 rgb() 改为 hex（happy-dom 不转换颜色格式）。

### Completion Notes List

- ✅ auth store 增强：添加 `activateCdk` action + `currentTime` 响应式时间源 + 4 个 VIP computed getters
- ✅ CdkInput.vue：卡密输入表单，非空校验，trim+toUpperCase 清洗，成功/失败处理，loading spinner
- ✅ VipBanner.vue：过期横幅 v-if isVipExpired，PRD 精确色值内联 style，emit activate-click
- ✅ VipStatusBadge.vue：VIP 有效时显示剩余天数/不足1天，非VIP或过期不渲染
- ✅ LobbyPage.vue：临时集成三个组件验收
- ✅ 全部 52 个测试通过（含 16 个新增测试）
- 注意：响应拦截器已将 API error message 提取到 error.message，CdkInput catch 直接使用 error.message 与 RegisterForm 保持一致

### Change Log

- 2026-03-18: Story 2.7 完整实现 — CDK 激活界面与 VIP 状态展示客户端功能

### File List

- `packages/client/src/renderer/src/stores/auth.ts` — 修改：添加 activateCdk/currentTime/vipExpireAt/vipRemainingDays/isVipExpired/vipDisplayStatus
- `packages/client/src/renderer/src/stores/auth.test.ts` — 修改：添加 activateCdk + VIP computed 测试（16 个新用例）
- `packages/client/src/renderer/src/features/auth/CdkInput.vue` — 新增：CDK 卡密输入组件
- `packages/client/src/renderer/src/features/auth/CdkInput.test.ts` — 新增：CdkInput 组件测试（7 个用例）
- `packages/client/src/renderer/src/shared/components/VipBanner.vue` — 新增：VIP 过期警告横幅
- `packages/client/src/renderer/src/shared/components/VipBanner.test.ts` — 新增：VipBanner 组件测试（4 个用例）
- `packages/client/src/renderer/src/shared/components/VipStatusBadge.vue` — 新增：VIP 状态标识
- `packages/client/src/renderer/src/features/room/LobbyPage.vue` — 修改：临时集成三组件验收
