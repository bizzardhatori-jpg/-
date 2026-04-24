# Story 3.2: 大厅布局与通用 UI 组件

Status: done

## Story

As a 已登录玩家,
I want 进入一个信息清晰、操作便捷的大厅界面,
So that 我可以快速选择创建或加入房间。

## Acceptance Criteria

1. **AC-1: 大厅布局渲染（UX-DR10）**
   Given 用户登录成功跳转至大厅
   When LobbyPage.vue 渲染完成
   Then 显示 GitHub Dark 深色风格大厅（背景 bg-lobby #0d1117）
   And 左侧栏占宽 30%：显示 UserProfilePanel.vue（UX-DR24），包含头像/用户名/VIP 状态及剩余有效时长
   And 左侧栏集成 CdkInput.vue（Epic 2 已开发）和 VipBanner.vue（Epic 2 已开发）
   And 右侧主区占宽 70%：垂直居中展示"加入房间"和"创建房间"两个操作卡片占位区域

2. **AC-2: Loading 状态（UX-DR28）**
   Given 大厅页面加载中
   When 数据尚未就绪（WebSocket 未连接）
   Then 显示全屏 loading spinner（#58a6ff）+ 文字"正在连接服务器..."

3. **AC-3: AppToast 全局 Toast（UX-DR15）**
   Given AppToast.vue 全局 Toast 组件（已在 Epic 2 开发）
   When 任意位置调用 `useToast().show({ type, message })`
   Then 屏幕上方居中显示 Toast（error #f44336 / success #238636 / info #58a6ff）
   And slideDown 进入 + fadeOut 消失，2.5s 自动消失，最多同时 3 条堆叠
   **注意：** 验证已有 AppToast 是否满足以上规格，如有差异则修复

4. **AC-4: ConfirmDialog 确认弹窗（UX-DR16）**
   Given ConfirmDialog.vue 确认弹窗组件开发完成
   When 调用确认弹窗
   Then 居中 Modal + 半透明遮罩层 + 警告文案 + 确认按钮（danger: #f44336 / primary: #238636）+ 灰色取消文字链接
   And 圆角 12px，Escape 键可关闭

5. **AC-5: 按钮层级体系（UX-DR19）**
   Given 按钮层级体系实现
   When 各组件使用按钮
   Then 支持 Primary（实心填充 #238636）、Secondary（描边 #30363d）、Text（无边框灰色）三级按钮
   And 标准尺寸 8px×16px padding、14px 字号、6px 圆角、禁用态 opacity 0.5

6. **AC-6: Electron 窗口尺寸记忆**
   Given 用户调整窗口大小
   When 窗口尺寸/位置变更
   Then 记忆存储至 Electron Store，下次启动恢复
   And 窗口最小宽度锁定 400px（UX-DR2 已在 1.4 设置）

7. **AC-7: 页面路由导航体系（UX-DR27）**
   Given 在大厅和战斗面板之间的导航
   When 加入房间成功 → 跳转战斗面板
   And 退出房间 → 跳转大厅
   And 被踢/解散时 Toast 提示 + 自动跳转大厅

## Tasks / Subtasks

