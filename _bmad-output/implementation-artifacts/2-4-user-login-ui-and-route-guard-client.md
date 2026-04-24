# Story 2.4: 用户登录界面与路由守卫（客户端）

Status: review

## Story

As a 已注册玩家,
I want 在客户端输入账号密码后快速进入大厅,
So that 我不需要每次重启软件都重新登录。

## Acceptance Criteria

1. **AC-1: 登录表单渲染**
   Given 用户在登录页
   When LoginForm.vue 渲染完成
   Then 显示账号输入框、密码输入框、登录按钮、"去注册"链接
   And 表单样式遵循 UX-DR17：标签上方左对齐 13px #b0b8c4，输入框 40px 高 #0d1117 背景 #30363d 边框，聚焦 #58a6ff

2. **AC-2: 登录成功跳转**
   Given 用户填写正确的账号密码并点击"登录"
   When POST /api/auth/login 返回成功
   Then auth Store 保存 token 和 user 信息
   And token 同时持久化至 Electron 本地存储（关闭重开免登录）
   And 使用 router.replace 跳转至大厅页（不可回退至登录页）

3. **AC-3: 路由守卫拦截未认证访问**
   Given 用户未登录（auth Store 无有效 token）
   When 尝试访问任何需登录的路由（/lobby, /battle, /settings, /history）
   Then Vue Router 全局前置守卫拦截并重定向至登录页

4. **AC-4: 应用启动时自动登录（离线 Token 验证）**
   Given 软件启动时本地存储中存在已保存的 token
   When 应用初始化
   Then auth Store 自动加载 token
   And 本地解析 JWT payload（userId/username/isVip/exp）判断是否过期
   And 未过期则直接放行进入大厅（零网络往返，极速启动）
   And token 真实有效性由后续业务请求的 401 响应兜底
   And 已过期则清理本地 token 停留在登录页

5. **AC-5: 登录错误处理**
   Given 登录请求返回错误
   When 客户端收到 401 响应
   Then Toast 显示"账号或密码错误"

6. **AC-6: 全局 401 拦截器**
   Given 任何已认证 API 请求返回 401
   When axios 响应拦截器捕获
   Then 调用 authStore.clearAuth() 清除本地 token
   And router.replace('/login') 重定向到登录页

## Tasks / Subtasks

