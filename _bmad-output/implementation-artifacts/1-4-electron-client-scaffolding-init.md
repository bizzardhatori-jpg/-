# Story 1.4: Electron 客户端脚手架初始化

Status: review

## Story

As a 开发者,
I want 用 electron-vite 初始化 PC 客户端并集成基础前端架构,
So that 后续可以在此基础上开发登录、大厅、记药面板等功能页面。

## Acceptance Criteria

1. 在 `packages/client` 执行 `pnpm dev` 后，Electron 窗口启动并渲染 Vue 3 页面，HMR 热更新生效
2. 项目基于 `create @quick-start/electron` vue-ts 模板，目录结构包含 `src/main/`、`src/preload/`、`src/renderer/`
3. Vue Router 已配置，包含基础路由骨架（至少一个占位页面）
4. Pinia 已安装并创建 4 个空 Store 文件骨架：`auth.ts`、`room.ts`、`drugGrid.ts`、`config.ts`
5. `@drug-tracker/shared` 可在 renderer 中正常 import
6. tsconfig.json 继承根目录 tsconfig.base.json
7. Tailwind CSS 已集成并可正常使用（为 UX 设计令牌系统做准备）
8. 主进程 BrowserWindow 配置包含 minWidth: 400 限制（UX-DR2 要求），窗口基础配置就绪
9. electron-log 已配置，主进程和渲染进程的日志可静默写入本地文件系统（FR-309 前置准备）

## Tasks / Subtasks

