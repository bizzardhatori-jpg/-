# Story 8.1: 版本校验 API 与客户端强制更新

Status: review

## Story

As a 玩家,
I want 客户端启动时自动校验版本，过低时引导我下载最新版,
So that 我始终使用最新版本，避免因版本不兼容导致功能异常。

## Acceptance Criteria (AC)

### AC1: 服务端版本校验接口
```
Given 客户端启动
When 应用初始化的第一步
Then 调用 GET /api/version（无需鉴权）
```

### AC2: 接口返回格式与动态配置
```
Given 服务端 GET /api/version 接口
When 处理请求
Then 返回 { code: 200, data: { minVersion: "1.0.0", latestVersion: "1.2.0", downloadUrl: "https://..." } }
And minVersion 和 downloadUrl 优先从数据库 SystemStatus 表读取，可在不重启服务的情况下更新
And 若 SystemStatus 无对应记录则回退到环境变量默认值
```

### AC3: 版本校验通过
```
Given 客户端版本 >= minVersion
When 版本校验通过
Then 静默放行，继续正常启动流程（登录/自动进大厅）
And 整个校验过程对用户无感知
```

### AC4: 版本校验不通过（FR-601）
```
Given 客户端版本 < minVersion
When 版本校验不通过
Then 弹出不可关闭的全屏遮罩提示框："检测到核心逻辑升级，请点击下载最新版本"
And 点击后调用 window.open(downloadUrl)（由 Electron setWindowOpenHandler 路由至 shell.openExternal，在系统浏览器中打开）
And 弹窗持续存在，用户无法操作应用其他功能
```

### AC5: 版本校验 API 不可达
```
Given 版本校验 API 不可达（网络异常或超时）
When 请求超时（3 秒）
Then 允许用户继续使用（不阻断启动），静默降级
And 在渲染进程日志中记录版本校验失败信息
```

## Tasks / Subtasks

