# Story 4.2: 客户端字典拉取与本地缓存

Status: review

## Story

As a 玩家,
I want 客户端在后台自动拉取并缓存最新的药品字典,
So that 正常网络下拥有最新配置，弱网或断网时使用本地缓存或默认配置秒进战斗面板，绝不卡白屏。

## Acceptance Criteria

1. **AC-1: 登录后静默预拉取**
   Given 用户登录成功进入大厅
   When 客户端初始化（LobbyPage.vue onMounted）
   Then 后台静默调用 `GET /api/drugs/dictionary`
   And 将结果更新至 configStore 内存状态 + localStorage 持久化
   And 全程无 loading、无 Toast、对用户完全透明

2. **AC-2: 进房前强制校验 + 2 秒超时降级**
   Given 用户准备跳转至战斗面板（加入/创建房间成功后）
   When 触发 `/battle` 路由的 `beforeEnter` 守卫
   Then 再次发起字典拉取请求
   And 若请求在 2 秒内成功：更新字典并放行路由
   And 若网络异常或超时 > 2 秒：立即终止等待，降级使用本地缓存并强行放行，绝不允许长时间白屏

3. **AC-3: 极端断网兜底（首次安装 + 无网络）**
   Given 首次安装客户端且完全无网络
   When 降级逻辑触发且 localStorage 为空
   Then 使用内置 `DEFAULT_DICTIONARY` 常量（11 种默认药品）作为兜底数据

## Tasks / Subtasks