- [x] **Task 1: 创建 LoginForm.vue 组件** (AC: #1, #5)
  - [x] 1.1 在 `packages/client/src/renderer/src/features/auth/` 下创建 `LoginForm.vue`
  - [x] 1.2 实现账号输入框（v-model, onBlur 校验: `/^[a-zA-Z0-9]{4,20}$/`）
  - [x] 1.3 实现密码输入框（v-model, onBlur 校验: 长度 6-20）
  - [x] 1.4 实现登录按钮（loading 状态 + 禁用双击）
  - [x] 1.5 实现 "去注册" 链接（emit 事件切换到注册模式）
  - [x] 1.6 调用 `authStore.login(username, password)` 执行登录
  - [x] 1.7 登录成功后 `router.replace('/lobby')`
  - [x] 1.8 登录失败通过 toast.error 显示错误信息
  - [x] 1.9 支持 Enter 键提交表单

- [x] **Task 2: 增强 auth Store** (AC: #2, #4, #6)
  - [x] 2.1 在 `stores/auth.ts` 中添加完整用户信息 state：`user: { id, username, isVip, vipExpireAt }`
  - [x] 2.2 添加 `login(username, password)` action：调用 POST /api/auth/login，存储 token + user
  - [x] 2.3 添加 `isAuthenticated` getter：检查 token 存在且 JWT 未过期
  - [x] 2.4 添加 `saveToStorage()` 方法：通过 IPC 将 token 持久化到 Electron 主进程
  - [x] 2.5 添加 `loadFromStorage()` 方法：应用启动时从 Electron 主进程读取 token
  - [x] 2.6 添加 `parseJwtPayload(token)` 内部方法：解析 JWT payload 取 exp 判断过期
  - [x] 2.7 增强 `clearAuth()`：同时清除内存 state 和 Electron 本地存储

- [x] **Task 3: Electron 主进程 Token 持久化** (AC: #2, #4)
  - [x] 3.1 在 `src/main/index.ts` 中注册 IPC handler：`token:save`、`token:load`、`token:clear`
  - [x] 3.2 使用 `electron.app.getPath('userData')` + JSON 文件存储 token
  - [x] 3.3 在 `src/preload/index.ts` 中通过 `contextBridge` 暴露 `tokenStorage` API

- [x] **Task 4: 实现路由守卫** (AC: #3)
  - [x] 4.1 在 `router/index.ts` 中为受保护路由添加 `meta: { requiresAuth: true }`
  - [x] 4.2 添加全局 `router.beforeEach` 守卫
  - [x] 4.3 已登录用户访问 /login 时重定向到 /lobby

- [x] **Task 5: 配置 axios 拦截器** (AC: #6)
  - [x] 5.1 在 `useApi.ts` 的请求拦截器中注入 `Authorization: Bearer {token}`
  - [x] 5.2 在响应拦截器中处理 401 → clearAuth + redirect to /login

- [x] **Task 6: 更新 AuthPage.vue** (AC: #1)
  - [x] 6.1 将 AuthPage.vue 中 Story 2.4 占位替换为 `<LoginForm />` 组件
  - [x] 6.2 确保 login/register 模式切换正常工作

- [x] **Task 7: 应用初始化自动登录** (AC: #4)
  - [x] 7.1 **⚠️ 致命级：loadFromStorage 必须在 router 挂载之前完成！** 在 `main.ts` 中使用 top-level await：先 `app.use(pinia)` → 再 `await authStore.loadFromStorage()` → 最后 `app.use(router)`。绝不能放在 `App.vue` 的 `onMounted` 中（此时 beforeEach 已触发，Store 仍为空，导致闪退到 /login 再跳回 /lobby 白屏闪烁）
  - [x] 7.2 token 有效则路由守卫自动放行进入 /lobby，过期则保留在登录页

- [x] **Task 8: 测试** (AC: #1~#6)
  - [x] 8.1 LoginForm.vue 组件测试：渲染、验证、提交、错误展示
  - [x] 8.2 auth store 测试：login action、token 解析、clearAuth
  - [x] 8.3 路由守卫测试：未认证拦截、已认证放行、已认证访问 /login 重定向

## Dev Notes

### 前一个 Story 的关键经验（Story 2.3）

Story 2.3 实现了服务端登录 API，以下是直接影响本 Story 的关键信息：

| 经验 | 对本 Story 的影响 |
|------|------------------|
| 登录 API: `POST /api/auth/login` body `{ username, password }` | LoginForm 提交时调用此端点 |
| 成功响应: `{ code: 200, data: { token, user: { id, username, isVip, vipExpireAt } } }` | auth store 必须存储完整 user 对象 |
| 失败响应: `{ code: 401, error: "INVALID_CREDENTIALS", message: "账号或密码错误" }` | Toast 显示 message 字段 |
| JWT payload: `{ userId, username, isVip, iat, exp }` | 本地解析 exp 判断过期 |
| TOKEN_EXPIRY_SECONDS = 86400（24h） | 本地判断 exp 是否 > Date.now()/1000 |
| 不区分"用户名不存在"和"密码错误" | 客户端统一显示"账号或密码错误" |

### 已有代码模式（必须遵循）

**1. 项目路径：**
```
drug-tracker/packages/client/src/
├── main/index.ts                 # Electron 主进程
├── preload/index.ts              # contextBridge 暴露 API
└── renderer/src/
    ├── main.ts                   # Vue app 入口（已引入 Pinia + Router）
    ├── App.vue                   # 根组件
    ├── router/index.ts           # Vue Router（使用 createMemoryHistory）
    ├── stores/
    │   ├── auth.ts               # 🔧 需增强（当前仅 token/isVip/userId + setToken/clearAuth）
    │   ├── room.ts               # 房间状态
    │   ├── config.ts             # 配置状态
    │   └── drugGrid.ts           # 药品网格状态
    ├── features/auth/
    │   ├── AuthPage.vue          # 🔧 需更新（当前登录部分为 Story 2.4 占位符）
    │   ├── RegisterForm.vue      # ✅ 完整实现（Story 2.2）— 参考其模式
    │   └── CaptchaImage.vue      # ✅ 完整实现（Story 2.2）
    └── shared/
        ├── components/
        │   └── AppToast.vue      # ✅ Toast 组件
        ├── composables/
        │   ├── useApi.ts         # 🔧 需增强（添加 token 拦截器）
        │   └── useToast.ts       # ✅ toast.success/error/info
        └── styles/
            └── global.css        # ✅ 暗色主题样式变量
```

**2. RegisterForm.vue 代码模式（LoginForm 必须一致）：**
- 使用 `reactive()` 管理表单状态
- 使用 `ref()` 管理 loading、错误状态
- 验证在 onBlur 触发，错误消息显示在输入框下方
- 使用 `useToast()` 的 `toast.error()` / `toast.success()` 显示反馈
- API 调用通过 `apiClient`（从 useApi.ts 导入的 axios 实例）
- emit 事件与父组件通信（如 `emit('switch-to-login')`）

**3. AuthPage.vue 当前模式切换：**
```vue
<!-- 已有代码（Story 2.2 注册完成后切换到登录） -->
<RegisterForm v-if="mode === 'register'" @switch-to-login="mode = 'login'" />
<!-- Story 2.4 占位部分需替换为 LoginForm -->
```
LoginForm 需要 emit `switch-to-register` 事件来切换到注册模式。

**4. Router 当前定义（createMemoryHistory）：**
```typescript
import { createRouter, createMemoryHistory } from 'vue-router'
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', redirect: '/login' },
    { path: '/login', component: () => import('../features/auth/AuthPage.vue') },
    { path: '/lobby', component: () => import('../features/lobby/LobbyPage.vue') },
    { path: '/battle', component: () => import('../features/battle/BattlePage.vue') },
  ],
})
```
需添加 `meta: { requiresAuth: true }` 和 `beforeEach` 守卫。

**5. Preload 暴露的 API（已有）：**
```typescript
// src/preload/index.ts
contextBridge.exposeInMainWorld('electron', {
  process: { platform: process.platform },
  // 需要添加 tokenStorage: { save, load, clear }
})
```

**6. auth Store 当前状态（需增强）：**
```typescript
// stores/auth.ts — 当前实现
export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null)
  const isVip = ref(false)
  const userId = ref<number | null>(null)
  function setToken(t: string) { token.value = t }
  function clearAuth() { token.value = null; isVip.value = false; userId.value = null }
  return { token, isVip, userId, setToken, clearAuth }
})
```

**7. useApi.ts 当前实现（需增强）：**
```typescript
// shared/composables/useApi.ts
import axios from 'axios'
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
})
// 响应拦截器已有基础错误处理，需添加：
// - 请求拦截器：注入 Authorization header
// - 响应拦截器：401 → clearAuth + redirect
```

**8. 共享包可用常量和类型（从 `@drug-tracker/shared` 导入）：**

| 导出名 | 用途 |
|--------|------|
| `ErrorCode.INVALID_CREDENTIALS` | 登录失败错误码 |
| `ErrorCode.TOKEN_EXPIRED` | Token 过期错误码 |
| `TOKEN_EXPIRY_SECONDS` | 86400（JWT 有效期 24 小时）|
| `ApiResponse<T>` | API 成功响应类型 |
| `ApiError` | API 错误响应类型 |

### 登录 API 契约

**请求：**
```
POST /api/auth/login
Content-Type: application/json

{ "username": "player001", "password": "abc123" }
```

**成功响应（200）：**
```json
{
  "code": 200,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": 1,
      "username": "player001",
      "isVip": true,
      "vipExpireAt": "2026-04-15T00:00:00.000Z"
    }
  }
}
```

**失败响应（401）：**
```json
{
  "code": 401,
  "error": "INVALID_CREDENTIALS",
  "message": "账号或密码错误"
}
```

**输入缺失（400）：**
```json
{
  "code": 400,
  "error": "VALIDATION_ERROR",
  "message": "请输入账号和密码"
}
```

### JWT 本地解析方法

不安装额外依赖，使用原生 API 解析 JWT payload。

**⚠️ 补丁：必须使用 TextDecoder 替代 decodeURIComponent(atob(...))。** 虽然当前账号限制为字母+数字，但原生 `atob` + `decodeURIComponent` 组合在遇到多字节字符（如中文）时会抛 `URIError: malformed URI sequence`。使用 `TextDecoder` 可保证绝对健壮性。

```typescript
function parseJwtPayload(token: string): { userId: number; username: string; isVip: boolean; exp: number } | null {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    // ✅ 使用 TextDecoder 安全解码（防止多字节字符 URIError）
    const jsonPayload = new TextDecoder().decode(
      Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    )
    return JSON.parse(jsonPayload)
  } catch {
    return null
  }
}

function isTokenExpired(token: string): boolean {
  const payload = parseJwtPayload(token)
  if (!payload?.exp) return true
  return payload.exp * 1000 < Date.now()
}
```

### Electron Token 持久化方案

**主进程 IPC handler 实现：**
```typescript
// src/main/index.ts 中添加
import { ipcMain, app } from 'electron'
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'fs'
import { join } from 'path'

const TOKEN_FILE = join(app.getPath('userData'), 'auth-token.json')

ipcMain.handle('token:save', (_event, data: string) => {
  writeFileSync(TOKEN_FILE, data, 'utf-8')
})

ipcMain.handle('token:load', () => {
  if (!existsSync(TOKEN_FILE)) return null
  return readFileSync(TOKEN_FILE, 'utf-8')
})

ipcMain.handle('token:clear', () => {
  if (existsSync(TOKEN_FILE)) unlinkSync(TOKEN_FILE)
})
```

**Preload 桥接：**
```typescript
// src/preload/index.ts 中 contextBridge 增加
tokenStorage: {
  save: (data: string) => ipcRenderer.invoke('token:save', data),
  load: () => ipcRenderer.invoke('token:load'),
  clear: () => ipcRenderer.invoke('token:clear'),
}
```

**Renderer 使用（auth store 中）：**
```typescript
async function saveToStorage() {
  if (!token.value || !user.value) return
  const data = JSON.stringify({ token: token.value, user: user.value })
  await window.electron.tokenStorage.save(data)
}

async function loadFromStorage(): Promise<boolean> {
  const raw = await window.electron.tokenStorage.load()
  if (!raw) return false
  const parsed = JSON.parse(raw)
  if (isTokenExpired(parsed.token)) {
    await window.electron.tokenStorage.clear()
    return false
  }
  token.value = parsed.token
  user.value = parsed.user
  return true
}
```

### UX 规格要点

**颜色系统：**
| 用途 | 颜色值 |
|------|--------|
| 页面背景 | #0d1117 |
| 卡片背景 | #161b22 |
| 输入框背景 | #0d1117 |
| 输入框边框（默认） | #30363d |
| 输入框边框（聚焦） | #58a6ff |
| 输入框边框（错误） | #f44336 |
| 主按钮背景 | #238636 |
| 主按钮悬停 | #2ea043 |
| 标签文字 | #b0b8c4 |
| 主文字 | #e0e0e0 |
| 错误文字 | #f44336 (12px) |

**排版：**
| 元素 | 字号 | 字重 |
|------|------|------|
| 表单标签 | 13px | 500 |
| 输入框文字 | 14px | 400 |
| 按钮文字 | 14px | 500 |
| 错误消息 | 12px | 400 |

**间距（4px 基准）：**
- 标签到输入框: 4px
- 输入框之间: 16px
- 按钮到输入框: 24px
- 卡片内边距: 16px

**圆角：**
- 输入框: 6px (rounded-md)
- 按钮: 6px (rounded-md)
- 卡片: 8px (rounded-lg)

**动画：**
- 输入框聚焦: 150ms ease-out
- 按钮悬停: 150ms ease-out
- Toast 进入: 200ms ease-out
- Toast 退出: 300ms ease-in
- 支持 `prefers-reduced-motion` 系统设置

**客户端验证规则：**
| 字段 | 规则 | 触发 | 错误消息 |
|------|------|------|----------|
| 账号 | `/^[a-zA-Z0-9]{4,20}$/` | onBlur | "账号仅支持字母和数字，4-20 位" |
| 密码 | 长度 6-20 | onBlur | "密码长度 6-20 位" |

**按钮 Loading 状态：**
- 旋转环 CSS 动画，颜色 #58a6ff，尺寸 24px
- 按钮文字替换为 spinner + disabled

**键盘支持：**
- Enter 提交表单
- Tab 切换焦点
- focus-visible 蓝色轮廓 (#58a6ff)

### 路由守卫实现要点

```typescript
// router/index.ts
const routes = [
  { path: '/', redirect: '/login' },
  { path: '/login', component: AuthPage, meta: { requiresAuth: false } },
  { path: '/lobby', component: LobbyPage, meta: { requiresAuth: true } },
  { path: '/battle', component: BattlePage, meta: { requiresAuth: true } },
]

router.beforeEach((to, _from, next) => {
  const authStore = useAuthStore()
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    next('/login')
  } else if (to.path === '/login' && authStore.isAuthenticated) {
    next('/lobby')
  } else {
    next()
  }
})
```

### axios 拦截器实现要点

**⚠️ 致命级补丁：Pinia 循环依赖死锁**

`useAuthStore()` **禁止在模块顶层调用**。在 Vue 初始化阶段，Pinia 尚未挂载，顶层调用会触发 `getActivePinia() was called with no active Pinia` 致命错误。**必须在拦截器回调函数内部按需调用。**

```typescript
// useApi.ts 增强
// ⚠️ 不要在这里 import 后立即调用 useAuthStore()！
import { useAuthStore } from '@/stores/auth'
import router from '@/router'  // 直接导入 router 实例（非 useRouter）

// 请求拦截器：注入 token
apiClient.interceptors.request.use((config) => {
  // ✅ 正确：在回调内部延迟获取 store（此时 Pinia 已挂载）
  const authStore = useAuthStore()
  if (authStore.token) {
    config.headers.Authorization = `Bearer ${authStore.token}`
  }
  return config
})

// 响应拦截器：401 全局处理
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // ✅ 正确：在回调内部延迟获取 store
      const authStore = useAuthStore()
      authStore.clearAuth()
      router.replace('/login')
    }
    return Promise.reject(error)
  }
)
```

**注意事项：**
- axios 拦截器在模块级别注册，但 `useAuthStore()` **必须在回调函数内部调用**（延迟到请求/响应发生时，Pinia 已挂载）
- 导入 `router` 实例而非 `useRouter()`（useRouter 只能在 setup 上下文中使用）
- 需要从 `router/index.ts` 导出 router 实例（`export default router`）

### 架构约束清单（必须遵守）

1. **路由历史模式：** `createMemoryHistory()`（Electron 不支持 hash/web history）
2. **状态管理：** Pinia composition API 风格（参考已有 store）
3. **组件风格：** Vue 3 SFC + `<script setup lang="ts">` + Tailwind CSS
4. **Token 存储：** 内存（Pinia）+ Electron 主进程文件（持久化）
5. **API 调用：** 通过 `apiClient`（axios 实例），禁止直接 new axios
6. **Toast 通知：** 使用 `useToast()` composable
7. **导航：** 登录成功后 `router.replace('/lobby')`（非 push，防止回退）
8. **TypeScript：** 严格模式，禁止 `any`
9. **文件组织：** 功能模块目录组织（features/auth/）
10. **测试共置：** 测试文件与源文件同目录（LoginForm.test.ts）

### 反模式（禁止）

- ❌ 使用 `localStorage` 或 `sessionStorage`（Electron renderer 进程不适用于持久化）
- ❌ 在组件中直接调用 axios（必须通过 apiClient）
- ❌ 使用 `router.push('/lobby')` 登录成功后（必须 replace，防止返回登录页）
- ❌ 在路由守卫中发起网络请求验证 token（本地解析 exp 即可，零网络往返）
- ❌ 安装 `jwt-decode` 包（使用原生 atob + TextDecoder 解析，避免额外依赖）
- ❌ 把 token 明文存在 renderer 进程的文件系统中（必须通过 IPC 存到主进程 userData）
- ❌ 在 LoginForm 中硬编码颜色值（使用 Tailwind CSS 类或 global.css 变量）
- ❌ 跳过表单客户端验证直接提交（先验证再提交，减少无效请求）
- ❌ 在 auth store 中引入 router（会造成循环依赖，router 操作由组件或拦截器处理）
- ❌ **在 useApi.ts 模块顶层调用 `useAuthStore()`**（Pinia 未挂载时致命报错，必须在拦截器回调内部延迟调用）
- ❌ **使用 `decodeURIComponent(atob(...))` 解析 JWT**（多字节字符会抛 URIError，必须用 `TextDecoder`）
- ❌ **在 `App.vue` 的 `onMounted` 中调用 `loadFromStorage()`**（路由守卫已先于 onMounted 执行，导致白屏闪烁，必须在 main.ts 中 `app.use(router)` 之前 await 完成）

### SM 审查补丁（MUST READ — 优先级最高）

以下补丁来自 SM 高级架构审查，属于**生产环境必备的防坑措施**。开发者必须逐条遵循。

**补丁 1：Axios 拦截器里的 Pinia 循环依赖死锁（致命级）**

`useAuthStore()` 在 `useApi.ts` 模块顶层调用会触发 `getActivePinia() was called with no active Pinia` 致命报错。原因：useApi.ts 在 Vue app 初始化时就被加载，此时 Pinia 尚未通过 `app.use(pinia)` 挂载。

```typescript
// ❌ 致命错误 — 模块顶层获取 store
const authStore = useAuthStore()
apiClient.interceptors.request.use((config) => {
  if (authStore.token) { ... }
})

// ✅ 正确 — 拦截器回调内部延迟获取
apiClient.interceptors.request.use((config) => {
  const authStore = useAuthStore()  // 此时 Pinia 已挂载
  if (authStore.token) { ... }
})
```

**补丁 2：parseJwtPayload 的中文字符解析崩溃（防御级）**

原生 `atob` + `decodeURIComponent` 组合在 JWT payload 包含多字节字符时会抛 `URIError: malformed URI sequence`。虽然当前账号限制字母+数字（FR-101），但为绝对健壮性，必须使用 `TextDecoder`：

```typescript
// ❌ 不安全 — 多字节字符崩溃
const jsonPayload = decodeURIComponent(
  atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
)

// ✅ 安全 — TextDecoder 处理任意编码
const jsonPayload = new TextDecoder().decode(
  Uint8Array.from(atob(base64), c => c.charCodeAt(0))
)
```

**补丁 3：路由守卫与异步应用初始化的时序竞争（致命级）**

`loadFromStorage()` 放在 `App.vue` 的 `onMounted` 中会导致路由守卫执行时 Store 仍为空，用户被错误闪退回 `/login`，然后加载完成后又跳回 `/lobby`，造成白屏闪烁。

**`loadFromStorage` 必须在 Vue Router 挂载之前执行完毕：**

```typescript
// main.ts — 正确的初始化顺序
const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

// ✅ 先加载 Token（Top-level Await）
const authStore = useAuthStore()
await authStore.loadFromStorage()

// ✅ 然后再挂载路由（beforeEach 此时能拿到真实 auth 状态）
app.use(router)
app.mount('#app')
```

**执行顺序必须是：** Pinia 挂载 → Token 加载 → Router 挂载 → App 挂载。任何顺序错乱都会导致路由守卫误判。

### 新增文件清单

```
packages/client/src/
├── main/index.ts                    # 🔧 添加 IPC handler（token:save/load/clear）
├── preload/index.ts                 # 🔧 添加 contextBridge tokenStorage API
└── renderer/src/
    ├── main.ts                      # 🔧 添加启动时 loadFromStorage 逻辑
    ├── router/index.ts              # 🔧 添加 meta.requiresAuth + beforeEach 守卫
    ├── stores/auth.ts               # 🔧 重构：添加 user/login/isAuthenticated/持久化
    ├── features/auth/
    │   ├── LoginForm.vue            # 🆕 登录表单组件
    │   ├── LoginForm.test.ts        # 🆕 登录表单测试
    │   └── AuthPage.vue             # 🔧 替换占位为 LoginForm
    └── shared/composables/
        └── useApi.ts                # 🔧 添加请求 token 注入 + 401 全局处理
```

### 依赖情况

**无需安装新依赖。** 所有需要的库已存在：
- `axios` 1.13.6 — HTTP 客户端
- `vue-router` 4.6.3 — 路由
- `pinia` 3.0.4 — 状态管理
- `electron` 41.0.2 — 桌面框架（IPC / contextBridge）
- JWT 解析使用原生 `atob`，无需额外包

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **2.5（互踢 - 客户端侧）** | 监听 WebSocket `auth:force-logout` 事件 → 调用 clearAuth → 弹窗 → 跳转登录页 |
| **2.7（CDK 界面）** | 使用 auth store 中的 user.isVip / vipExpireAt 展示 VIP 状态 |
| **3.1（WebSocket 连接）** | 使用 auth store 中的 token 进行 Socket.io 认证 |
| **所有后续 Epic** | 路由守卫确保未认证用户无法访问受保护页面 |

### Project Structure Notes

- LoginForm.vue 放在 `features/auth/` 目录，与 RegisterForm.vue 并列
- auth store 在已有文件基础上增强，不新建文件
- useApi.ts 在已有文件基础上增强，不新建文件
- router/index.ts 在已有文件基础上增强，不新建文件
- Electron 主进程和 preload 在已有文件基础上添加 IPC handler
- 不修改服务端代码
- 不修改 shared 包

### References

- [Source: epics.md#Story 2.4 — 用户登录界面与路由守卫（客户端）]
- [Source: epics.md#Story 2.3 — 用户登录与 Token 签发（了解 API 契约）]
- [Source: prd.md#FR-103 — 用户账号+密码登录，服务端签发 Token]
- [Source: prd.md#FR-104 — 同一账号同一时刻仅一个有效会话]
- [Source: architecture.md#Client Architecture — Vue 3 + Pinia + Vue Router + Electron]
- [Source: architecture.md#Authentication Patterns — JWT Token + Auto-Login]
- [Source: architecture.md#API Patterns — axios interceptor + Bearer token]
- [Source: ux-design-specification.md#LoginForm — 表单样式规格]
- [Source: ux-design-specification.md#Route Guards — 导航流程规则]
- [Source: ux-design-specification.md#Error Handling — 四层错误反馈策略]
- [Source: 2-3-user-login-and-token-issuance-server.md — 服务端登录实现细节]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

无调试问题。所有实现一次通过。

### Completion Notes List

- ✅ LoginForm.vue 创建完成，遵循 RegisterForm.vue 模式：reactive 表单状态、onBlur 验证、toast 反馈、emit 事件通信
- ✅ auth Store 全面增强：完整 user 信息、login action、isAuthenticated getter（JWT exp 检查）、IPC 持久化、TextDecoder 安全解析
- ✅ Electron 主进程 Token 持久化：ipcMain.handle 注册 token:save/load/clear，userData JSON 文件存储
- ✅ Preload contextBridge 扩展：exposeInMainWorld 添加 tokenStorage API，类型声明已更新
- ✅ 路由守卫实现：meta.requiresAuth 标记、beforeEach 拦截未认证访问、已认证用户 /login → /lobby 重定向
- ✅ axios 拦截器增强：请求注入 Bearer token（回调内延迟获取 store 避免 Pinia 死锁）、401 全局清理+重定向
- ✅ AuthPage.vue 更新：占位替换为 LoginForm 组件，login↔register 模式切换完整
- ✅ main.ts 异步初始化：bootstrap() 确保 Pinia → Token 加载 → Router 挂载顺序，避免白屏闪烁
- ✅ 全部 SM 审查补丁已遵循：Pinia 循环依赖（延迟 useAuthStore）、TextDecoder JWT 解析、路由时序竞争（loadFromStorage 先于 router）
- ✅ 测试基础设施搭建：vitest + @vue/test-utils + happy-dom
- ✅ 27 个测试全部通过：LoginForm 组件测试（10）、auth store 测试（12）、路由守卫测试（5）

### Change Log

- 2026-03-17: Story 2.4 完整实现 — 登录表单、auth store 增强、Electron Token 持久化、路由守卫、axios 拦截器、自动登录、27 个测试

### File List

**新增文件：**
- packages/client/src/renderer/src/features/auth/LoginForm.vue
- packages/client/src/renderer/src/features/auth/LoginForm.test.ts
- packages/client/src/renderer/src/stores/auth.test.ts
- packages/client/src/renderer/src/router/router.test.ts
- packages/client/vitest.config.ts

**修改文件：**
- packages/client/src/renderer/src/stores/auth.ts（重构：添加 user/login/isAuthenticated/持久化）
- packages/client/src/renderer/src/shared/composables/useApi.ts（添加请求 token 注入 + 401 全局处理）
- packages/client/src/renderer/src/router/index.ts（添加 meta.requiresAuth + beforeEach 守卫）
- packages/client/src/renderer/src/features/auth/AuthPage.vue（替换占位为 LoginForm）
- packages/client/src/renderer/src/main.ts（异步初始化 bootstrap: Pinia → Token → Router）
- packages/client/src/main/index.ts（添加 IPC handler: token:save/load/clear）
- packages/client/src/preload/index.ts（添加 contextBridge tokenStorage API）
- packages/client/src/preload/index.d.ts（添加 tokenStorage 类型声明）
- packages/client/package.json（添加 test 脚本和测试依赖）