- [ ] **Task 1: 创建 BaseButton.vue 三级按钮组件** (AC: #5)
  - [ ] 1.1 创建 `shared/components/BaseButton.vue`
  - [ ] 1.2 Props：`variant: 'primary' | 'secondary' | 'text'`，`disabled: boolean`，`loading: boolean`，`size: 'sm' | 'md'`
  - [ ] 1.3 Primary：bg #238636, hover #2ea043, 白色文字
  - [ ] 1.4 Secondary：border #30363d, 透明背景, #c9d1d9 文字
  - [ ] 1.5 Text：无边框, 透明背景, #8b949e 文字, hover #c9d1d9
  - [ ] 1.6 标准尺寸：padding 8px 16px, font-size 14px, border-radius 6px
  - [ ] 1.7 禁用态：opacity 0.5, cursor not-allowed, pointer-events none
  - [ ] 1.8 Loading 态：显示 spinner + 禁用点击

- [ ] **Task 2: 创建 LoadingSpinner.vue 全屏加载组件** (AC: #2)
  - [ ] 2.1 创建 `shared/components/LoadingSpinner.vue`
  - [ ] 2.2 Props：`message: string`（默认"加载中..."）
  - [ ] 2.3 全屏居中：fixed inset-0, bg #0d1117, z-40
  - [ ] 2.4 旋转动画 spinner（#58a6ff 色），CSS animation spin
  - [ ] 2.5 文字在 spinner 下方居中显示

- [ ] **Task 3: 创建 ConfirmDialog.vue 确认弹窗组件** (AC: #4)
  - [ ] 3.1 创建 `shared/components/ConfirmDialog.vue`
  - [ ] 3.2 创建 `shared/composables/useConfirmDialog.ts` 提供命令式调用
  - [ ] 3.3 Props：`title: string`、`message: string`、`confirmText: string`、`confirmVariant: 'danger' | 'primary'`
  - [ ] 3.4 遮罩层：fixed inset-0, bg black/60, z-50
  - [ ] 3.5 对话框容器：居中, bg #161b22, 圆角 12px, border #30363d, max-width 400px
  - [ ] 3.6 确认按钮：danger = bg #f44336 / primary = bg #238636（使用 BaseButton）
  - [ ] 3.7 取消按钮：灰色文字链接（使用 BaseButton variant="text"）
  - [ ] 3.8 Escape 键 + 点击遮罩层关闭（触发取消）
  - [ ] 3.9 `useConfirmDialog()` 返回 `confirm(options): Promise<boolean>`，命令式调用
  - [ ] 3.10 **并发防护（补丁 1）：** 弹窗已打开时再次调用 `confirm()` 必须立即返回 `Promise.resolve(false)`，防止 resolvePromise 覆盖导致前一个 Promise 永久悬挂
  - [ ] 3.11 **Escape 监听集成在 composable 内：** 弹窗打开时注册 keydown 监听，关闭时必须 removeEventListener 清理

- [ ] **Task 4: 创建 UserProfilePanel.vue 用户信息面板** (AC: #1)
  - [ ] 4.1 创建 `features/room/UserProfilePanel.vue`
  - [ ] 4.2 显示用户头像占位（首字母圆形头像，bg #30363d）
  - [ ] 4.3 显示用户名（从 authStore.user.username 读取）
  - [ ] 4.4 VIP 有效时显示 VipStatusBadge 组件
  - [ ] 4.5 面板背景 #161b22, 圆角 8px, padding 16px

- [ ] **Task 5: 重构 LobbyPage.vue 为正式大厅布局** (AC: #1, #2, #7)
  - [ ] 5.1 重构 `features/room/LobbyPage.vue`：两栏布局 flex，左 30% 右 70%
  - [ ] 5.2 左侧栏：UserProfilePanel + VipBanner + CdkInput（仅当 CdkInput 可见时显示）
  - [ ] 5.3 右侧主区：垂直居中，两个操作卡片占位（"加入房间"和"创建房间"，本 Story 仅放占位 div + 文字）
  - [ ] 5.4 占位卡片样式：bg #161b22, border #30363d, 圆角 8px, hover border #58a6ff
  - [ ] 5.5 整体背景 #0d1117
  - [ ] 5.6 接入 LoadingSpinner：当 WebSocket 未连接时显示（如 Story 3.1 已实现 `useWebSocket`，则用 `isConnected`；否则用临时 `isLoading` ref 模拟，3.1 完成后替换）

- [ ] **Task 6: 验证并补齐 AppToast 规格** (AC: #3)
  - [ ] 6.1 检查已有 AppToast.vue 是否满足 slideDown 进入 + fadeOut 消失动画
  - [ ] 6.2 检查 2.5s 自动消失逻辑是否正确
  - [ ] 6.3 检查最多同时 3 条堆叠限制
  - [ ] 6.4 如有差异，修复至完全满足 AC-3 规格

- [ ] **Task 7: Electron 窗口尺寸/位置记忆** (AC: #6)
  - [ ] 7.1 在 Electron 主进程中（`src/main/index.ts`）监听窗口 `resize` 和 `move` 事件
  - [ ] 7.2 使用 `electron-store` 或直接 `fs` 写入 JSON 持久化窗口 bounds（x, y, width, height）
  - [ ] 7.3 启动时读取持久化的 bounds，传入 `new BrowserWindow(bounds)`
  - [ ] 7.4 加防抖（原生 setTimeout 500ms），**禁止引入 lodash**（项目未安装，详见补丁 2）
  - [ ] 7.5 验证最小宽度 400px 限制仍生效

- [ ] **Task 8: 测试** (AC: #1~#7)
  - [ ] 8.1 BaseButton.test.ts：三种 variant 渲染、disabled 态、loading 态
  - [ ] 8.2 ConfirmDialog.test.ts：渲染、confirm/cancel 回调、Escape 关闭、并发调用防护
  - [ ] 8.3 UserProfilePanel.test.ts：显示用户名、VIP 状态
  - [ ] 8.4 LobbyPage.test.ts：两栏布局渲染、组件集成

- [ ] **Task 9: Electron 无边框窗口拖拽区域 CSS** (AC: #6)
  - [ ] 9.1 如果使用 `titleBarStyle: 'hidden'` 或 `frame: false`，必须在 `global.css` 中添加拖拽区域规则（详见补丁 3）
  - [ ] 9.2 为所有交互元素（button, input, a, select, textarea）添加 `-webkit-app-region: no-drag` 排除规则
  - [ ] 9.3 如果保留系统原生标题栏（`frame: true`），则跳过此 Task

## Dev Notes

### Story 3.1 提供的关键依赖

Story 3.1 创建了 `useWebSocket` composable，本 Story 需要用到：

| 依赖 | 来源 | 用途 |
|------|------|------|
| `useWebSocket().isConnected` | `shared/composables/useWebSocket.ts` | 大厅 Loading 状态判断：未连接时显示"正在连接服务器..." |
| `useWebSocket().connect()` | 同上 | 大厅 onMounted 时调用建立 Socket 连接 |

**如果 Story 3.1 尚未实现：** 使用临时 `const isLoading = ref(true); setTimeout(() => isLoading.value = false, 1000)` 占位，并在代码中标注 `// TODO: Replace with useWebSocket().isConnected when Story 3.1 is complete`。

### Epic 2 已有组件（直接复用，禁止重建）

| 组件 | 路径 | 状态 |
|------|------|------|
| `AppToast.vue` | `shared/components/AppToast.vue` | ✅ 已有，验证规格后可能需微调 |
| `useToast.ts` | `shared/composables/useToast.ts` | ✅ 已有，success/error/info 三种类型，2.5s 消失，max 3 条 |
| `CdkInput.vue` | `features/auth/CdkInput.vue` | ✅ 已有（Story 2.7），直接集成到左侧栏 |
| `VipBanner.vue` | `shared/components/VipBanner.vue` | ✅ 已有（Story 2.7），直接集成到左侧栏 |
| `VipStatusBadge.vue` | `shared/components/VipStatusBadge.vue` | ✅ 已有（Story 2.7），集成到 UserProfilePanel |
| `useApi.ts` | `shared/composables/useApi.ts` | ✅ 已有，axios 拦截器 + 401 自动清理 |

### 客户端项目结构要点

**关键路径前缀：** `packages/client/src/renderer/src/`

```
renderer/src/
├── App.vue                      # ✅ 已有（<router-view /> + <AppToast />）
├── main.ts                      # ✅ 已有（Pinia + Router + loadFromStorage 初始化）
├── features/
│   ├── auth/
│   │   ├── AuthPage.vue         # ✅ 已有
│   │   ├── CdkInput.vue         # ✅ 已有（本 Story 集成到大厅左栏）
│   │   ├── LoginForm.vue        # ✅ 已有
│   │   └── RegisterForm.vue     # ✅ 已有
│   ├── room/
│   │   ├── LobbyPage.vue        # 🔧 重构为正式两栏布局
│   │   └── UserProfilePanel.vue # 🆕 用户信息面板
│   └── drug-grid/
│       └── BattlePage.vue       # ✅ 已有占位
├── shared/
│   ├── components/
│   │   ├── AppToast.vue         # ✅ 已有（验证规格）
│   │   ├── BaseButton.vue       # 🆕 三级按钮
│   │   ├── ConfirmDialog.vue    # 🆕 确认弹窗
│   │   ├── LoadingSpinner.vue   # 🆕 全屏加载
│   │   ├── VipBanner.vue        # ✅ 已有
│   │   └── VipStatusBadge.vue   # ✅ 已有
│   ├── composables/
│   │   ├── useApi.ts            # ✅ 已有
│   │   ├── useToast.ts          # ✅ 已有
│   │   └── useConfirmDialog.ts  # 🆕 确认弹窗 composable
│   └── styles/
│       └── global.css           # ✅ 已有（Tailwind 入口）
├── stores/
│   ├── auth.ts                  # ✅ 已有（含 VIP 计算）
│   ├── room.ts                  # ✅ 已有（占位）
│   └── config.ts                # ✅ 已有
└── router/
    └── index.ts                 # ✅ 已有（/lobby 路由已配置）
```

### LobbyPage.vue 重构方案

```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import UserProfilePanel from './UserProfilePanel.vue'
import VipBanner from '@/shared/components/VipBanner.vue'
import CdkInput from '@/features/auth/CdkInput.vue'
import LoadingSpinner from '@/shared/components/LoadingSpinner.vue'
// import { useWebSocket } from '@/shared/composables/useWebSocket' // Story 3.1

const authStore = useAuthStore()
const showCdkInput = ref(false)

// TODO: Replace with useWebSocket().isConnected when Story 3.1 is complete
const isConnected = ref(false)
onMounted(() => {
  setTimeout(() => { isConnected.value = true }, 1000)
})
</script>

<template>
  <LoadingSpinner v-if="!isConnected" message="正在连接服务器..." />

  <div v-else class="flex h-screen" style="background: #0d1117;">
    <!-- 左侧栏 30% -->
    <aside class="w-[30%] min-w-[200px] p-4 flex flex-col gap-4 overflow-y-auto"
           style="background: #0d1117; border-right: 1px solid #30363d;">
      <UserProfilePanel />
      <VipBanner @activate-click="showCdkInput = true" />
      <CdkInput v-if="showCdkInput || authStore.isVipExpired" />
    </aside>

    <!-- 右侧主区 70% -->
    <main class="flex-1 flex items-center justify-center gap-6 p-8">
      <!-- 占位卡片：加入房间（Story 3.4 实现） -->
      <div class="w-64 h-48 rounded-lg flex items-center justify-center cursor-pointer
                  transition-colors duration-200"
           style="background: #161b22; border: 1px solid #30363d;"
           @mouseenter="$event.currentTarget.style.borderColor = '#58a6ff'"
           @mouseleave="$event.currentTarget.style.borderColor = '#30363d'">
        <span style="color: #8b949e; font-size: 16px;">加入房间</span>
      </div>

      <!-- 占位卡片：创建房间（Story 3.3 实现） -->
      <div v-if="authStore.isVip"
           class="w-64 h-48 rounded-lg flex items-center justify-center cursor-pointer
                  transition-colors duration-200"
           style="background: #161b22; border: 1px solid #30363d;"
           @mouseenter="$event.currentTarget.style.borderColor = '#58a6ff'"
           @mouseleave="$event.currentTarget.style.borderColor = '#30363d'">
        <span style="color: #8b949e; font-size: 16px;">创建房间</span>
      </div>
    </main>
  </div>
</template>
```

### ConfirmDialog + useConfirmDialog 实现要点

```typescript
// shared/composables/useConfirmDialog.ts
import { ref } from 'vue'

interface ConfirmOptions {
  title: string
  message: string
  confirmText?: string
  confirmVariant?: 'danger' | 'primary'
}

const isOpen = ref(false)
const options = ref<ConfirmOptions>({ title: '', message: '' })
let resolvePromise: ((value: boolean) => void) | null = null

export function useConfirmDialog() {
  function confirm(opts: ConfirmOptions): Promise<boolean> {
    // 补丁 1：拦截并发调用，防止 Promise 悬挂（前一个 resolve 被覆盖导致内存泄漏）
    if (isOpen.value) return Promise.resolve(false)

    options.value = opts
    isOpen.value = true

    // 补丁 1：Escape 监听内聚到 composable，弹窗关闭时自动清理
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel()
    }
    window.addEventListener('keydown', handleEsc)

    return new Promise<boolean>((resolve) => {
      resolvePromise = (val: boolean) => {
        window.removeEventListener('keydown', handleEsc) // 必须清理，否则 N 次调用堆积 N 个监听器
        resolve(val)
      }
    })
  }

  function handleConfirm() {
    isOpen.value = false
    resolvePromise?.(true)
    resolvePromise = null
  }

  function handleCancel() {
    isOpen.value = false
    resolvePromise?.(false)
    resolvePromise = null
  }

  return { isOpen, options, confirm, handleConfirm, handleCancel }
}
```

```vue
<!-- shared/components/ConfirmDialog.vue -->
<!-- 注意：Escape 监听已在 useConfirmDialog composable 内处理，组件无需重复监听 -->
<script setup lang="ts">
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import BaseButton from './BaseButton.vue'

const { isOpen, options, handleConfirm, handleCancel } = useConfirmDialog()
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center"
         style="background: rgba(0,0,0,0.6);"
         @click.self="handleCancel">
      <div class="w-full max-w-[400px] p-6"
           style="background: #161b22; border: 1px solid #30363d; border-radius: 12px;">
        <h3 class="text-lg font-semibold mb-2" style="color: #e6edf3;">{{ options.title }}</h3>
        <p class="mb-6" style="color: #8b949e;">{{ options.message }}</p>
        <div class="flex justify-end gap-3">
          <BaseButton variant="text" @click="handleCancel">取消</BaseButton>
          <BaseButton
            :variant="options.confirmVariant === 'danger' ? 'primary' : 'primary'"
            :style="options.confirmVariant === 'danger' ? 'background: #f44336;' : ''"
            @click="handleConfirm">
            {{ options.confirmText || '确认' }}
          </BaseButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
```

**注意：** ConfirmDialog 必须在 App.vue 中注册（与 AppToast 并列），确保全局可调用。

### BaseButton.vue 实现要点

```vue
<script setup lang="ts">
defineProps<{
  variant?: 'primary' | 'secondary' | 'text'
  disabled?: boolean
  loading?: boolean
}>()
</script>

<template>
  <button
    :disabled="disabled || loading"
    class="inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150"
    :class="[
      'px-4 py-2 text-sm rounded-md',
      disabled || loading ? 'opacity-50 cursor-not-allowed pointer-events-none' : '',
      variant === 'secondary'
        ? 'bg-transparent border'
        : variant === 'text'
          ? 'bg-transparent border-none'
          : '',
    ]"
    :style="{
      ...(variant === 'primary' || !variant
        ? { background: '#238636', color: '#fff' }
        : variant === 'secondary'
          ? { borderColor: '#30363d', color: '#c9d1d9' }
          : { color: '#8b949e' }),
    }"
  >
    <!-- spinner for loading -->
    <svg v-if="loading" class="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" class="opacity-25" />
      <path d="M4 12a8 8 0 018-8" stroke="currentColor" stroke-width="3" stroke-linecap="round" class="opacity-75" />
    </svg>
    <slot />
  </button>
</template>
```

### Electron 窗口尺寸记忆要点

```typescript
// src/main/index.ts（Electron 主进程）
import { app, BrowserWindow } from 'electron'
import Store from 'electron-store'

const store = new Store()

function createWindow() {
  const defaultBounds = { width: 1024, height: 768 }
  const savedBounds = store.get('windowBounds', defaultBounds) as Electron.Rectangle

  const mainWindow = new BrowserWindow({
    ...savedBounds,
    minWidth: 400,
    // ... 其他配置
  })

  // 防抖保存窗口位置
  let saveTimeout: NodeJS.Timeout | null = null
  const saveBounds = () => {
    if (saveTimeout) clearTimeout(saveTimeout)
    saveTimeout = setTimeout(() => {
      if (!mainWindow.isDestroyed()) {
        store.set('windowBounds', mainWindow.getBounds())
      }
    }, 500)
  }

  mainWindow.on('resize', saveBounds)
  mainWindow.on('move', saveBounds)
}
```

**注意：** 需检查 `electron-store` 是否已在 devDependencies 中。如未安装，使用 `pnpm add electron-store --filter @drug-tracker/client`。如果 `electron-store` 与 Electron 版本不兼容，可直接用 `fs.writeFileSync` 写 JSON 到 `app.getPath('userData')` 目录。

**⚠️ 补丁 2 — 禁止 lodash：** 项目未安装 lodash，防抖必须使用原生 `setTimeout` + `clearTimeout`（如上方代码所示）。**不得** `import debounce from 'lodash/debounce'`——这会导致构建阶段报错 `Cannot find module 'lodash'`，且引入整包 lodash 增加 ~70 KB 体积毫无必要。

### Electron 无边框窗口拖拽区域 CSS（补丁 3）

如果项目使用 `titleBarStyle: 'hidden'` 或 `frame: false`（无原生标题栏），必须在 `global.css` 中添加 `-webkit-app-region` 规则，否则窗口无法拖拽移动。

```css
/* global.css — 仅当 frame:false / titleBarStyle:'hidden' 时生效 */

/* 顶部拖拽区域 —— 替代系统标题栏 */
.drag-region {
  -webkit-app-region: drag;
  height: 32px;         /* 与系统标题栏等高 */
  width: 100%;
  position: fixed;
  top: 0;
  left: 0;
  z-index: 9999;
}

/* 所有交互元素必须排除拖拽，否则 click 事件被吞噬 */
button, input, a, select, textarea,
[role="button"], .no-drag {
  -webkit-app-region: no-drag;
}
```

**使用方式：** 在 `App.vue` 最外层添加 `<div class="drag-region" />`，或在 LobbyPage 顶部放置。如果保留系统原生标题栏（`frame: true`），则**跳过此项**，无需添加任何拖拽 CSS。

### 设计色值速查表（GitHub Dark 风格）

| 用途 | 色值 | Tailwind |
|------|------|----------|
| 页面背景 | #0d1117 | — |
| 卡片/面板背景 | #161b22 | — |
| 边框 | #30363d | — |
| 悬浮边框 | #58a6ff | — |
| 主要文字 | #e6edf3 | — |
| 次要文字 | #8b949e | — |
| 辅助文字 | #b0b8c4 | — |
| Primary 按钮 | #238636 | — |
| Primary hover | #2ea043 | — |
| Danger 按钮 | #f44336 | — |
| Success Toast | #238636 | — |
| Error Toast | #f44336 | — |
| Info / Spinner | #58a6ff | — |

**注意：** 项目使用 Tailwind CSS v4（`@tailwindcss/vite` 插件），无独立 tailwind.config 文件。所有自定义色值使用内联 style 而非 Tailwind 任意值类名 `bg-[#xxx]`（在 Tailwind v4 中任意值仍可用，但 PRD 精确色值用 style 更可靠且不依赖 purge 行为）。通用的 Tailwind 工具类（flex、padding、gap 等布局类）可正常使用。

### 架构约束清单（必须遵守）

1. **组件风格：** Vue 3 SFC + `<script setup lang="ts">` + Tailwind CSS 布局类 + 内联 style 精确色值
2. **状态管理：** Pinia composition API 风格，所有用户/VIP 状态从 `authStore` 读取
3. **组件组织：** 通用组件放 `shared/components/`，业务组件放 `features/{domain}/`
4. **composable 组织：** 通用 composable 放 `shared/composables/`
5. **TypeScript 严格模式：** 禁止 `any`
6. **测试共置：** 测试文件与源文件同目录
7. **路径别名：** 使用 `@/` 引用 `src/renderer/src/`
8. **Electron 架构：** 主进程代码在 `src/main/`，渲染进程代码在 `src/renderer/src/`
9. **全局组件注册：** ConfirmDialog 需在 App.vue 中添加（与 AppToast 并列）

### 反模式（禁止）

- ❌ 重新创建 AppToast / CdkInput / VipBanner / VipStatusBadge（已有，直接复用）
- ❌ 在按钮组件中硬编码特定业务逻辑（BaseButton 应纯展示 + slot）
- ❌ 在 LobbyPage 中实现 JoinRoomCard / CreateRoomCard 的完整交互（本 Story 只放占位卡片，功能实现留给 Story 3.3/3.4）
- ❌ 使用 `window.alert` 或 `window.confirm` 替代 ConfirmDialog（Electron 环境阻塞渲染进程）
- ❌ 在 Electron 主进程中同步写入窗口位置（必须防抖 + 异步）
- ❌ 在渲染进程中直接使用 `fs` 模块（需通过 IPC 或 Electron preload 暴露的 API）
- ❌ 使用 `localStorage` 存储窗口位置（Electron 应使用 electron-store 或主进程文件系统）
- ❌ 为"创建房间"占位卡片添加 v-if="authStore.isVip" 之外的复杂逻辑（留给 Story 3.3）
- ❌ 并发调用 `useConfirmDialog().confirm()` 时覆盖 `resolvePromise`（前一个 Promise 将永久悬挂、内存泄漏）——必须在 `isOpen` 为 true 时立即 `return Promise.resolve(false)`
- ❌ `import debounce from 'lodash/debounce'` 或引入任何 lodash 子包（项目未安装 lodash，构建阶段直接报错）——用原生 `setTimeout` + `clearTimeout`
- ❌ 使用 `frame: false` 后遗漏 `-webkit-app-region` CSS（窗口无法拖拽移动，用户必须 Alt+F4 关闭）——必须添加 `.drag-region` + 交互元素 `no-drag` 排除规则

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **3.3（创建房间）** | 替换右侧"创建房间"占位卡片为 CreateRoomCard.vue |
| **3.4（加入房间）** | 替换右侧"加入房间"占位卡片为 JoinRoomCard.vue |
| **3.5（网络状态）** | 在大厅顶部或底部添加 StatusBar.vue |
| **3.6（踢人管理）** | 使用 ConfirmDialog 做踢人二次确认 |

### References

- [Source: epics.md#Story 3.2 — 大厅布局与通用 UI 组件]
- [Source: 3-1-websocket-connection-and-authentication.md — useWebSocket composable]
- [Source: 2-7-cdk-activation-ui-and-vip-status-display-client.md — CdkInput/VipBanner/VipStatusBadge 已有组件]

---

### SM 审查补丁（已合入）

> 以下补丁由 SM 审查后注入，修复 Dev Agent 高概率犯下的并发缺陷、依赖错误和平台适配遗漏。

**补丁 1 — ConfirmDialog 并发调用 Promise 悬挂**

| 项 | 内容 |
|---|------|
| 风险等级 | 🔴 高（内存泄漏 + 功能失效） |
| 问题 | `useConfirmDialog().confirm()` 被并发调用时，第二次调用覆盖 `resolvePromise` 变量，导致第一次调用的 Promise 永远不会 resolve，调用方 `await` 永久阻塞，GC 无法回收闭包链 |
| 修复 | 在 `confirm()` 入口检查 `isOpen.value`，若已打开则立即 `return Promise.resolve(false)`；Escape 键监听内聚到 composable 中，弹窗关闭时 `removeEventListener` 清理 |
| 影响范围 | Task 3（3.10, 3.11）、Task 8（8.2）、useConfirmDialog 代码示例 |

**补丁 2 — 禁止引入 lodash**

| 项 | 内容 |
|---|------|
| 风险等级 | 🟡 中（构建失败） |
| 问题 | 项目未安装 lodash。LLM 高概率在窗口尺寸防抖中 `import debounce from 'lodash/debounce'`，导致 `Cannot find module 'lodash'` 构建报错 |
| 修复 | Task 7.4 明确标注"**禁止引入 lodash**"；代码示例使用原生 `setTimeout` + `clearTimeout`；反模式列表追加 lodash 禁令 |
| 影响范围 | Task 7（7.4）、Electron 窗口代码示例、反模式列表 |

**补丁 3 — Electron 无边框窗口拖拽区域**

| 项 | 内容 |
|---|------|
| 风险等级 | 🟡 中（UX 灾难） |
| 问题 | 使用 `frame: false` 或 `titleBarStyle: 'hidden'` 后，若不添加 `-webkit-app-region: drag` CSS，窗口完全无法拖拽移动，用户只能 Alt+F4 关闭 |
| 修复 | 新增 Task 9（拖拽区域 CSS）；Dev Notes 增加完整 CSS 代码示例；交互元素（button/input/a/select/textarea）必须设 `-webkit-app-region: no-drag` 防止 click 事件被吞噬 |
| 影响范围 | Task 9、global.css、App.vue、反模式列表 |

## Dev Agent Record

### Agent Model Used

{{agent_model_name_version}}

### Debug Log References

### Completion Notes List

### File List
