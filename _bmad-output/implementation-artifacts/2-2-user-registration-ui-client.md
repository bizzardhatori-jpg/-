# Story 2.2: 用户注册界面（客户端）

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 新玩家,
I want 在客户端看到清晰的注册表单并完成注册,
So that 我可以快速创建账号开始使用软件。

## Acceptance Criteria

1. **AC-1: 注册表单渲染**
   Given 用户在登录页点击"注册"切换到注册表单
   When RegisterForm.vue 渲染完成
   Then 显示账号输入框、密码输入框、图形验证码图片 + 验证码输入框 + 刷新按钮、注册按钮
   And 表单样式遵循 UX 规范：标签上方左对齐 `13px #b0b8c4`，输入框 `40px` 高 `#0d1117` 背景 `#30363d` 边框，聚焦 `#58a6ff`

2. **AC-2: 客户端表单校验**
   Given 用户输入的账号格式不合法（非字母+数字组合，或不在 4-20 位范围）
   When 输入框 `onBlur` 触发校验
   Then 输入框边框变为 `#f44336`，下方显示 `12px` 红色提示文字
   And 密码校验规则：6-20 位，`onBlur` 触发
   And 验证码校验规则：提交时非空校验

3. **AC-3: 验证码图片展示与刷新**
   Given 用户进入注册表单
   When CaptchaImage.vue 挂载时
   Then 自动调用 `GET /api/auth/captcha` 获取验证码 SVG 和 captchaId
   And 用户点击验证码图片或刷新按钮时重新获取新验证码

4. **AC-4: 注册成功**
   Given 用户填写完整且合法的注册信息并点击"注册"
   When 请求 `POST /api/auth/register` 成功返回 `{ code: 201, data: { userId, username } }`
   Then 显示成功 Toast 提示"注册成功"
   And 自动切换到登录表单

5. **AC-5: 注册错误处理**
   Given 注册请求返回任何错误（验证码错误 400、用户名已存在 409、IP 限流 429）
   When 客户端收到错误响应
   Then 通过 Toast 显示服务端返回的 `message` 文本（中文）
   And 验证码错误时自动刷新验证码图片

6. **AC-6: 登录/注册切换**
   Given 登录页和注册页共享同一个页面组件
   When 用户点击"去注册"/"返回登录"链接
   Then 平滑切换表单内容，无页面跳转

7. **AC-7: 键盘支持**
   Given 用户在注册表单中
   When 按下 `Enter` 键
   Then 提交注册表单
   And `Tab` 键可在各字段间正常导航

## Tasks / Subtasks