- [x] **Task 1: 升级 configStore 类型与持久化** (AC: #1, #3)
  - [x] 1.1 更新 `packages/client/src/renderer/src/stores/config.ts`：将 `drugDictionary` 类型从 `Record<string, unknown>[]` 改为 `DrugConfig[]`（导入自 `@drug-tracker/shared`）
  - [x] 1.2 定义 `DEFAULT_DICTIONARY` 常量（11 种药品），drugKey 必须与 Story 4.1 seed.ts 完全一致
  - [x] 1.3 实现 localStorage 持久化：启动时从 `localStorage.getItem('drug_dictionary')` 加载，更新时 `localStorage.setItem` 写入
  - [x] 1.4 实现 `ensureFallback()`：若 store 中 drugs 为空数组，按优先级填充：localStorage 缓存 > DEFAULT_DICTIONARY

- [x] **Task 2: 实现静默拉取 Action** (AC: #1, #2)
  - [x] 2.1 在 configStore 中实现 `fetchDictionary()` 方法
  - [x] 2.2 使用 `apiClient.get('/api/drugs/dictionary')` 发起请求（导入自 `@/shared/composables/useApi`）
  - [x] 2.3 成功时更新 store 状态 + 写入 localStorage
  - [x] 2.4 失败时 `catch` 静默吞掉错误，不抛出、不提示（客户端拦截器本身无 Toast，但仍需 catch 防止 unhandled rejection）

- [x] **Task 3: 实现带超时熔断的拉取函数** (AC: #2)
  - [x] 3.1 在 configStore 中实现 `fetchDictionaryWithTimeout(ms: number = 2000)` 方法
  - [x] 3.2 使用 `Promise.race([fetchPromise, timeoutPromise])` 实现 2 秒硬熔断
  - [x] 3.3 竞速结束后调用 `ensureFallback()` 确保 store 中有数据

- [x] **Task 4: 路由守卫——`/battle` 路由 beforeEnter** (AC: #2)
  - [x] 4.1 修改 `packages/client/src/renderer/src/router/index.ts`
  - [x] 4.2 在 `/battle` 路由定义上添加 `beforeEnter` 守卫（不是修改全局 `beforeEach`，保持关注点分离）
  - [x] 4.3 守卫中调用 `configStore.fetchDictionaryWithTimeout(2000)`，完成后放行

- [x] **Task 5: 大厅挂载时触发预拉取** (AC: #1)
  - [x] 5.1 在 `packages/client/src/renderer/src/features/room/LobbyPage.vue` 的 `onMounted` 中调用 `configStore.fetchDictionary()`（无超时版，纯后台静默）

- [x] **Task 6: 测试** (AC: #1-3)
  - [x] 6.1 `configStore.test.ts`：测试 fetchDictionary 成功更新 store + localStorage、失败时静默不抛出
  - [x] 6.2 测试 fetchDictionaryWithTimeout：2 秒超时后 resolve 且 store 有兜底数据
  - [x] 6.3 测试 ensureFallback：localStorage 有缓存时用缓存、无缓存时用 DEFAULT_DICTIONARY

## Dev Notes

### 关键架构对齐

**configStore 现有状态（需升级）：**
```typescript
// 当前 packages/client/src/renderer/src/stores/config.ts
import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useConfigStore = defineStore('config', () => {
  const drugDictionary = ref<Record<string, unknown>[]>([])  // ← 弱类型，需改为 DrugConfig[]
  const templateConfig = ref<Record<string, unknown>>({})
  return { drugDictionary, templateConfig }
})
```

**HTTP 客户端（精确导入方式）：**
```typescript
// 客户端统一使用 apiClient，不是 admin 的 request
import { apiClient } from '@/shared/composables/useApi'

// apiClient 配置摘要：
// - baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
// - timeout: 10000
// - 请求拦截器：自动注入 Bearer token
// - 响应拦截器：401 跳登录 + 格式化 error.message（无 Toast！）
```

**路由现有结构（精确状态）：**
```typescript
// packages/client/src/renderer/src/router/index.ts
// 使用 createMemoryHistory()（Electron 环境）
// 路由表：
//   /login  → AuthPage.vue  (name: 'Login')
//   /lobby  → LobbyPage.vue (name: 'Lobby', requiresAuth)
//   /battle → BattlePage.vue (name: 'Battle', requiresAuth)
// 已有全局 beforeEach：仅处理认证跳转
```

### 🚨 SM 强制执行补丁（防灾指南）

**补丁 1：Promise.race 超时熔断（核心防灾）**
进房路由守卫等待网络请求，若服务端挂起或弱网，用户点击"加入房间"后将永远卡白屏。**必须**在 configStore 中实现硬熔断，禁止裸 `await apiClient.get()` 阻塞路由：
```typescript
async fetchDictionaryWithTimeout(ms = 2000): Promise<void> {
  const fetchPromise = this.fetchDictionary()  // 内部已 catch，不会 reject

  const timeoutPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      console.warn('[configStore] 字典拉取超时，执行本地降级')
      resolve()
    }, ms)
  })

  await Promise.race([fetchPromise, timeoutPromise])
  this.ensureFallback()
}
```

**补丁 2：路由守卫必须用 beforeEnter 而非 beforeEach**
现有全局 `beforeEach` 只做认证检查。字典预拉取是**仅针对 `/battle` 路由**的逻辑，混入全局守卫会污染所有路由跳转。**必须**使用路由级 `beforeEnter`：
```typescript
// 在 router/index.ts 的 /battle 路由定义中：
{
  path: '/battle',
  name: 'Battle',
  component: () => import('@/features/drug-grid/BattlePage.vue'),
  meta: { requiresAuth: true },
  beforeEnter: async (_to, _from, next) => {
    const configStore = useConfigStore()
    await configStore.fetchDictionaryWithTimeout(2000)
    next()
  }
}
```

**补丁 3：localStorage 用于字典，Electron tokenStorage 用于 Token——两者不能混用**
项目中 authStore 使用 `window.electron.tokenStorage`（Electron 安全存储）保存 JWT Token。字典数据是**公共非敏感数据**，不需要也不应该走 Electron 安全通道，直接使用 `localStorage` 是正确且最简的方案。
```typescript
// 字典缓存（公共数据 → localStorage）
localStorage.setItem('drug_dictionary', JSON.stringify(drugs))
const cached = localStorage.getItem('drug_dictionary')

// Token 存储（敏感数据 → Electron API）—— 不要模仿这个模式
window.electron.tokenStorage.save(token)
```
**禁止**为字典缓存引入 electron-store、IndexedDB 或 SQLite——数据量极小（< 2KB），localStorage 是最优解。

**补丁 4：DEFAULT_DICTIONARY 与 seed.ts 强一致性**
`DEFAULT_DICTIONARY` 的 drugKey 值必须与 Story 4.1 的 seed 数据**逐字一致**，否则 Epic 5 的记药网格按 drugKey 匹配时会崩溃：
```typescript
export const DEFAULT_DICTIONARY: DrugConfig[] = [
  { drugKey: 'dajin',       drugName: '大金',   category: '恢复', sortOrder: 1 },
  { drugKey: 'jiuzhuan',    drugName: '九转',   category: '恢复', sortOrder: 2 },
  { drugKey: 'wulong',      drugName: '五龙',   category: '恢复', sortOrder: 3 },
  { drugKey: 'shexie',      drugName: '蛇蝎',   category: '控制', sortOrder: 4 },
  { drugKey: 'wuhun',       drugName: '无魂',   category: '控制', sortOrder: 5 },
  { drugKey: 'lingbao',     drugName: '灵宝',   category: '法宝', sortOrder: 6 },
  { drugKey: 'baoxindan',   drugName: '保心丹', category: '恢复', sortOrder: 7 },
  { drugKey: 'dingshen',    drugName: '定神',   category: '控制', sortOrder: 8 },
  { drugKey: 'fawenxia',    drugName: '发瘟匣', category: '法宝', sortOrder: 9 },
  { drugKey: 'jinghunling', drugName: '惊魂铃', category: '法宝', sortOrder: 10 },
  { drugKey: 'heiyu',       drugName: '黑玉',   category: '法宝', sortOrder: 11 },
]
```

**补丁 5：客户端拦截器无 Toast——静默处理只需标准 catch**
客户端 `useApi.ts` 的响应拦截器**没有**全局 Toast 弹窗（仅 401 跳登录 + 格式化 error.message）。这与 Admin 面板的拦截器（有 `ElMessage.error`）不同。因此 `fetchDictionary()` 只需标准 `try/catch` 吞掉错误即可，**不需要**特殊的 silent 标记、自定义 header 或绕过拦截器的 hack：
```typescript
async fetchDictionary(): Promise<void> {
  try {
    const res = await apiClient.get('/api/drugs/dictionary')
    const drugs: DrugConfig[] = res.data.data.drugs
    this.drugDictionary = drugs
    localStorage.setItem('drug_dictionary', JSON.stringify(drugs))
  } catch {
    // 静默——拦截器已处理 401，其余错误直接忽略
  }
}
```

**补丁 6：@vueuse/core 未安装——禁止引入**
客户端 `package.json` 中没有 `@vueuse/core` 依赖。**禁止**仅为了一个 `useStorage` 就引入整个库。直接用原生 `localStorage.getItem/setItem` + `JSON.parse/stringify`，代码量相同且零依赖。

### 遗留基础复用对照表

| 复用对象 | 来源 | 用途 |
|---------|------|------|
| `DrugConfig` | `@drug-tracker/shared` (`types/drug.ts`) | 字典数据类型 |
| `apiClient` | `@/shared/composables/useApi` | HTTP GET 请求 |
| `useConfigStore` | `@/stores/config` | 字典状态管理（需升级） |
| `useAuthStore` | `@/stores/auth` | 登录状态判断（已有） |
| `localStorage` | 浏览器原生 API（Electron renderer 可用） | 字典缓存持久化 |

### 现有文件状态速查

| 文件 | 当前状态 | 本 Story 操作 |
|-----|---------|-------------|
| `packages/client/src/renderer/src/stores/config.ts` | 弱类型骨架（`Record<string, unknown>[]`） | 升级类型 + 新增 fetchDictionary / ensureFallback / DEFAULT_DICTIONARY |
| `packages/client/src/renderer/src/router/index.ts` | 全局 beforeEach 仅做认证 | `/battle` 路由新增 `beforeEnter` 守卫 |
| `packages/client/src/renderer/src/features/room/LobbyPage.vue` | 大厅页（WebSocket 连接 + UI） | onMounted 中追加 `fetchDictionary()` 调用 |
| `packages/client/src/renderer/src/shared/composables/useApi.ts` | axios 实例（无 Toast 拦截） | 不修改，仅复用 |

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Epic 4 Story 4.2]
- [Source: packages/client/src/renderer/src/stores/config.ts — 现有弱类型骨架]
- [Source: packages/client/src/renderer/src/shared/composables/useApi.ts — axios 无 Toast 拦截器]
- [Source: packages/client/src/renderer/src/router/index.ts — 现有路由 + 全局 beforeEach]
- [Source: packages/client/src/renderer/src/features/room/LobbyPage.vue — 大厅组件]
- [Source: packages/client/src/renderer/src/stores/auth.ts — Electron tokenStorage 模式]
- [Source: packages/client/package.json — 无 @vueuse/core 依赖]
- [Source: _bmad-output/implementation-artifacts/4-1-drug-dictionary-admin-config-and-api.md — seed 数据对齐]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无重大调试问题。ensureFallback 测试因 store init 时 localStorage.getItem 被调用导致 1 次 assertion 失败，通过 mockClear 后修复。

### Completion Notes List

- Task 1-3: configStore 完整升级 — DrugConfig[] 类型、DEFAULT_DICTIONARY（11 药品，与 seed.ts 逐字一致）、localStorage 持久化、ensureFallback 降级、fetchDictionary 静默拉取、fetchDictionaryWithTimeout Promise.race 2 秒熔断
- Task 4: /battle 路由 beforeEnter 守卫，调用 fetchDictionaryWithTimeout(2000) 后放行
- Task 5: LobbyPage onMounted 追加 configStore.fetchDictionary() 后台静默预拉取
- Task 6: 17 个单元测试全覆盖，125 个客户端测试零回归

### Change Log

- 2026-03-19: Story 4.2 全部实现完成，所有 AC 满足

### File List

- `packages/client/src/renderer/src/stores/config.ts` (修改: 类型升级 + 新增 DEFAULT_DICTIONARY / ensureFallback / fetchDictionary / fetchDictionaryWithTimeout)
- `packages/client/src/renderer/src/stores/config.test.ts` (新建: 17 个单元测试)
- `packages/client/src/renderer/src/router/index.ts` (修改: /battle 路由新增 beforeEnter 守卫)
- `packages/client/src/renderer/src/features/room/LobbyPage.vue` (修改: onMounted 追加字典预拉取)