- [x] Task 1: 服务端环境变量与 SystemStatus 配置 (AC: #2)
  - [x] 1.1 在 `config/env.ts` 新增 `MIN_VERSION`、`LATEST_VERSION`、`DOWNLOAD_URL` 三个可选环境变量（带默认值）
  - [x] 1.2 新建 `services/versionService.ts`，实现 `getVersionInfo()` — 优先读 SystemStatus 表，回退到 env 默认值

- [x] Task 2: 服务端 GET /api/version 路由 (AC: #1, #2)
  - [x] 2.1 补全已存在的空文件 `routes/version.ts`，实现 GET `/` 路由（无鉴权），响应头强制禁用缓存（`Cache-Control: no-cache, no-store, must-revalidate`）
  - [x] 2.2 在 `app.ts` 注册路由：`app.use('/api/version', versionRouter)`

- [x] Task 3: 客户端 — 暴露 appVersion IPC (AC: #3, #4)
  - [x] 3.1 在 `main/index.ts` 新增 IPC handler：`ipcMain.handle('app:getVersion', () => app.getVersion())`
  - [x] 3.2 在 `preload/index.ts` 暴露：`appVersion: () => ipcRenderer.invoke('app:getVersion')`
  - [x] 3.3 在 `preload/index.d.ts` 补充类型声明

- [x] Task 4: 客户端 — 版本校验 Store (AC: #3, #4, #5)
  - [x] 4.1 新建 `stores/version.ts`（Pinia defineStore）
  - [x] 4.2 实现 `checkVersion()` — 获取本地版本 → 调用 /api/version（附 `_t` 时间戳防缓存） → semver 比较 → 设置 blocked 状态
  - [x] 4.3 实现 `isVersionOutdated(current, minRequired)` — 纯数值分段比较（`parseInt` + `Math.max` 处理变长版本号），不引入第三方库

- [x] Task 5: 客户端 — 版本阻断 UI (AC: #4)
  - [x] 5.1 新建 `features/version/VersionBlockOverlay.vue` — 全屏不可关闭遮罩 + 下载按钮
  - [x] 5.2 在 `App.vue` 中引入 VersionBlockOverlay，根据 versionStore.isBlocked 条件渲染

- [x] Task 6: 客户端 — 启动流程集成 (AC: #1, #3, #5)
  - [x] 6.1 在 `main.ts` bootstrap 函数中，Pinia 初始化后、Router 挂载前，调用 `versionStore.checkVersion()`
  - [x] 6.2 版本校验设 3 秒超时，超时或失败时静默放行

## Dev Notes

### 关键架构决策

#### 1. 服务端版本配置 — 双层回退策略

**优先级：** SystemStatus 数据库行 > 环境变量默认值

```typescript
// packages/server/src/services/versionService.ts

import { prisma } from '../config/database.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'

interface VersionInfo {
  minVersion: string
  latestVersion: string
  downloadUrl: string
}

export async function getVersionInfo(): Promise<VersionInfo> {
  // 优先从 SystemStatus 表读取（运行时可改，无需重启）
  const rows = await prisma.systemStatus.findMany({
    where: {
      key: { in: ['min_version', 'latest_version', 'download_url'] },
    },
  })

  const dbMap = new Map(rows.map(r => [r.key, r.value]))

  return {
    minVersion: dbMap.get('min_version') || env.MIN_VERSION,
    latestVersion: dbMap.get('latest_version') || env.LATEST_VERSION,
    downloadUrl: dbMap.get('download_url') || env.DOWNLOAD_URL,
  }
}
```

**设计要点：**
- SystemStatus 表已存在（key/value 结构），无需新增 Prisma 模型
- 数据库无对应 key 时回退到 env 默认值
- 管理员可通过直接操作数据库或后续管理接口更新 min_version/latest_version/download_url 行，**无需重启服务器**
- 三个 key 一次 `findMany` 查询，单次 DB 往返

#### 2. config/env.ts 新增字段

```typescript
// 在 env 对象中追加（不加入 requiredVars 数组，仅提供默认值）
MIN_VERSION: process.env.MIN_VERSION || '0.0.1',
LATEST_VERSION: process.env.LATEST_VERSION || '0.0.1',
DOWNLOAD_URL: process.env.DOWNLOAD_URL || '',
```

**注意：** 不加入 `requiredVars` 验证数组 — 这三个变量可选，缺失时使用默认值。

#### 3. routes/version.ts — 补全已有空文件

```typescript
// packages/server/src/routes/version.ts（已存在空文件，补全内容）

import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { getVersionInfo } from '../services/versionService.js'

const router = Router()

// GET / — 版本信息（无需鉴权，公开接口）
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    // 🚨 强制禁用缓存 — 防止 Nginx/CDN/代理返回过期版本信息
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')

    const versionInfo = await getVersionInfo()
    res.json({ code: 200, data: versionInfo })
  } catch (err) {
    next(err)
  }
})

export default router
```

**路由注册（app.ts 追加一行）：**
```typescript
import versionRouter from './routes/version.js'

// 紧接在 healthRouter 下方（同为公开接口）
app.use('/api/version', versionRouter)
```

#### 4. 客户端 IPC — 暴露应用版本号

**main/index.ts 追加：**
```typescript
// === 应用版本 IPC handler (FR-601) ===
ipcMain.handle('app:getVersion', () => app.getVersion())
```

**preload/index.ts 追加：**
```typescript
contextBridge.exposeInMainWorld('electron', {
  ...electronAPI,
  tokenStorage: { /* 已有 */ },
  historyDb: { /* 已有 */ },
  // ★ 新增：获取应用版本号 (FR-601)
  appVersion: () => ipcRenderer.invoke('app:getVersion'),
})
```

**preload/index.d.ts 追加类型：**
```typescript
interface Window {
  electron: ElectronAPI & {
    tokenStorage: { /* 已有 */ }
    historyDb: { /* 已有 */ }
    appVersion: () => Promise<string>  // ★ 新增
  }
  log: { /* 已有 */ }
}
```

**注意：** `app.getVersion()` 读取的是 `packages/client/package.json` 中的 `version` 字段。当前值是 `"0.0.0"` — **开发阶段使用此值测试"版本过低"场景**。正式发版时由 CI/CD 或手动修改 package.json version 字段。

#### 5. 客户端版本 Store

```typescript
// packages/client/src/renderer/src/stores/version.ts

import { ref } from 'vue'
import { defineStore } from 'pinia'
import { apiClient } from '@/shared/composables/useApi'

interface VersionData {
  minVersion: string
  latestVersion: string
  downloadUrl: string
}

/**
 * 版本号过期检测：current < minRequired 返回 true
 * 使用 parseInt 逐段数值比较，支持任意长度版本号（x.y.z.w...）
 * 不引入第三方库
 */
function isVersionOutdated(current: string, minRequired: string): boolean {
  const cParts = current.split('.').map(v => parseInt(v, 10) || 0)
  const mParts = minRequired.split('.').map(v => parseInt(v, 10) || 0)

  for (let i = 0; i < Math.max(cParts.length, mParts.length); i++) {
    const c = cParts[i] || 0
    const m = mParts[i] || 0
    if (c < m) return true   // 当前版本某一位小于最低要求 → 过期
    if (c > m) return false  // 当前版本某一位大于最低要求 → 安全
  }
  return false // 完全相等 → 安全
}

export const useVersionStore = defineStore('version', () => {
  const isBlocked = ref(false)
  const downloadUrl = ref('')
  const checked = ref(false)

  async function checkVersion(): Promise<void> {
    try {
      const clientVersion = await window.electron.appVersion()

      // 3 秒超时
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 3000)

      const res = await apiClient.get('/api/version', {
        params: { _t: Date.now() },  // 防缓存时间戳
        signal: controller.signal,
      })
      clearTimeout(timer)

      const data: VersionData = res.data.data
      if (isVersionOutdated(clientVersion, data.minVersion)) {
        isBlocked.value = true
        downloadUrl.value = data.downloadUrl
        window.log.warn(
          `版本过低: 本地=${clientVersion}, 最低要求=${data.minVersion}`,
        )
      }
    } catch {
      // 网络异常/超时：静默放行 (AC5)
      window.log.warn('版本校验失败，静默降级')
    } finally {
      checked.value = true
    }
  }

  return { isBlocked, downloadUrl, checked, checkVersion }
})
```

**设计要点：**
- `isVersionOutdated` 使用 `parseInt(v, 10) || 0` 逐段比较，比 `Number()` 对异常输入（如 `'1-beta'`）更容错
- `Math.max(cParts.length, mParts.length)` 支持任意长度版本号（`1.0` vs `1.0.0` 等不等长场景）
- 3 秒超时用 `AbortController`，超时后 `apiClient.get` 抛异常进入 catch
- 请求附 `params: { _t: Date.now() }` 时间戳，与服务端 `Cache-Control` 头双重防缓存
- catch 内静默放行（AC5），仅记录日志
- `isBlocked` 驱动 UI 阻断遮罩
- `downloadUrl` 传递给阻断遮罩组件的下载按钮
- 使用 `window.log.warn` 写入 electron-log 本地日志文件

#### 6. 版本阻断遮罩 UI

```vue
<!-- packages/client/src/renderer/src/features/version/VersionBlockOverlay.vue -->
<template>
  <div v-if="versionStore.isBlocked" class="version-overlay">
    <div class="version-dialog">
      <div class="icon">⚠️</div>
      <h2>检测到核心逻辑升级</h2>
      <p>当前版本过低，请下载最新版本后重新启动</p>
      <button class="download-btn" @click="handleDownload">
        下载最新版本
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVersionStore } from '@/stores/version'

const versionStore = useVersionStore()

function handleDownload(): void {
  if (versionStore.downloadUrl) {
    // setWindowOpenHandler 已配置将 window.open 路由到 shell.openExternal
    window.open(versionStore.downloadUrl)
  }
}
</script>

<style scoped>
.version-overlay {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.85);
}

.version-dialog {
  text-align: center;
  color: #e6edf3;
  padding: 48px;
  border-radius: 12px;
  background: #161b22;
  border: 1px solid #30363d;
  max-width: 400px;
}

.icon {
  font-size: 48px;
  margin-bottom: 16px;
}

.version-dialog h2 {
  font-size: 20px;
  margin-bottom: 12px;
}

.version-dialog p {
  font-size: 14px;
  color: #8b949e;
  margin-bottom: 24px;
}

.download-btn {
  padding: 10px 32px;
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  background: #238636;
  border: 1px solid rgba(240, 246, 252, 0.1);
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
}

.download-btn:hover {
  background: #2ea043;
}
</style>
```

**UI 约束：**
- z-index: 99999 覆盖所有其他 UI 元素（包括可能的 loading 动画）
- 深色主题与现有 AuthPage 配色一致（GitHub-style: #0d1117, #161b22, #30363d）
- 无关闭按钮、无 ESC 关闭、无点击外部关闭 — **完全不可关闭**
- 下载按钮通过 `window.open(url)` 触发，由 Electron `setWindowOpenHandler` 路由至系统浏览器

#### 7. App.vue 集成

在 `App.vue` 的 template 中追加 VersionBlockOverlay：

```vue
<template>
  <router-view />
  <VersionBlockOverlay />
</template>

<script setup lang="ts">
import VersionBlockOverlay from '@/features/version/VersionBlockOverlay.vue'
</script>
```

**注意：** Dev agent 必须先读取当前 `App.vue` 内容，在已有结构基础上追加组件引用，不要覆盖已有内容。

#### 8. main.ts 启动流程集成

```typescript
// packages/client/src/renderer/src/main.ts

async function bootstrap() {
  const app = createApp(App)
  const pinia = createPinia()

  // 1. 先挂载 Pinia
  app.use(pinia)

  // 2. 加载本地 Token
  const { useAuthStore } = await import('./stores/auth')
  const authStore = useAuthStore()
  await authStore.loadFromStorage()

  // ★ 3. 版本校验 (FR-601) — 非阻塞，3秒超时后静默放行
  const { useVersionStore } = await import('./stores/version')
  const versionStore = useVersionStore()
  await versionStore.checkVersion()

  // 4. 再挂载 Router
  const { default: router } = await import('./router')
  app.use(router)

  // 5. 挂载应用
  app.mount('#app')
}
```

**时序说明：**
- 版本校验在 Pinia 初始化后（Store 需要 Pinia）
- 在 Router 挂载前（避免路由跳转触发不必要的页面渲染）
- `checkVersion()` 内部有 3 秒超时，最坏情况增加 3 秒启动时间
- NFR-01 要求"启动到可操作 < 3 秒（含版本校验 + 字典拉取）"— 正常网络下版本接口响应应 < 200ms

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `routes/version.ts` | 已有空文件（仅 Router 骨架） | **补全** — 添加 GET / 路由 |
| `app.ts` | 已有路由注册 | **修改** — 追加 `app.use('/api/version', versionRouter)` |
| `config/env.ts` | 已有 env 对象 | **修改** — 追加 MIN_VERSION/LATEST_VERSION/DOWNLOAD_URL |
| `services/versionService.ts` | **不存在** | **新建** — getVersionInfo() |
| `SystemStatus` Prisma 模型 | 已有（key/value 表） | **不修改** — 直接查询 |
| `main/index.ts` | 已有 IPC 注册 | **修改** — 追加 `app:getVersion` handler |
| `preload/index.ts` | 已有 contextBridge | **修改** — 追加 `appVersion` 方法 |
| `preload/index.d.ts` | 已有类型声明 | **修改** — 追加 `appVersion` 类型 |
| `stores/version.ts` | **不存在** | **新建** — checkVersion + semverGte |
| `VersionBlockOverlay.vue` | **不存在** | **新建** — 全屏阻断遮罩 |
| `App.vue` | 已有 router-view | **修改** — 追加 VersionBlockOverlay |
| `main.ts` (renderer) | 已有 bootstrap | **修改** — 追加版本校验步骤 |
| `package.json` (client) | version: "0.0.0" | **不修改** — 打包阶段再改（Story 8.2） |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/server/src/config/env.ts` | 追加 MIN_VERSION/LATEST_VERSION/DOWNLOAD_URL |
| **新建** | `packages/server/src/services/versionService.ts` | getVersionInfo() |
| **修改** | `packages/server/src/routes/version.ts` | 补全 GET / 路由 |
| **修改** | `packages/server/src/app.ts` | 注册 versionRouter |
| **修改** | `packages/client/src/main/index.ts` | 追加 app:getVersion IPC handler |
| **修改** | `packages/client/src/preload/index.ts` | 追加 appVersion 暴露 |
| **修改** | `packages/client/src/preload/index.d.ts` | 追加 appVersion 类型 |
| **新建** | `packages/client/src/renderer/src/stores/version.ts` | 版本校验 Store |
| **新建** | `packages/client/src/renderer/src/features/version/VersionBlockOverlay.vue` | 阻断遮罩 |
| **修改** | `packages/client/src/renderer/src/App.vue` | 引入 VersionBlockOverlay |
| **修改** | `packages/client/src/renderer/src/main.ts` | 启动流程追加版本校验 |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）— 服务端：**
```typescript
import { prisma } from '../config/database.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
```

**2. 路由 handler 模式（try/catch + next）：**
```typescript
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try { ... } catch (err) { next(err) }
})
```

**3. API 响应格式：**
```typescript
{ code: 200, data: { ... } }
```

**4. 服务层导出命名函数（非 class）：**
```typescript
export async function getVersionInfo(): Promise<VersionInfo> { ... }
```

**5. Pinia Store 模式（Setup Store）：**
```typescript
export const useVersionStore = defineStore('version', () => {
  const isBlocked = ref(false)
  // ...
  return { isBlocked, ... }
})
```

**6. 客户端 API 调用：** 使用 `apiClient` 实例（baseURL 含完整地址，接口路径不带 `/api` 前缀）
```typescript
// 注意 apiClient.baseURL = 'http://localhost:3000'（不含 /api）
// 所以请求路径需要完整写 '/api/version'
const res = await apiClient.get('/api/version')
```

**7. IPC handler 注册模式：**
```typescript
ipcMain.handle('channel:action', (_event, ...args) => { ... })
```

**8. preload contextBridge 模式：**
```typescript
contextBridge.exposeInMainWorld('electron', {
  ...electronAPI,
  newApi: () => ipcRenderer.invoke('channel:action'),
})
```

**9. 日志记录（渲染进程）：**
```typescript
window.log.info('消息')
window.log.warn('警告')
window.log.error('错误')
```

**10. Vue 组件深色主题配色（与 AuthPage 一致）：**
- 背景：#0d1117
- 卡片/面板：#161b22
- 边框：#30363d
- 主文本：#e6edf3
- 次要文本：#8b949e
- 绿色按钮：#238636 → hover #2ea043

**11. 禁止 any 类型 — 使用 unknown + 类型守卫**

**12. co-located 测试**

**13. Node.js 内置模块导入：** `import path from 'node:path'`

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| **版本校验阻塞启动超过 3 秒（NFR-01 违规）** | **致命** — `checkVersion()` 内必须有 3 秒 AbortController 超时。超时后进入 catch 静默放行，总启动时间不超限 |
| **Nginx/CDN 缓存过期版本信息** | **致命** — 服务端响应必须设置 `Cache-Control: no-cache, no-store, must-revalidate` + `Pragma: no-cache` + `Expires: 0`。客户端请求附 `params: { _t: Date.now() }` 时间戳双重保险 |
| **版本校验失败导致应用崩溃白屏** | **致命** — `checkVersion()` 整体包裹 try/catch，任何异常（网络、JSON 解析、IPC 失败）均静默放行。**绝对禁止** 未捕获异常泄露到 bootstrap |
| **apiClient 拦截器干扰版本接口** | 版本接口无需鉴权，但 apiClient 请求拦截器会注入 Authorization header（无 token 时为空）。**无影响**，服务端 version 路由不检查 auth。但响应拦截器中 401 处理不会触发（version 接口不返回 401） |
| **semver 比较函数 bug（字符串比较陷阱）** | **致命** — **禁止**使用字符串比较版本号。必须使用 `isVersionOutdated` 函数：`parseInt(v, 10)` 转数值 + `Math.max` 处理变长版本号。测试必须覆盖 `1.10.0` vs `1.2.0` 用例（验证数值比较而非字符串比较） |
| **window.electron.appVersion 未定义（非 Electron 环境）** | `checkVersion()` 在 try 中调用 `window.electron.appVersion()`。若在浏览器环境运行（dev 测试），会抛 TypeError 进入 catch 静默放行 |
| **SystemStatus 表查询失败** | `getVersionInfo()` 的 findMany 若 DB 异常，错误会传到路由 handler 的 catch → next(err) → errorHandler 返回 500。客户端收到非 200 进入 catch 静默放行 |
| **downloadUrl 为空时点击下载无反应** | VersionBlockOverlay 中 `handleDownload()` 检查 `downloadUrl` 非空才调用 `window.open`。url 为空时按钮点击无效果（可接受的边界情况） |
| **version.ts 已存在空文件 — 别新建别覆盖** | **关键** — `routes/version.ts` 已有空骨架（`Router` import + export default），Dev agent 必须**编辑**而非**新建**此文件 |
| **app.ts 路由注册顺序** | `versionRouter` 应紧接 `healthRouter` 后注册（同为公开接口）。**必须在 errorHandler 中间件之前** |
| **package.json version 仍为 "0.0.0"** | 这是预期的。开发阶段 `0.0.0` < 任何 `minVersion`，可直接测试"版本过低"场景。正式版本号由 Story 8.2 打包时设置 |
| **env.ts 不要把新变量加入 requiredVars** | MIN_VERSION/LATEST_VERSION/DOWNLOAD_URL 是可选配置，加入 requiredVars 会导致未配置时服务启动崩溃 |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）

**versionService.test.ts（服务端）：**
1. getVersionInfo — SystemStatus 有值时返回数据库值
2. getVersionInfo — SystemStatus 无记录时回退到 env 默认值
3. getVersionInfo — 部分 key 存在时混合返回（DB 有 min_version 但无 download_url → min_version 走 DB，download_url 走 env）

**routes/version.test.ts（服务端）：**
1. GET /api/version — 200 + 正确的 { minVersion, latestVersion, downloadUrl } 结构
2. 无需 Token 即可访问（公开接口验证）

**stores/version.test.ts（客户端）：**
1. checkVersion — 版本 >= minVersion 时 isBlocked 为 false
2. checkVersion — 版本 < minVersion 时 isBlocked 为 true 且 downloadUrl 正确
3. checkVersion — API 超时时 isBlocked 为 false（静默放行）
4. checkVersion — API 返回错误时 isBlocked 为 false（静默放行）
5. isVersionOutdated — 基础测试用例：'1.2.3' vs '1.2.3' (false), '1.2.4' vs '1.2.3' (false), '1.2.2' vs '1.2.3' (true), '2.0.0' vs '1.9.9' (false), '0.0.0' vs '0.0.1' (true), '1.10.0' vs '1.2.0' (false — 验证不会发生字符串比较错误), '1.0' vs '1.0.0' (false — 不等长版本号)

**Mock 策略：**
```typescript
// 服务端
vi.mock('../config/database.js', () => ({
  prisma: {
    systemStatus: {
      findMany: vi.fn(),
    },
  },
}))

// 客户端
vi.stubGlobal('window', {
  electron: { appVersion: vi.fn() },
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
})
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **1.3** 服务端框架 | **前置依赖** | Express + Prisma + SystemStatus 模型由 1.3 创建 |
| **1.4** Electron 客户端脚手架 | **前置依赖** | main/preload/renderer 架构由 1.4 创建 |
| **2.3** 登录 Token 发放 | **无直接依赖** | 版本校验无需鉴权 |
| **8.2** Electron 打包 | **后续依赖** | 8.2 负责设置正式 version、打包安装包。8.1 仅负责校验机制 |
| **Epic 7** 管理后台 | **无直接依赖** | 未来可在管理后台增加 UI 修改 SystemStatus 中版本配置，但非本 Story 范围 |

### 上一故事关键经验（来自 Epic 7 最近 Stories）

- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **路由 try/catch + next**：统一错误处理
- **API 响应格式**：`{ code: 200, data: {...} }`
- **Pinia Setup Store 模式**：`defineStore('name', () => { ... })`
- **Vue 深色主题配色**：#0d1117 背景、#161b22 卡片、#238636 绿色
- **禁止 any 类型**
- **co-located 测试**：测试文件与源码同目录
- **数据库**：MariaDB via Prisma，PrismaClient 从 `../../generated/prisma/client.js` 导入
- **electron-log**：主进程 `log.info()`，渲染进程 `window.log.info()`
- **apiClient baseURL**：`import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'`（不含 /api 前缀）

### Project Structure Notes

- `versionService.ts` 新建于 `packages/server/src/services/`（与其他 service 同级）
- `routes/version.ts` 已存在，仅需补全内容（不新建）
- `stores/version.ts` 新建于 `packages/client/src/renderer/src/stores/`（与 auth.ts、config.ts 同级）
- `VersionBlockOverlay.vue` 新建于 `packages/client/src/renderer/src/features/version/`（新建 version 目录，遵循 feature-based 组织）
- `main/index.ts` 追加一行 IPC handler
- `preload/index.ts` 在 contextBridge 对象中追加一个属性
- `app.ts` 追加两行（import + use）
- `config/env.ts` 在 env 对象中追加三行
- **无新增 npm 依赖**

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 8.1: 版本校验 API 与客户端强制更新]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-601 客户端启动版本校验]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-01 客户端启动到可操作 < 3 秒]
- [Source: packages/server/src/routes/version.ts # 已有空文件]
- [Source: packages/server/src/app.ts # 路由注册模式（无 version 注册）]
- [Source: packages/server/src/config/env.ts # 环境变量加载]
- [Source: packages/server/prisma/schema.prisma # SystemStatus 模型]
- [Source: packages/client/src/main/index.ts # IPC handler + shell.openExternal]
- [Source: packages/client/src/preload/index.ts # contextBridge 暴露 API]
- [Source: packages/client/src/preload/index.d.ts # 类型声明]
- [Source: packages/client/src/renderer/src/main.ts # bootstrap 启动流程]
- [Source: packages/client/src/renderer/src/shared/composables/useApi.ts # apiClient 配置]
- [Source: packages/client/src/renderer/src/router/index.ts # 路由守卫]
- [Source: packages/client/src/renderer/src/stores/config.ts # Pinia Store 模式参考]
- [Source: packages/client/package.json # version: "0.0.0"]
- [Source: packages/client/electron-builder.yml # 打包配置参考]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

（无异常）

### Completion Notes List

- ✅ Task 1: config/env.ts 追加 MIN_VERSION/LATEST_VERSION/DOWNLOAD_URL 三个可选环境变量；新建 versionService.ts 实现双层回退（DB → env）。3 项单元测试通过。
- ✅ Task 2: 补全 routes/version.ts GET / 路由，响应头强制禁缓存（Cache-Control + Pragma + Expires）；app.ts 注册 /api/version 路由于 healthRouter 之后、errorHandler 之前。2 项路由测试通过。
- ✅ Task 3: main/index.ts 追加 app:getVersion IPC handler；preload/index.ts 暴露 appVersion 方法；preload/index.d.ts 补充 appVersion 类型声明。
- ✅ Task 4: 新建 stores/version.ts — Pinia Setup Store，实现 checkVersion()（3 秒 AbortController 超时 + _t 防缓存时间戳）和 isVersionOutdated()（parseInt 逐段数值比较）。11 项测试通过（含 7 项 semver 边界用例）。
- ✅ Task 5: 新建 VersionBlockOverlay.vue — z-index 99999 全屏不可关闭遮罩，深色主题一致配色；App.vue 追加组件引用。
- ✅ Task 6: main.ts bootstrap 中在 Pinia 初始化后、Router 挂载前调用 versionStore.checkVersion()。

### Change Log

- 2026-03-23: Story 8.1 全部 6 个 Task 实现完成，16 项新测试通过，全量回归 689 测试通过（服务端 333 + 客户端 356）

### File List

- `drug-tracker/packages/server/src/config/env.ts` — 修改（追加 MIN_VERSION/LATEST_VERSION/DOWNLOAD_URL）
- `drug-tracker/packages/server/src/services/versionService.ts` — 新建
- `drug-tracker/packages/server/src/services/versionService.test.ts` — 新建
- `drug-tracker/packages/server/src/routes/version.ts` — 修改（补全 GET / 路由）
- `drug-tracker/packages/server/src/routes/version.test.ts` — 新建
- `drug-tracker/packages/server/src/app.ts` — 修改（注册 versionRouter）
- `drug-tracker/packages/client/src/main/index.ts` — 修改（追加 app:getVersion IPC handler）
- `drug-tracker/packages/client/src/preload/index.ts` — 修改（暴露 appVersion）
- `drug-tracker/packages/client/src/preload/index.d.ts` — 修改（追加 appVersion 类型）
- `drug-tracker/packages/client/src/renderer/src/stores/version.ts` — 新建
- `drug-tracker/packages/client/src/renderer/src/stores/version.test.ts` — 新建
- `drug-tracker/packages/client/src/renderer/src/features/version/VersionBlockOverlay.vue` — 新建
- `drug-tracker/packages/client/src/renderer/src/App.vue` — 修改（引入 VersionBlockOverlay）
- `drug-tracker/packages/client/src/renderer/src/main.ts` — 修改（bootstrap 追加版本校验步骤）