- [x] **Task 1: 创建 API 请求基础设施** (AC: #3, #4, #5)
  - [x] 1.1 在 `packages/client/src/renderer/src/shared/composables/` 创建 `useApi.ts`
  - [x] 1.2 创建 axios 实例，`baseURL` 从环境变量 `VITE_API_BASE_URL` 读取（默认 `http://localhost:3000`）
  - [x] 1.3 配置 axios 响应拦截器：非 2xx 响应提取 `error.response.data` 的 `message` 字段
  - [x] 1.4 导出类型安全的 `api` 实例和 `useApi()` composable

- [x] **Task 2: 创建 Toast 通知组件** (AC: #4, #5)
  - [x] 2.1 在 `packages/client/src/renderer/src/shared/composables/` 创建 `useToast.ts`
    - **关键实现模式：** 在模块顶层导出一个全局单例响应式数组 `const toasts = ref<Toast[]>([])`
    - 导出 `useToast()` 函数返回 `{ success, error, info }` 方法
    - 每次 push 时检查数组长度，超过 3 条则 `shift()` 踢出最老的
    - 每次 push 后用 `setTimeout(2500)` 自动移除该条目
    - **禁止使用 `render()`/`createVNode()` 命令式 DOM 挂载（Vue 2 老路，Vue 3 中臃肿且易内存泄漏）**
  - [x] 2.2 在 `packages/client/src/renderer/src/shared/components/` 创建 `AppToast.vue`
    - 使用 `<TransitionGroup>` + `v-for="toast in toasts"` 遍历渲染
    - 动效用 Vue 内置 `<TransitionGroup>` 的 `enter-active-class` / `leave-active-class` 配合 Tailwind 动画类
  - [x] 2.3 实现 `toast.error(msg)`、`toast.success(msg)`、`toast.info(msg)` 三种类型
  - [x] 2.4 Toast 样式规格：屏幕上方居中，2.5s 自动消失，从上方 slideDown 进入 + fadeOut 消失，同时最多 3 条
  - [x] 2.5 颜色：error `#f44336`、success `#238636`、info `#58a6ff`
  - [x] 2.6 在 `App.vue` 中挂载 `<AppToast />`

- [x] **Task 3: 创建验证码组件 CaptchaImage.vue** (AC: #3)
  - [x] 3.1 在 `packages/client/src/renderer/src/features/auth/` 创建 `CaptchaImage.vue`
  - [x] 3.2 组件挂载时自动调用 `GET /api/auth/captcha` 获取 `{ captchaId, svg }`
  - [x] 3.3 使用 `v-html` 渲染 SVG 字符串（验证码图片）
    - **关键：** 容器必须加 Tailwind 子元素选择器 `[&>svg]:w-full [&>svg]:h-full` 强制 SVG 填满容器
    - 原因：`svg-captcha` 返回的 SVG 带有硬编码 `width`/`height` 属性，不覆盖会撑爆表单布局
    - 建议容器尺寸：`w-[120px] h-[40px]`（与输入框等高）
  - [x] 3.4 点击图片或刷新图标时重新请求验证码
  - [x] 3.5 通过 `v-model:captchaId` 向父组件暴露当前 captchaId
  - [x] 3.6 暴露 `refresh()` 方法供父组件在错误时调用
  - [x] 3.7 加载中显示 loading 占位（CSS 旋转圆环 `#58a6ff` 24px）

- [x] **Task 4: 创建注册表单 RegisterForm.vue** (AC: #1, #2, #4, #5, #6, #7)
  - [x] 4.1 在 `packages/client/src/renderer/src/features/auth/` 创建 `RegisterForm.vue`
  - [x] 4.2 表单字段：username 输入框、password 输入框（type=password）、CaptchaImage 组件 + captchaAnswer 输入框、注册按钮
  - [x] 4.3 客户端校验逻辑：
    - username：`/^[a-zA-Z0-9]{4,20}$/`，`onBlur` 触发，提示"账号仅支持字母和数字，4-20 位"
    - password：长度 6-20，`onBlur` 触发，提示"密码长度 6-20 位"
    - captchaAnswer：提交时非空校验，提示"请输入验证码"
  - [x] 4.4 校验样式：错误态 `border-color: #f44336` + 下方 `12px #f44336` 提示文字；正常态 `border-color: #30363d`；聚焦态 `border-color: #58a6ff`
  - [x] 4.5 提交请求：`POST /api/auth/register` body `{ username, password, captchaId, captchaAnswer }`
  - [x] 4.6 成功：toast.success("注册成功")，emit `switch-to-login` 事件
  - [x] 4.7 失败：toast.error(服务端 message)，验证码错误时自动调用 `captchaRef.refresh()`
  - [x] 4.8 按钮提交中状态：文字替换为 loading spinner + 禁用点击
  - [x] 4.9 支持 `Enter` 键提交

- [x] **Task 5: 重构 LoginPage.vue 为 AuthPage.vue** (AC: #6)
  - [x] 5.1 重命名 `LoginPage.vue` → `AuthPage.vue`（容纳登录+注册双表单切换）
  - [x] 5.2 内部状态 `mode: 'login' | 'register'` 控制显示哪个表单
  - [x] 5.3 底部显示"没有账号？去注册" / "已有账号？返回登录"切换链接
  - [x] 5.4 页面整体布局：深色全屏 (`bg-[#0d1117]`)，居中卡片 (`bg-[#161b22]` `rounded-lg`)，卡片宽度 `400px`
  - [x] 5.5 卡片内标题：`24px font-semibold text-white`，注册时显示"创建账号"，登录时显示"登录"
  - [x] 5.6 登录表单暂用占位内容（Story 2.4 实现完整登录）

- [x] **Task 6: 更新路由配置** (AC: #6)
  - [x] 6.1 修改 `router/index.ts`：将 `/login` 路由的组件从 `LoginPage` 改为 `AuthPage`
  - [x] 6.2 路由名保持 `Login`（不影响后续 Story 的路由守卫）

- [x] **Task 7: 安装 axios 依赖** (AC: #3, #4)
  - [x] 7.1 在 `packages/client` 执行 `pnpm add axios`
  - [x] 7.2 验证 `import axios from 'axios'` 可正常工作

- [x] **Task 8: 验证与测试** (AC: #1~#7)
  - [x] 8.1 启动开发服务器 `pnpm dev`（在 client 目录）
  - [x] 8.2 确认注册表单正确渲染，所有样式符合 UX 规范
  - [x] 8.3 验证客户端表单校验触发正确（onBlur + 提交时）
  - [x] 8.4 配合后端服务验证完整注册流程（获取验证码 → 填写 → 提交 → 成功 Toast → 切换到登录）
  - [x] 8.5 验证各类错误场景的 Toast 提示
  - [x] 8.6 验证 Enter 键提交、Tab 键导航
  - [x] 8.7 TypeScript 编译零错误

## Dev Notes

### 前置依赖（Story 2.1 已完成）

Story 2.1 已在服务端实现以下接口，本 Story 客户端直接调用：

| 接口 | 方法 | 路径 | 响应 |
|------|------|------|------|
| 获取验证码 | GET | `/api/auth/captcha` | `{ code: 200, data: { captchaId, svg } }` |
| 用户注册 | POST | `/api/auth/register` | 成功：`{ code: 201, data: { userId, username } }` |

**错误响应格式：** `{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }`

### 已有代码模式（必须遵循）

**1. 项目路径与别名：**
- 渲染进程源码根目录：`packages/client/src/renderer/src/`
- 导入别名：`@/` → `packages/client/src/renderer/src/`（已在 tsconfig.web.json 和 electron.vite.config.ts 配置）
- 示例：`import { useAuthStore } from '@/stores/auth'`

**2. Vue 3 + Composition API：**
- 全部使用 `<script setup lang="ts">` 语法
- 状态管理使用 Pinia（Composition API 风格 `defineStore`）

**3. 样式方案：Tailwind CSS v4**
- 已安装 `tailwindcss@^4.2.1` + `@tailwindcss/vite@^4.2.1`
- 全局样式文件：`shared/styles/global.css`（仅含 `@import "tailwindcss"`）
- **Tailwind v4 无 tailwind.config.js 配置文件**，使用 CSS-first 配置方式
- 若需自定义 Design Token（如 `bg-lobby`），在 `global.css` 中用 `@theme` 指令定义

**4. 现有 Auth Store（`stores/auth.ts`）：**
```typescript
// 已有状态：token, isVip, userId
// 已有方法：setToken(), clearAuth()
// 本 Story 无需修改 auth store，注册成功后直接切换到登录表单
```

**5. 现有路由（`router/index.ts`）：**
- 使用 `createMemoryHistory`（Electron 适用）
- 路由：`/` → redirect `/login`，`/login` → LoginPage，`/lobby` → LobbyPage，`/battle` → BattlePage

**6. 现有 LoginPage.vue（占位组件）：**
```vue
<template>
  <div class="flex items-center justify-center min-h-screen bg-gray-900">
    <div class="text-center">
      <h1 class="text-3xl font-bold text-white mb-4">登录</h1>
      <p class="text-gray-400">LoginPage 占位组件</p>
    </div>
  </div>
</template>
```
此组件将被重构为 `AuthPage.vue`，容纳登录+注册表单切换。

**7. App.vue 结构：**
```vue
<template>
  <router-view />
</template>
```
需在此组件中添加 `<AppToast />` 全局 Toast 组件。

**8. main.ts 入口：**
```typescript
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'
import './shared/styles/global.css'
```

### 共享包可用类型（从 `@drug-tracker/shared` 导入）

| 导出名 | 文件来源 | 用途 |
|--------|---------|------|
| `ApiResponse<T>` | `types/api.ts` | API 成功响应类型：`{ code: 200, data: T }` |
| `ApiError` | `types/api.ts` | API 错误响应类型：`{ code, error, message }` |
| `ErrorCode` | `constants/errorCodes.ts` | 错误码枚举（`CAPTCHA_INVALID` 等） |
| `User` | `types/user.ts` | 用户类型定义 |

### UX 设计规范（必须遵循）

**大厅界面色板（登录/注册页使用同一色系）：**

| 角色 | 令牌名 | 色值 |
|------|--------|------|
| 主背景 | `bg-lobby` | `#0d1117` |
| 卡片背景 | `bg-card` | `#161b22` |
| 主按钮 | `btn-primary` | `#238636` |
| 主按钮悬浮 | `btn-primary-hover` | `#2ea043` |
| 输入框背景 | `bg-input` | `#0d1117` |
| 输入框边框 | `border-input` | `#30363d` |
| 输入框聚焦 | `border-focus` | `#58a6ff` |
| 错误色 | — | `#f44336` |

**表单布局规范：**

| 维度 | 值 |
|------|------|
| 标签位置 | 输入框上方，左对齐 `13px #b0b8c4` |
| 标签与输入框间距 | `4px` |
| 输入框高度 | `40px` |
| 输入框间距（垂直） | `16px` |
| 提交按钮与最后字段间距 | `24px` |
| 错误提示与输入框间距 | `4px` |
| 输入框圆角 | `6px` (`rounded-md`) |
| 按钮圆角 | `6px` (`rounded-md`) |
| 卡片圆角 | `8px` (`rounded-lg`) |

**字体规范：**
- 大厅标题：`24px` `font-weight: 600`
- 表单标签/正文：`14px` `font-weight: 400`
- 按钮文字：`14px` `font-weight: 500`
- 错误提示：`12px` `font-weight: 400` `color: #f44336`
- 提示小字：`12px` `color: #4a5568`

**字体颜色层级：**
- 一级（核心数据）：`#e0e0e0`
- 二级（标签信息）：`#b0b8c4`
- 三级（辅助信息）：`#8892a0`
- 四级（占位/禁用）：`#4a5568`

**字体栈（CSS 变量）：**
```css
font-family: -apple-system, BlinkMacSystemFont, "Microsoft YaHei",
             "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
```

**Loading Spinner 规格：**
- CSS 旋转圆环（无 SVG/GIF）
- 颜色：`#58a6ff`
- 尺寸：24px（按钮内）

**Toast 规格：**
- 位置：屏幕上方居中
- 持续：2.5s 自动消失
- 动效：从上方 slideDown 进入 + fadeOut 消失
- 堆叠：同时最多 3 条
- 圆角：`8px` (`rounded-lg`)
- error：`#f44336`，success：`#238636`，info：`#58a6ff`

### 输入校验规则

| 字段 | 规则 | 正则/逻辑 | 触发时机 | 错误提示 |
|------|------|-----------|----------|----------|
| username | 字母+数字，4-20 位 | `/^[a-zA-Z0-9]{4,20}$/` | `onBlur` | "账号仅支持字母和数字，4-20 位" |
| password | 6-20 位 | `length >= 6 && length <= 20` | `onBlur` | "密码长度 6-20 位" |
| captchaAnswer | 非空 | `typeof === 'string' && trim().length > 0` | 提交时 | "请输入验证码" |

**校验样式状态机：**
- 默认态：`border-color: #30363d`
- 聚焦态：`border-color: #58a6ff`（覆盖错误态）
- 错误态：`border-color: #f44336` + 下方红色提示文字
- 通过时静默恢复默认态，**无**绿色成功提示

### 新增文件清单

```
packages/client/src/renderer/src/
├── features/auth/
│   ├── AuthPage.vue              # 🆕 登录/注册容器页面（替代 LoginPage.vue）
│   ├── RegisterForm.vue          # 🆕 注册表单组件
│   └── CaptchaImage.vue          # 🆕 验证码图片组件
├── shared/
│   ├── components/
│   │   └── AppToast.vue          # 🆕 全局 Toast 组件
│   └── composables/
│       ├── useApi.ts             # 🆕 axios 封装
│       └── useToast.ts           # 🆕 Toast 状态管理
```

**修改文件：**
- `App.vue` — 添加 `<AppToast />` 挂载
- `router/index.ts` — 路由组件从 LoginPage 改为 AuthPage
- `features/auth/LoginPage.vue` — 删除（被 AuthPage.vue 替代）

### 架构约束清单（必须遵守）

1. **Tailwind CSS 内联样式：** 优先使用 Tailwind 工具类，仅在无法用工具类表达时使用自定义 CSS
2. **Tailwind v4 自定义色：** 如需在 Tailwind 类中使用自定义颜色（如 `bg-lobby`），在 `global.css` 中用 `@theme` 定义；或直接使用 `bg-[#0d1117]` arbitrary value 语法
3. **Tailwind v4 状态变体语法：** focus 边框务必写成 `focus:border-[#58a6ff] outline-none`（不要遗漏 `outline-none`，否则浏览器默认 outline 会覆盖自定义边框）；错误态与聚焦态并存时，聚焦态优先覆盖错误态边框色
3. **组件通信：** 父子组件通过 `props` + `emit`，跨组件通过 Pinia Store
4. **API 调用层级：** 组件 → composable/service → axios 实例，不在组件内直接调用 `axios`
5. **错误处理链路：** axios 响应拦截器统一捕获非 2xx → 组件 catch 中调用 `toast.error(message)`
6. **类型安全：** 禁止 `any`，API 响应使用 `@drug-tracker/shared` 的 `ApiResponse<T>` / `ApiError` 类型
7. **无需 i18n：** 所有界面文案直接硬编码中文
8. **无需单元测试：** 客户端 UI 组件本阶段不写自动化测试（Story 2.1 已覆盖服务端测试）

### 反模式（禁止）

- ❌ 使用 `fetch` 替代 `axios`（本项目统一用 axios，后续请求拦截器、token 注入等依赖 axios 拦截器）
- ❌ 在组件中直接 `import axios from 'axios'` 发请求（必须通过 `useApi` composable）
- ❌ 使用 Element Plus / Ant Design 等 UI 库（客户端使用 Tailwind 手写，仅管理后台用 Element Plus）
- ❌ 在客户端重复定义 `ApiResponse`、`ApiError` 等类型（必须从 `@drug-tracker/shared` 导入）
- ❌ 使用 `localStorage` 操作（Electron 环境使用 Electron Store 或内存，本 Story 注册流程无需持久化）
- ❌ 在 CaptchaImage 中使用 `<img src="data:image/svg+xml;...">` 编码 SVG（直接 `v-html` 渲染 SVG 字符串）
- ❌ 注册成功后自动登录（PRD 未要求，本 Story 仅切换到登录表单）
- ❌ 把密码明文存储在任何地方
- ❌ 在错误时不刷新验证码（验证码错误后必须自动刷新）
- ❌ Toast 使用 `render()`/`createVNode()` 命令式 DOM 挂载（必须用响应式 `ref` 数组 + `<TransitionGroup>` 声明式渲染）
- ❌ 网络异常时让 Toast 弹出 Axios 英文报错（拦截器必须有中文 fallback）

### SM 审查补丁（MUST READ — 优先级最高）

以下四条补丁来自 SM 高级前端架构审查，属于 **Vue 3 + Tailwind v4 环境下的致命级防坑措施**。开发者必须逐条遵循，不可跳过。

**补丁 1：Vue 3 全局 Toast 实现模式（致命级 — 走错路浪费大量 Token）**

在 Vue 3 中实现全局 Toast 的唯一正确方式是**声明式响应式数组**，禁止 Vue 2 时代的命令式 DOM 挂载。

```typescript
// useToast.ts — 正确模式
import { ref } from 'vue'

interface Toast {
  id: number
  type: 'success' | 'error' | 'info'
  message: string
}

const toasts = ref<Toast[]>([])  // 模块级单例，所有组件共享
let nextId = 0

function addToast(type: Toast['type'], message: string) {
  const id = nextId++
  toasts.value.push({ id, type, message })
  if (toasts.value.length > 3) toasts.value.shift()  // 超过3条踢最老
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }, 2500)
}

export function useToast() {
  return {
    success: (msg: string) => addToast('success', msg),
    error: (msg: string) => addToast('error', msg),
    info: (msg: string) => addToast('info', msg),
  }
}
export { toasts }  // AppToast.vue 直接 import 此数组
```

```vue
<!-- AppToast.vue — 正确模式 -->
<script setup lang="ts">
import { toasts } from '@/shared/composables/useToast'
</script>
<template>
  <div class="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2">
    <TransitionGroup name="toast">
      <div v-for="toast in toasts" :key="toast.id" ...>
        {{ toast.message }}
      </div>
    </TransitionGroup>
  </div>
</template>
```

**补丁 2：SVG 验证码尺寸自适应（致命级 — 不加则表单布局爆炸）**

`svg-captcha` 返回的 SVG 字符串内含硬编码的 `width="150"` `height="50"` 属性。不覆盖会撑破表单。

```vue
<!-- CaptchaImage.vue 中渲染容器必须加子元素选择器 -->
<div
  v-html="svgData"
  class="w-[120px] h-[40px] rounded-md overflow-hidden cursor-pointer
         [&>svg]:w-full [&>svg]:h-full"
  @click="refresh"
/>
```

`[&>svg]:w-full [&>svg]:h-full` 是 Tailwind 的 arbitrary variant 语法，生成 `& > svg { width: 100%; height: 100% }` 选择器，强制 SVG 填满容器。

**补丁 3：Axios 网络宕机错误兜底（致命级 — 不加则用户看到英文乱码）**

当服务端完全未启动（`ERR_CONNECTION_REFUSED`）或网络断开时，`error.response` 为 `undefined`，原始 `error.message` 是 Axios 英文报错（如 `Network Error`）。必须用中文 fallback 覆盖。

```typescript
// 拦截器必须写成这样（已在 useApi 实现要点中修正）
error.message = apiError?.message || '网络连接失败，请检查服务器状态'
```

**补丁 4：Tailwind v4 focus 状态变体语法（防坑级 — 容易语法错乱）**

在 Tailwind v4 中使用 arbitrary value 的 focus 状态：

```html
<!-- ✅ 正确写法 -->
<input class="border border-[#30363d] focus:border-[#58a6ff] outline-none ..." />

<!-- ❌ 错误写法（遗漏 outline-none，浏览器默认 outline 遮挡自定义边框） -->
<input class="border border-[#30363d] focus:border-[#58a6ff] ..." />
```

当输入框同时处于错误态和聚焦态时，聚焦态应覆盖错误态。实现方式：错误态用普通类名 `border-[#f44336]`，聚焦态用 `focus:border-[#58a6ff]`（CSS 优先级自然高于非伪类）。

### useApi 实现要点

```typescript
// shared/composables/useApi.ts
import axios from 'axios'
import type { ApiError } from '@drug-tracker/shared'

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
})

// 响应拦截器：提取错误信息
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // 提取服务端返回的错误信息
    const apiError: ApiError | undefined = error.response?.data
    // 🚨 关键：兜底网络宕机场景（ERR_CONNECTION_REFUSED 时 error.response 为 undefined）
    error.message = apiError?.message || '网络连接失败，请检查服务器状态'
    return Promise.reject(error)
  }
)

export { apiClient }
```

**后续 Story 扩展：** Story 2.4 登录实现后会在请求拦截器中注入 `Authorization: Bearer {token}` 头。本 Story 的 captcha 和 register 接口无需 Token。

### CaptchaImage 组件接口设计

```typescript
// Props
interface CaptchaImageProps {
  // 无 props，自治组件
}

// Emits
interface CaptchaImageEmits {
  (e: 'update:captchaId', id: string): void
}

// Expose
interface CaptchaImageExpose {
  refresh: () => Promise<void>
}
```

### RegisterForm 组件接口设计

```typescript
// Emits
interface RegisterFormEmits {
  (e: 'switch-to-login'): void  // 注册成功后通知父组件切换
}
```

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **2.4（登录界面 - 客户端）** | 复用 AuthPage.vue 容器、useApi composable、useToast composable、AppToast 组件 |
| **2.7（CDK 激活界面 - 客户端）** | 复用 useApi、useToast 基础设施 |
| **3.2（大厅 UI）** | 复用 useToast 基础设施 |

### 环境变量配置

在 `packages/client/.env.development`（如不存在则创建）：
```
VITE_API_BASE_URL=http://localhost:3000
```

Vite 通过 `import.meta.env.VITE_API_BASE_URL` 访问。

### Project Structure Notes

- 所有新增文件在 `packages/client/src/renderer/src/` 目录下
- 遵循 feature-based 目录组织：auth 相关组件放 `features/auth/`
- 共享组件放 `shared/components/`，共享 composable 放 `shared/composables/`
- 不修改 server 或 shared 包任何文件
- 不修改 Pinia stores（本 Story 注册流程不涉及持久化状态）

### References

- [Source: epics.md#Story 2.2 — 用户注册界面（客户端）]
- [Source: prd.md#FR-101 — 自定义账号+密码注册 + 图形验证码]
- [Source: architecture.md#Frontend Architecture — Pinia Store 拆分]
- [Source: architecture.md#API & Communication Patterns — REST 响应格式]
- [Source: architecture.md#Implementation Patterns — 反模式禁令]
- [Source: ux-design-specification.md#Form Patterns — 表单校验规范]
- [Source: ux-design-specification.md#大厅界面色板 — 输入框/按钮色值]
- [Source: ux-design-specification.md#Typography System — 字号层级]
- [Source: ux-design-specification.md#Navigation Patterns — 登录/注册页导航]
- [Source: ux-design-specification.md#Loading & Empty States — Loading spinner/Toast 规格]
- [Source: ux-design-specification.md#Keyboard & Shortcut Patterns — Enter/Tab 支持]
- [Source: 2-1-user-registration-server-prisma-user-model.md — 服务端注册 API 接口规格]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

无调试问题。TypeScript 编译零错误通过。

### Completion Notes List

- Task 7: 安装 axios ^1.13.6 至 packages/client
- Task 1: 创建 useApi.ts — axios 实例 + 响应拦截器（提取服务端错误 message，中文兜底网络宕机）+ .env.development 环境变量配置
- Task 2: 创建 useToast.ts（模块级单例 ref 数组，3 条上限，2.5s 自动移除）+ AppToast.vue（TransitionGroup 声明式渲染，slideDown/fadeOut 动效）+ App.vue 挂载
- Task 3: 创建 CaptchaImage.vue — onMounted 自动获取、v-html SVG 渲染、[&>svg] 选择器强制填满、点击/刷新按钮重新获取、defineExpose refresh、loading spinner
- Task 4: 创建 RegisterForm.vue — 完整表单校验（username onBlur 正则、password onBlur 长度、captchaAnswer 提交时非空）、校验样式状态机（错误态红、聚焦态覆盖）、POST /api/auth/register 提交、成功 toast + emit switch-to-login、失败 toast + 验证码自动刷新、Enter 键提交、按钮 loading spinner
- Task 5: 创建 AuthPage.vue（替代 LoginPage.vue）— mode 状态切换登录/注册、深色全屏居中卡片布局、切换链接、登录占位待 Story 2.4
- Task 6: 路由 /login 组件从 LoginPage 改为 AuthPage，路由名保持 Login
- Task 8: TypeScript 全量编译零错误通过

### File List

**新增文件：**
- packages/client/.env.development — VITE_API_BASE_URL 环境变量
- packages/client/src/renderer/src/shared/composables/useApi.ts — axios 封装
- packages/client/src/renderer/src/shared/composables/useToast.ts — Toast 状态管理
- packages/client/src/renderer/src/shared/components/AppToast.vue — 全局 Toast 组件
- packages/client/src/renderer/src/features/auth/CaptchaImage.vue — 验证码图片组件
- packages/client/src/renderer/src/features/auth/RegisterForm.vue — 注册表单组件
- packages/client/src/renderer/src/features/auth/AuthPage.vue — 登录/注册容器页面

**修改文件：**
- packages/client/src/renderer/src/App.vue — 添加 AppToast 挂载
- packages/client/src/renderer/src/router/index.ts — 路由组件从 LoginPage 改为 AuthPage
- packages/client/package.json — 添加 axios 依赖

**删除文件：**
- packages/client/src/renderer/src/features/auth/LoginPage.vue — 被 AuthPage.vue 替代