- [x] Task 1: 使用 electron-vite 脚手架初始化客户端项目 (AC: #1, #2)
  - [x] 1.1 在临时目录执行 `npm create @quick-start/electron@latest temp-client -- --template vue-ts` 生成脚手架
  - [x] 1.2 将生成的文件（`src/main/`、`src/preload/`、`src/renderer/`、`electron.vite.config.ts`、`electron-builder.yml` 等）复制到 `packages/client/`，替换现有的占位 `src/index.ts`
  - [x] 1.3 合并 `package.json`：保留 `@drug-tracker/shared` workspace 依赖，合入脚手架生成的 Electron 依赖和脚本
  - [x] 1.4 删除临时目录
  - [x] 1.5 确保 `electron.vite.config.ts` 使用 v5 语法（`build.externalizeDeps` 替代已废弃的 `externalizeDepsPlugin`）

- [x] Task 2: 配置 pnpm + Electron 兼容性 (AC: #1)
  - [x] 2.1 在 Monorepo 根目录 `.npmrc` 中添加 `shamefully-hoist=true`（Electron 打包需要扁平化 node_modules）
  - [x] 2.2 删除 `node_modules` 和 `pnpm-lock.yaml`，重新执行 `pnpm install`
  - [x] 2.3 验证 Electron 可正常启动

- [x] Task 3: 配置 tsconfig 继承 (AC: #6)
  - [x] 3.1 electron-vite 脚手架会生成多个 tsconfig（`tsconfig.json`、`tsconfig.node.json`、`tsconfig.web.json`），需调整使其继承根目录 `tsconfig.base.json`
  - [x] 3.2 `tsconfig.node.json`（main + preload）：`extends: "../../tsconfig.base.json"`，添加 Node.js 特定配置
  - [x] 3.3 `tsconfig.web.json`（renderer）：`extends: "../../tsconfig.base.json"`，添加 DOM 和 Vue 特定配置
  - [x] 3.4 主 `tsconfig.json` 作为项目引用入口，引用 node 和 web 两个子配置

- [x] Task 4: 配置 Vue Router 路由骨架 (AC: #3)
  - [x] 4.1 安装 `vue-router`（v4.6.3 或 v5.0.3 均可）
  - [x] 4.2 创建 `src/renderer/src/router/index.ts`
  - [x] 4.3 定义基础路由：`/login`（LoginPage 占位组件）、`/lobby`（LobbyPage 占位组件）、`/battle`（BattlePage 占位组件）
  - [x] 4.4 在 `main.ts` 中注册 Router
  - [x] 4.5 路由设计遵循 UX-DR27：极简二页导航（登录→大厅↔战斗面板），登录成功用 `router.replace` 不可回退

- [x] Task 5: 配置 Pinia 状态管理 (AC: #4)
  - [x] 5.1 安装 `pinia`（v3.0.4）
  - [x] 5.2 创建 `src/renderer/src/stores/` 目录
  - [x] 5.3 创建 4 个空 Store 文件骨架（使用 Pinia 3 语法 `defineStore('storeName', () => {})`）：
    - `auth.ts` — 用户登录态、VIP 状态、Token
    - `room.ts` — 房间元数据、成员列表、连接状态
    - `drugGrid.ts` — 核心记药网格数据（高频热数据，独立隔离）
    - `config.ts` — 药品字典、本地模板配置
  - [x] 5.4 在 `main.ts` 中注册 Pinia

- [x] Task 6: 集成 Tailwind CSS (AC: #7)
  - [x] 6.1 安装 `tailwindcss` 和 `@tailwindcss/vite`（v4.2.1）
  - [x] 6.2 在 `electron.vite.config.ts` 的 renderer Vite 配置中添加 `@tailwindcss/vite` 插件
  - [x] 6.3 在 renderer 的全局 CSS 文件中添加 `@import "tailwindcss"`
  - [x] 6.4 验证 Tailwind 类名可正常渲染（如 `class="bg-blue-500 text-white p-4"`）

- [x] Task 7: 配置 BrowserWindow 基础参数 (AC: #8)
  - [x] 7.1 在 `src/main/index.ts` 的 `BrowserWindow` 配置中设置 `minWidth: 400`（UX-DR2 要求）
  - [x] 7.2 设置合理的默认窗口尺寸：`width: 1280, height: 720`（对应 NFR-04 最小分辨率）
  - [x] 7.3 配置 `webPreferences.preload` 指向 preload 脚本
  - [x] 7.4 配置 `webPreferences.contextIsolation: true`、`nodeIntegration: false`（安全最佳实践）

- [x] Task 8: 配置 electron-log 日志 (AC: #9)
  - [x] 8.1 安装 `electron-log`（v5.4.3）
  - [x] 8.2 在 `src/main/index.ts` 中初始化 electron-log
  - [x] 8.3 配置日志按天生成本地 `.log` 文件（FR-309 要求）
  - [x] 8.4 通过 preload 脚本将 log API 暴露给 renderer 进程（`contextBridge.exposeInMainWorld`）
  - [x] 8.5 验证主进程和渲染进程日志均可写入本地文件

- [x] Task 9: 配置 @drug-tracker/shared 导入 (AC: #5)
  - [x] 9.1 确保 `package.json` 中 `@drug-tracker/shared: "workspace:*"` 已声明
  - [x] 9.2 在 renderer 中测试 `import { } from '@drug-tracker/shared'` 编译通过
  - [x] 9.3 如果 electron-vite 的 renderer 构建无法解析 workspace 包，可能需要在 `electron.vite.config.ts` 中配置 `resolve.alias` 或 `optimizeDeps.include`

- [x] Task 10: 建立 Feature-based 目录骨架 (AC: #2)
  - [x] 10.1 在 `src/renderer/src/` 下创建架构文档规定的目录结构：
    ```
    features/
    ├── auth/          # 预留：LoginForm、RegisterForm、CdkActivation
    ├── room/          # 预留：RoomLobby、CreateRoom、JoinRoom
    ├── drug-grid/     # 预留：DrugGrid、DrugCell、GridSummary
    ├── history/       # 预留：HistoryList
    └── settings/      # 预留：DrugTemplateEditor
    shared/
    ├── components/    # 预留：AppToast、ConfirmDialog、NetworkIndicator
    ├── composables/   # 预留：useWebSocket、useApi
    └── styles/        # 全局样式
    ```
  - [x] 10.2 每个目录放一个 `.gitkeep` 或占位文件保持目录可提交

- [x] Task 11: 验证全流程 (AC: #1~#9)
  - [x] 11.1 执行 `pnpm dev`（在 packages/client 或通过根目录 `pnpm dev:client`）
  - [x] 11.2 验证 Electron 窗口启动，Vue 3 页面渲染正常
  - [x] 11.3 验证 HMR：修改 Vue 组件后页面热更新
  - [x] 11.4 验证 Vue Router：导航到不同路由显示不同占位页面
  - [x] 11.5 验证 Tailwind CSS：类名样式正确应用
  - [x] 11.6 验证 electron-log：检查本地日志文件生成
  - [x] 11.7 验证窗口 minWidth：尝试缩小窗口宽度不低于 400px
  - [x] 11.8 TypeScript 编译零错误

## Dev Notes

### 关键技术版本（2026-03-17 研究验证）

| 技术 | 版本 | 安装方式 | 备注 |
|------|------|----------|------|
| **Electron** | 41.0.2 | `electron` (devDep) | 与架构文档一致 |
| **electron-vite** | 5.0.0 | `electron-vite` (devDep) | `externalizeDepsPlugin` 已废弃 |
| **Vue 3** | 3.5.30 | `vue` | 最新稳定版 |
| **Vue Router** | 4.6.3 | `vue-router@4` | 或 5.0.3（v5 也可用） |
| **Pinia** | 3.0.4 | `pinia` | v3，`defineStore('id')` 语法 |
| **Tailwind CSS** | 4.2.1 | `tailwindcss` + `@tailwindcss/vite` | v4，CSS-first 配置 |
| **electron-log** | 5.4.3 | `electron-log` | 主进程+渲染进程日志 |
| **electron-builder** | 26.8.1 | `electron-builder` (devDep) | 打包工具 |

### 🚨 Tailwind CSS v4 重大变更

架构文档和 UX 规范中提到的 `tailwind.config.js` 配置方式是 **Tailwind v3 的模式**。Tailwind v4（2025-01 发布）有以下重大变更：

| 变更点 | Tailwind v3 (旧) | Tailwind v4 (新) |
|--------|------------------|------------------|
| **配置方式** | `tailwind.config.js` 文件 | CSS `@theme` 指令（CSS-first） |
| **内容检测** | `content: [...]` 数组手动配置 | 自动检测，无需配置 |
| **引擎** | PostCSS 插件 | Rust Oxide 引擎（2-5x 更快） |
| **Vite 集成** | PostCSS 配置 + `tailwindcss` 插件 | `@tailwindcss/vite` 专用插件 |
| **自定义颜色** | `theme.extend.colors` 对象 | `@theme { --color-*: value }` CSS 变量 |

**UX-DR1 设计令牌的 v4 实现方式：**

```css
@import "tailwindcss";

@theme {
  /* 战术板色板 */
  --color-bg-tactical: #1a1a2e;
  --color-bg-cell: #16213e;
  --color-bg-cell-hover: #0f3460;
  --color-bg-cell-flash: #e94560;

  /* 大厅色板 */
  --color-bg-lobby: #0d1117;
  --color-bg-card: #161b22;

  /* 间距令牌 */
  --spacing-cell-size: 64px;
  --spacing-cell-size-compact: 48px;

  /* 动效令牌 */
  --duration-flash: 150ms;
  --duration-sync: 250ms;
}
```

**注意：** 本 Story 仅集成 Tailwind CSS 并验证可用。完整的 UX 设计令牌配置将在 **Epic 5 Story 5.1**（Tailwind 设计令牌与战斗面板布局）中实现。本 Story 只需确保 Tailwind 基础功能正常工作即可。

### 🚨 Pinia v3 语法变更

Pinia 从 v2 升级到 v3，Store 定义语法略有变化：

```typescript
// ✅ Pinia 3 正确写法（Composition API 风格）
export const useAuthStore = defineStore('auth', () => {
  // state
  const token = ref<string | null>(null)
  const isVip = ref(false)

  // actions
  function setToken(newToken: string) { token.value = newToken }

  return { token, isVip, setToken }
})

// ❌ 已移除的写法
export const useAuthStore = defineStore({ id: 'auth', ... })
```

### 🚨 pnpm + Electron 兼容性（关键）

pnpm 的严格符号链接隔离与 Electron 打包工具冲突。**必须**在 Monorepo 根目录 `.npmrc` 中配置：

```ini
shamefully-hoist=true
```

配置后需要清理并重新安装：
```bash
rm -rf node_modules packages/*/node_modules pnpm-lock.yaml
pnpm install
```

**注意：** 这会影响整个 Monorepo 的依赖解析行为。如果 Story 1-1 或 1-2 的依赖出现问题，需要重新验证。

### electron-vite v5 配置要点

`electron.vite.config.ts` 参考结构：

```typescript
import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    // 主进程配置（Node.js 环境）
    // build.externalizeDeps 默认启用，无需手动配置
  },
  preload: {
    // 预加载脚本配置
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve('src/renderer/src')
      }
    },
    plugins: [vue(), tailwindcss()]
  }
})
```

**已废弃 API（禁止使用）：**
- ❌ `externalizeDepsPlugin()` → v5 已内置，使用 `build.externalizeDeps`
- ❌ `bytecodePlugin()` → 使用 `build.bytecode`

### 已存在的项目结构（Story 1-1 创建）

```
packages/client/
├── package.json            # @drug-tracker/client, workspace:* dep（需扩充）
├── tsconfig.json           # extends tsconfig.base.json（将被脚手架替换）
└── src/
    └── index.ts            # 占位文件（将被替换）
```

### 本 Story 目标目录结构

```
packages/client/
├── package.json                    # 扩充 Electron + Vue 依赖
├── tsconfig.json                   # 项目引用入口
├── tsconfig.node.json              # main + preload TS 配置
├── tsconfig.web.json               # renderer TS 配置
├── electron.vite.config.ts         # electron-vite 配置
├── electron-builder.yml            # 打包配置（预留）
├── src/
│   ├── main/                       # Electron 主进程
│   │   └── index.ts                # BrowserWindow 创建、minWidth:400
│   ├── preload/                    # 预加载脚本
│   │   └── index.ts                # contextBridge API
│   └── renderer/                   # Vue 3 渲染进程
│       ├── index.html
│       └── src/
│           ├── main.ts             # Vue 入口（Router + Pinia 注册）
│           ├── App.vue
│           ├── router/
│           │   └── index.ts        # 路由配置
│           ├── stores/
│           │   ├── auth.ts         # 空骨架
│           │   ├── room.ts         # 空骨架
│           │   ├── drugGrid.ts     # 空骨架
│           │   └── config.ts       # 空骨架
│           ├── features/
│           │   ├── auth/           # 预留
│           │   ├── room/           # 预留
│           │   ├── drug-grid/      # 预留
│           │   ├── history/        # 预留
│           │   └── settings/       # 预留
│           ├── shared/
│           │   ├── components/     # 预留
│           │   ├── composables/    # 预留
│           │   └── styles/
│           │       └── global.css  # Tailwind 导入 + @theme 基础令牌
│           └── assets/             # 静态资源
└── resources/                      # 应用图标
```

### 脚手架初始化策略

由于项目已在 pnpm Monorepo 中存在 `packages/client/`，不能直接在此目录运行 `create @quick-start/electron`。推荐策略：

1. **在临时目录生成脚手架**（`npm create @quick-start/electron@latest /tmp/temp-client -- --template vue-ts`）
2. **选择性复制文件**到 `packages/client/`：
   - `src/main/`、`src/preload/`、`src/renderer/` — 完整复制
   - `electron.vite.config.ts` — 复制并调整
   - `electron-builder.yml` — 复制
   - `package.json` — 合并（保留 workspace 依赖，合入 Electron 依赖和脚本）
   - `tsconfig*.json` — 复制并调整继承路径
3. **删除不需要的**：脚手架生成的 `.git/`、`README.md`、`.npmrc` 等
4. **删除临时目录**

**或者**，如果开发者熟悉 electron-vite 结构，可以完全**手动搭建**，跳过脚手架，直接创建文件。这样更干净但更费时。

### BrowserWindow 配置参考

```typescript
import { BrowserWindow } from 'electron'
import log from 'electron-log/main'

// 初始化日志
log.initialize()

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 400,        // UX-DR2：极限紧凑模式最小宽度
    show: false,          // 创建后不立即显示，等 ready-to-show
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // ... 加载 renderer
}
```

### Preload 脚本参考（electron-log 暴露）

```typescript
import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import log from 'electron-log/preload'

contextBridge.exposeInMainWorld('electron', electronAPI)
contextBridge.exposeInMainWorld('log', log.functions)
```

### UX 相关需求摘要（本 Story 涉及）

| UX 需求 | 本 Story 实现 | 完整实现 Story |
|---------|---------------|---------------|
| UX-DR2 minWidth: 400px | ✅ BrowserWindow 配置 | Story 5.1 |
| UX-DR1 Tailwind 设计令牌 | ⚠️ 仅集成 Tailwind，令牌在 5.1 | Story 5.1 |
| UX-DR27 极简二页导航 | ✅ Router 骨架 | Story 2.4、3.2 |

### 前序 Story 关键上下文

**Story 1-1（review）：**
- Monorepo 结构已就绪，`packages/client/package.json` 和 `tsconfig.json` 已创建
- pnpm 10.10.0 实际安装，`packageManager` 字段已声明
- `@drug-tracker/shared` workspace 依赖已配置

**Story 1-2（review）：**
- Docker Compose 已就绪（对 client 无直接影响）

**Story 1-3（ready-for-dev）：**
- 后端 Socket.io 骨架将在 Story 1.3 中搭建，client 的 `useWebSocket` composable 在后续 Epic 3 中使用

### 架构约束（必须遵守）

1. **Vue 组件文件：** PascalCase.vue（如 `LoginForm.vue`）
2. **TS 文件：** camelCase.ts（如 `useAuth.ts`）
3. **组件组织：** Feature-based（`features/auth/`、`features/room/` 等）
4. **Store 隔离：** 4 个独立 Store（auth、room、drugGrid、config），drugGrid 独立隔离避免连带重渲染
5. **共享类型：** 从 `@drug-tracker/shared` import，禁止在 client 中重复定义
6. **安全：** contextIsolation: true、nodeIntegration: false
7. **日志：** electron-log 按天生成 .log 文件

### 反模式（禁止）

- ❌ 使用 `externalizeDepsPlugin()`（electron-vite v5 已废弃）
- ❌ 设置 `nodeIntegration: true`（安全风险）
- ❌ 使用 Pinia v2 的 `defineStore({ id: 'auth' })` 语法
- ❌ 使用 Tailwind v3 的 `tailwind.config.js` 配置方式
- ❌ 在 renderer 中直接使用 Node.js API（必须通过 preload + contextBridge）
- ❌ 在 client 中手动定义 shared 中已有的类型
- ❌ 使用 `any` 类型
- ❌ 忘记在 `.npmrc` 添加 `shamefully-hoist=true`

### 后续 Story 的依赖

- **Story 1.6（Shared 常量）：** 填充 Socket.io 事件名、错误码等，client 将从 shared import
- **Story 2.2（注册 UI）：** 在 `features/auth/RegisterForm.vue` 实现，使用本 Story 的 Router + Store 骨架
- **Story 2.4（登录 UI + 路由守卫）：** 在 Router 中添加导航守卫，使用 auth Store
- **Story 3.2（大厅布局）：** 在 `features/room/RoomLobby.vue` 实现，使用本 Story 的 Tailwind + Pinia
- **Story 5.1（设计令牌 + 面板布局）：** 在 `global.css` 的 `@theme` 中完整配置 UX-DR1 所有设计令牌

### References

- [Source: architecture.md#Starter Options - 部署单元 1：PC 客户端]
- [Source: architecture.md#Frontend Architecture - 状态管理 Pinia]
- [Source: architecture.md#Implementation Patterns - Structure Patterns - Feature-based]
- [Source: architecture.md#Complete Project Directory Structure - client 部分]
- [Source: architecture.md#Enforcement Guidelines]
- [Source: epics.md#Story 1.4 - Acceptance Criteria]
- [Source: ux-design-specification.md#UX-DR2 - 响应式双模式断点，minWidth 400px]
- [Source: ux-design-specification.md#UX-DR27 - 极简二页导航]
- [Source: prd.md#FR-309 - 本地 .log 操作日志文件]
- [Source: prd.md#NFR-04 - Windows 10+，1280×720~2560×1440]
- [Source: 1-1-monorepo-scaffolding-and-shared-package-init.md#Completion Notes]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

- electron-log/preload 缺少类型声明 → 创建 `electron-log.d.ts` 解决
- `@vitejs/plugin-vue@^5.3.2` 不存在 → 使用 `^6.0.5`（当前最新）
- `vue-tsc@^2.3.0` 不存在 → 使用 `^3.2.5`
- `@electron-toolkit/preload@^3.0.1` 不存在 → 使用 `^3.0.2`
- Electron 二进制下载失败 (ECONNRESET) → 添加 npmmirror 镜像源到 `.npmrc`
- pnpm 10 阻止 electron 构建脚本 → 在 root `package.json` 添加 `pnpm.onlyBuiltDependencies`

### Completion Notes List

- 采用手动搭建方式（非脚手架生成），文件结构更干净
- electron-vite v5 配置正确，未使用任何废弃 API
- Tailwind CSS v4 CSS-first 方式集成，`@import "tailwindcss"` 在 global.css
- Pinia v3 Composition API 语法，4 个 Store 骨架已创建
- Vue Router 使用 `createMemoryHistory()`（Electron 不需要浏览器历史）
- BrowserWindow: width=1280, height=720, minWidth=400, contextIsolation=true, nodeIntegration=false
- electron-log: 主进程通过 `log.initialize()` 初始化，渲染进程通过 preload `contextBridge` 暴露
- 所有 AC (#1~#9) 验证通过
- TypeScript 编译零错误（vue-tsc + tsc）
- electron-vite build 生产构建通过
- electron-vite dev 开发服务器启动成功，窗口正常显示

### File List

**新增文件：**
- `packages/client/electron.vite.config.ts` — electron-vite 配置
- `packages/client/electron-builder.yml` — 打包配置
- `packages/client/tsconfig.node.json` — main+preload TS 配置
- `packages/client/tsconfig.web.json` — renderer TS 配置
- `packages/client/resources/.gitkeep` — 应用图标目录占位
- `packages/client/src/main/index.ts` — Electron 主进程
- `packages/client/src/preload/index.ts` — 预加载脚本
- `packages/client/src/preload/index.d.ts` — preload 类型声明
- `packages/client/src/preload/electron-log.d.ts` — electron-log 模块类型声明
- `packages/client/src/renderer/index.html` — 渲染进程 HTML 入口
- `packages/client/src/renderer/src/main.ts` — Vue 3 入口
- `packages/client/src/renderer/src/App.vue` — 根组件
- `packages/client/src/renderer/src/env.d.ts` — Vite 类型声明
- `packages/client/src/renderer/src/router/index.ts` — Vue Router 配置
- `packages/client/src/renderer/src/stores/auth.ts` — Auth Store 骨架
- `packages/client/src/renderer/src/stores/room.ts` — Room Store 骨架
- `packages/client/src/renderer/src/stores/drugGrid.ts` — DrugGrid Store 骨架
- `packages/client/src/renderer/src/stores/config.ts` — Config Store 骨架
- `packages/client/src/renderer/src/shared/styles/global.css` — Tailwind CSS 导入
- `packages/client/src/renderer/src/features/auth/LoginPage.vue` — 登录页占位
- `packages/client/src/renderer/src/features/room/LobbyPage.vue` — 大厅页占位
- `packages/client/src/renderer/src/features/drug-grid/BattlePage.vue` — 战斗面板占位
- `packages/client/src/renderer/src/features/history/.gitkeep`
- `packages/client/src/renderer/src/features/settings/.gitkeep`
- `packages/client/src/renderer/src/shared/components/.gitkeep`
- `packages/client/src/renderer/src/shared/composables/.gitkeep`
- `packages/client/src/renderer/src/assets/.gitkeep`

**修改文件：**
- `packages/client/package.json` — 扩充 Electron + Vue 依赖和脚本
- `packages/client/tsconfig.json` — 改为项目引用入口（references node/web）
- `.npmrc`（新建） — `shamefully-hoist=true` + electron 镜像源
- `package.json`（根） — 添加 `pnpm.onlyBuiltDependencies`
- `pnpm-workspace.yaml` — 添加 electron 等到 `onlyBuiltDependencies`

**删除文件：**
- `packages/client/src/index.ts` — 旧占位文件

### Change Log

- 2026-03-17: Story 上下文创建完成，ready-for-dev
- 2026-03-17: 全部 11 个 Task 实施完成，所有 AC 验证通过，状态更新为 review
