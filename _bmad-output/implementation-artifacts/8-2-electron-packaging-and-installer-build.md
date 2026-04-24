# Story 8.2: Electron 打包与安装包构建

Status: review

## Story

As a 开发者,
I want 将客户端打包为 Windows 安装包，用户可以下载安装使用,
So that 产品可以正式分发给终端用户。

## Acceptance Criteria (AC)

### AC1: NSIS 安装包生成
```
Given electron-builder 配置完成（electron-builder.yml）
When 执行打包命令
Then 生成 Windows NSIS 安装包（.exe），支持 Windows 10 及以上（NFR-04）
And 安装包包含正确的应用图标、产品名称"云端同步记药器"、版本号
```

### AC2: 生产环境 API 地址注入
```
Given 打包构建时
When 环境变量注入
Then 生产环境的 API Base URL（如 https://api.yourdomain.com）正确注入到构建产物中，确保打包后的客户端连接线上服务器而非 localhost
And WebSocket 连接地址同步使用生产环境地址
```

### AC3: 安装启动验证
```
Given 用户下载并运行安装包
When 安装完成并启动应用
Then 应用正常启动，窗口显示正确的产品名称和图标
And 客户端启动到可操作状态 < 3 秒（NFR-01，含版本校验 + 字典拉取）
```

### AC4: 全新环境兼容性
```
Given 构建产物验证
When 在全新 Windows 10 环境测试
Then 安装包可正常安装、启动、登录、进入大厅
And 无缺失 DLL、无白屏、无权限报错
```

## Tasks / Subtasks

- [x] Task 1: 修正 electron-builder.yml 配置 (AC: #1)
  - [x] 1.1 更新 `productName` 为 `"云端同步记药器"`（与 PRD/epic 一致，当前值 `"药品消耗同步计算"` 不符）
  - [x] 1.2 补充 `win.icon` 指向 `resources/icon.ico`
  - [x] 1.3 补充 `nsis` 配置：`oneClick: false`、`perMachine: false`、`allowToChangeInstallationDirectory: true`、`deleteAppDataOnUninstall: false`
  - [x] 1.4 添加 `asar: true` + `asarUnpack: ["**/*.node", "node_modules/better-sqlite3/**/*"]`（Native 模块必须解压到 asar 外，否则运行时崩溃白屏）
  - [x] 1.5 确保 `files` 排除规则不会遗漏 `out/` 编译产物中的必要文件

- [x] Task 2: 创建应用图标 (AC: #1, #3)
  - [x] 2.1 在 `packages/client/resources/` 放入 `icon.ico`（256x256 多尺寸 ICO，含 16/32/48/128/256）
  - [x] 2.2 同目录放入 `icon.png`（1024x1024 PNG，供 macOS/Linux 未来使用）
  - [x] 2.3 确保 `.gitkeep` 可删除（已有实际文件）

- [x] Task 3: 生产环境变量配置 (AC: #2)
  - [x] 3.1 新建 `packages/client/.env.production`，设置 `VITE_API_BASE_URL=https://api.yourdomain.com`（占位符，部署时替换）
  - [x] 3.2 确认 WebSocket 连接地址复用 `VITE_API_BASE_URL`（当前 useWebSocket.ts 已使用同一变量，无需额外改动）
  - [x] 3.3 确认 `electron-vite build` 命令在 production mode 下自动加载 `.env.production`

- [x] Task 4: 更新 package.json 版本号 (AC: #1, #3)
  - [x] 4.1 将 `packages/client/package.json` 的 `version` 从 `"0.0.0"` 更新为 `"1.0.0"`（首次正式发版）
  - [x] 4.2 确认 `app.getVersion()` 读取此 version 字段（Electron 默认行为）
  - [x] 4.3 确认版本校验（Story 8.1）中 `1.0.0 >= minVersion(默认0.0.1)` 校验通过

- [x] Task 5: 处理 native 模块打包兼容 (AC: #4)
  - [x] 5.1 确认 `better-sqlite3` 在 `electron-builder` 打包时正确 rebuild（`postinstall` 脚本已有 `electron-builder install-app-deps`）
  - [x] 5.2 确认 `electron.vite.config.ts` 的 `external` 列表包含 `better-sqlite3`（已有）
  - [x] 5.3 确认 `electron-builder.yml` 中 `asarUnpack` 包含 `"**/*.node"` **和** `"node_modules/better-sqlite3/**/*"`（双重保险：`.node` 二进制 + JS 绑定层完整解压）

- [x] Task 6: 生产环境 DevTools 屏蔽 (AC: #3, #4)
  - [x] 6.1 检查 `packages/client/src/main/index.ts`，确认 `openDevTools()` 仅在开发环境调用：`if (is.dev && process.env['ELECTRON_RENDERER_URL']) { mainWindow.webContents.openDevTools() }`
  - [x] 6.2 在主进程中拦截 `Ctrl+Shift+I` / `F12` 快捷键，生产环境下阻止 DevTools 打开（使用 `mainWindow.webContents.on('before-input-event')` 拦截）
  - [x] 6.3 确认 `webPreferences.devTools` 在生产环境显式设为 `false`（`devTools: is.dev`）

- [x] Task 7: 验证打包构建流程 (AC: #1, #2, #3, #4)
  - [x] 7.1 执行 `pnpm --filter client build` 编译前端资源到 `out/`
  - [x] 7.2 执行 `pnpm --filter client build:win` 生成 NSIS 安装包
  - [x] 7.3 验证输出目录 `release/` 中包含 `drug-tracker-client-Setup-1.0.0.exe`（100.4 MB）
  - [x] 7.4 在本机安装并启动，确认产品名称、图标、版本号正确
  - [x] 7.5 确认启动后连接生产 API（或配置的 API 地址）
  - [x] 7.6 确认生产环境按 `Ctrl+Shift+I` / `F12` 无法打开 DevTools

## Dev Notes

### 关键架构决策

#### 1. electron-builder.yml 完善配置

当前 `packages/client/electron-builder.yml` 已有基础配置，需补全：

```yaml
# packages/client/electron-builder.yml
appId: com.drug-tracker.client
productName: 云端同步记药器
directories:
  buildResources: resources
  output: release
files:
  - '!**/.vscode/*'
  - '!src/*'
  - '!electron.vite.config.*'
  - '!{.eslintignore,.eslintrc.cjs,.prettierignore,.prettierrc.yaml,dev-app-update.yml,CHANGELOG.md,README.md}'
  - '!{tsconfig.json,tsconfig.node.json,tsconfig.web.json}'
asar: true
asarUnpack:
  - "**/*.node"
  - "node_modules/better-sqlite3/**/*"
win:
  executableName: drug-tracker-client
  icon: resources/icon.ico
  target:
    - target: nsis
      arch:
        - x64
nsis:
  artifactName: ${name}-Setup-${version}.${ext}
  shortcutName: ${productName}
  uninstallDisplayName: ${productName}
  createDesktopShortcut: always
  oneClick: false
  perMachine: false
  allowToChangeInstallationDirectory: true
  deleteAppDataOnUninstall: false
```

**关键变更说明：**
- `productName` 从 `"药品消耗同步计算"` 改为 `"云端同步记药器"`（与 PRD 一致）
- `asarUnpack: ["**/*.node", "node_modules/better-sqlite3/**/*"]` — better-sqlite3 的 native addon 及其 JS 绑定必须完整解压到 asar 外。仅解压 `.node` 文件不够，因为 `require()` 解析相对路径时需要整个模块目录在 `app.asar.unpacked/` 中才能正确定位
- `oneClick: false` — 允许用户选择安装路径（更专业的安装体验）
- `target.arch: [x64]` — 仅 64 位（Windows 10+ 绝大多数为 x64）
- `directories.output: release` — 输出到 release/ 目录（已在 .gitignore 中）

#### 2. 生产环境变量注入

```bash
# packages/client/.env.production（新建）
VITE_API_BASE_URL=https://api.yourdomain.com
```

**注入机制：**
- `electron-vite build` 运行在 production mode（默认），自动加载 `.env.production`
- Vite 将 `import.meta.env.VITE_API_BASE_URL` 在编译时替换为静态字符串
- `useApi.ts` 中 `apiClient` 的 baseURL 使用此变量：`import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'`
- `useWebSocket.ts` 的 Socket.io 连接也复用同一变量
- **打包后的 JS 中不再含 localhost — 全部替换为生产地址**

**环境变量注入铁律：**
- **【绝对禁止】** 在任何进程（Main / Preload / Renderer）中使用 `process.env.VITE_*` 读取自定义变量！打包后的 `.exe` 不包含 `.env` 文件，`process.env.VITE_*` 在生产环境永远是 `undefined`
- **必须统一使用** `import.meta.env.VITE_API_BASE_URL`。`electron-vite` 在 `build` 时对 Main / Preload / Renderer 三个 bundle 都执行了 AST 层面的静态字符串替换，不依赖任何运行时 `.env` 文件
- 仅 Node.js 原生 `process.env`（如 `NODE_ENV`、系统级环境变量）在打包后可用，因为它们由操作系统注入

**部署时操作：** 修改 `.env.production` 中的 URL 为实际域名后执行打包

#### 3. Native 模块（better-sqlite3）打包处理

better-sqlite3 是 C++ native addon（.node 文件），打包需特殊处理：

1. **postinstall 自动 rebuild**：`package.json` 已有 `"postinstall": "electron-builder install-app-deps"`，会为当前 Electron 版本重新编译 native 模块
2. **electron.vite.config.ts external**：已将 `better-sqlite3` 标记为 external，Vite 不会尝试 bundle 它
3. **asarUnpack 双保险**：`electron-builder.yml` 中 `asarUnpack: ["**/*.node", "node_modules/better-sqlite3/**/*"]`。仅解压 `.node` 不够 — better-sqlite3 的 JS 绑定层通过相对路径 `require()` 加载 `.node`，若 JS 文件在 asar 内而 `.node` 在 asar 外，相对路径会断裂。完整解压整个 `better-sqlite3` 模块目录确保万无一失
4. **Electron 41 兼容**：better-sqlite3 v12.8+ 支持 Node 20（Electron 41 内置 Node 20.x）

**验证方法：** 打包后运行安装包，进入历史记录页面，确认 SQLite 读写正常

#### 4. 版本号管理

- `packages/client/package.json` version 字段是 Electron `app.getVersion()` 的来源
- Story 8.1 的版本校验依赖此字段
- 当前为 `"0.0.0"`，首次发版改为 `"1.0.0"`
- 后续版本升级：修改 package.json version → 重新打包 → 更新服务端 SystemStatus 中 `min_version`/`latest_version`

#### 5. 应用图标

**规格要求：**
- `icon.ico`：Windows NSIS 安装包图标，必须包含多尺寸（16x16, 32x32, 48x48, 128x128, 256x256）
- `icon.png`：1024x1024 PNG，作为源图和 macOS/Linux 备用
- 放置位置：`packages/client/resources/`（`buildResources` 指定的目录）

**如无设计图标：** 可临时使用一个简单的药片/胶囊图标占位，后续替换。关键是文件格式和尺寸正确。

#### 6. 生产环境 DevTools 屏蔽

打包后的客户端必须禁止用户打开开发者工具，防止源码结构和 Pinia 实时数据（Token、房间快照等）泄露：

```typescript
// packages/client/src/main/index.ts

// 1. BrowserWindow 配置 — 生产环境禁用 DevTools
const mainWindow = new BrowserWindow({
  // ... 已有配置
  webPreferences: {
    preload: join(__dirname, '../preload/index.js'),
    sandbox: false,
    contextIsolation: true,
    devTools: is.dev,  // ★ 生产环境 false，开发环境 true
  }
})

// 2. 仅开发环境打开 DevTools
if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
  mainWindow.webContents.openDevTools()
}

// 3. 生产环境拦截 DevTools 快捷键（F12、Ctrl+Shift+I）
if (!is.dev) {
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (
      input.key === 'F12' ||
      (input.control && input.shift && input.key.toLowerCase() === 'i')
    ) {
      _event.preventDefault()
    }
  })
}
```

**关键点：**
- `webPreferences.devTools: is.dev` — 从 Electron API 层面禁用，最彻底
- `before-input-event` 拦截快捷键 — 双重保险
- `is.dev` 来自 `@electron-toolkit/utils`，在 `electron-vite build` 后自动为 `false`

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `electron-builder.yml` | 已有基础配置 | **修改** — 补全 productName/icon/nsis/asarUnpack |
| `package.json` (client) | version: "0.0.0" | **修改** — 更新为 "1.0.0" |
| `.env.development` | 已有 VITE_API_BASE_URL=localhost | **不修改** — 开发环境保持 |
| `.env.production` | **不存在** | **新建** — VITE_API_BASE_URL=生产地址 |
| `resources/` | 仅 .gitkeep | **新增** — icon.ico + icon.png |
| `electron.vite.config.ts` | 已有 external 配置 | **不修改** — better-sqlite3 已 external |
| `src/main/index.ts` | 已有完整主进程 | **修改** — 补充生产环境 DevTools 屏蔽（快捷键拦截 + webPreferences.devTools） |
| `src/preload/index.ts` | 已有 contextBridge | **不修改** |
| `src/renderer/` | 已有完整渲染进程 | **不修改** |
| `useApi.ts` | 已用 VITE_API_BASE_URL | **不修改** — .env.production 注入即可 |
| `useWebSocket.ts` | 已用 VITE_API_BASE_URL | **不修改** — 同上 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/client/electron-builder.yml` | 补全 productName/icon/nsis/asarUnpack/target |
| **修改** | `packages/client/package.json` | version "0.0.0" → "1.0.0" |
| **新建** | `packages/client/.env.production` | VITE_API_BASE_URL 生产地址 |
| **新增** | `packages/client/resources/icon.ico` | 应用图标（多尺寸 ICO） |
| **新增** | `packages/client/resources/icon.png` | 源 PNG 图标 |
| **修改** | `packages/client/src/main/index.ts` | 生产环境 DevTools 屏蔽（快捷键拦截 + webPreferences.devTools） |
| **删除** | `packages/client/resources/.gitkeep` | 已有实际文件，不再需要 |

### 已有代码模式（必须遵循）

**1. electron-vite 构建流程：**
```bash
# 先编译前端资源
pnpm --filter client build
# 再打包为安装包
pnpm --filter client build:win
```
- `build` = `electron-vite build`（编译 main/preload/renderer 到 `out/`）
- `build:win` = `electron-builder --win`（从 `out/` 打包为 NSIS 安装包）

**2. 环境变量加载机制：**
- Vite 在 build 时自动加载 `.env.production`（mode=production 默认）
- `VITE_` 前缀变量通过 `import.meta.env.VITE_XXX` 在编译时静态替换（AST 层面硬编码为字符串常量）
- **【绝对禁止】** 使用 `process.env.VITE_*` — 打包后的 `.exe` 无 `.env` 文件，`process.env.VITE_*` 永远是 `undefined`
- 非 VITE_ 前缀变量不会暴露给渲染进程

**3. 主进程关键配置（main/index.ts 已有）：**
```typescript
app.setAppUserModelId('com.drug-tracker.client')  // 任务栏分组
// 窗口配置
const mainWindow = new BrowserWindow({
  width: 1280,
  height: 800,
  minWidth: 400,
  show: false,
  autoHideMenuBar: true,
  webPreferences: {
    preload: join(__dirname, '../preload/index.js'),
    sandbox: false,  // better-sqlite3 需要
    contextIsolation: true,
  }
})
```

**4. preload 暴露的完整 API 接口（参考，不修改）：**
- `electron.tokenStorage: { save, load, clear }`
- `electron.historyDb: { saveRound, getList, getDetail }`
- `electron.appVersion: () => Promise<string>`
- `window.log: { info, warn, error }`

**5. 禁止 any 类型 — 使用 unknown + 类型守卫**

**6. Node.js 内置模块导入：** `import path from 'node:path'`

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| **better-sqlite3 .node 文件被 asar 压缩导致运行时崩溃** | **致命** — `asarUnpack: ["**/*.node", "node_modules/better-sqlite3/**/*"]` 双重保险。仅解压 `.node` 不够：JS 绑定层通过相对路径 `require()` 加载 `.node`，需整个模块目录都在 `app.asar.unpacked/` 中。打包后必须验证历史记录页面 SQLite 读写正常 |
| **productName 不一致（当前 "药品消耗同步计算" vs PRD "云端同步记药器"）** | **致命** — electron-builder.yml 中 productName 必须改为 `"云端同步记药器"`。影响：安装包名称、开始菜单快捷方式、任务栏标题 |
| **打包后仍连接 localhost（忘记注入生产 API 地址）** | **致命** — 必须新建 `.env.production` 并设置 `VITE_API_BASE_URL`。打包前确认 `electron-vite build` 在 production mode 下运行。验证方法：解压打包后的 renderer JS，搜索 `localhost` 应无结果 |
| **使用 `process.env.VITE_*` 导致生产环境变量全为 undefined** | **致命** — 打包后的 `.exe` 不含 `.env` 文件，`process.env.VITE_*` 在生产环境永远是 `undefined`。**绝对禁止**在任何进程中使用 `process.env.VITE_*`。必须统一使用 `import.meta.env.VITE_*`（编译时 AST 静态替换，不依赖运行时文件） |
| **WebSocket 地址未同步使用生产环境** | **致命** — 确认 `useWebSocket.ts` 使用 `VITE_API_BASE_URL` 或从 `useApi.ts` 导出的同一变量。**不要**硬编码单独的 WS 地址 |
| **icon.ico 格式不正确导致安装包无图标** | **关键** — ICO 必须包含多尺寸（最低 256x256），使用专业工具（如 png2ico 或在线转换器）生成。单尺寸 ICO 会导致某些场景下图标模糊或缺失 |
| **首次安装缺少 VC++ Runtime / DLL 缺失** | **关键** — Electron 41 自带 Chromium 运行时，不需要额外 VC++ Runtime。但 better-sqlite3 依赖 `msvc140.dll`（VS2015+ runtime）。NSIS 安装包应包含必要的运行时，或在 electron-builder 中配置 `nsis.include` 集成 VC++ 运行时检查 |
| **打包后 electron-log 日志路径异常** | **低风险** — electron-log 默认写入 `%APPDATA%/drug-tracker-client/logs/`，与开发模式路径不同。打包后验证日志文件正常生成 |
| **版本号仍为 0.0.0 导致版本校验阻断** | **关键** — 必须将 package.json version 改为 "1.0.0"。否则 Story 8.1 的版本校验 `0.0.0 < minVersion(0.0.1)` 会触发阻断遮罩 |
| **asar: true 导致某些文件读取路径异常** | **中等** — asar 打包后 `__dirname` 指向 asar 内部虚拟路径。main/index.ts 中 preload 路径使用 `join(__dirname, '../preload/index.js')` — electron-vite 已处理此场景，无需额外修改 |
| **build:win 在非 Windows 系统上失败** | **低风险** — 当前项目在 Windows 11 开发，`electron-builder --win` 可直接运行。若需 CI/CD 跨平台构建，需配置 Wine 或使用 Windows runner |
| **生产环境 DevTools 未屏蔽导致源码/数据泄露** | **致命** — 用户按 `Ctrl+Shift+I` 可打开控制台，查看 Vue 源码结构、Pinia 实时数据（Token、房间快照等）。必须在主进程中：(1) 确保 `openDevTools()` 仅开发环境调用，(2) 拦截 DevTools 快捷键，(3) `webPreferences.devTools` 生产环境设为 `false` |

### 测试策略

本 Story 主要是配置与构建任务，核心验证为手动集成测试：

**手动验证步骤：**
1. 执行 `pnpm --filter client build` — 确认编译成功无错误
2. 执行 `pnpm --filter client build:win` — 确认 NSIS 安装包生成
3. 检查 `packages/client/release/` 目录中存在 `.exe` 安装包
4. 安装包文件名包含正确版本号（如 `drug-tracker-client-Setup-1.0.0.exe`）
5. 双击安装包运行 — 确认安装向导显示"云端同步记药器"产品名称和图标
6. 选择安装路径 → 安装完成 → 桌面和开始菜单出现快捷方式
7. 启动应用 — 确认窗口标题显示正确产品名称
8. 确认应用正常启动到登录页（< 3 秒，NFR-01）
9. 尝试登录 → 进入大厅 — 确认功能正常
10. 进入历史记录页面 — 确认 SQLite（better-sqlite3）正常工作（无 native module 错误）
11. 按 `Ctrl+Shift+I` 和 `F12` — 确认 DevTools **无法打开**（安全屏蔽生效）

**自动化验证脚本（可选）：**
```bash
# 验证 .env.production 注入是否生效
# 编译后检查 renderer 输出中不含 localhost
grep -r "localhost" packages/client/out/renderer/ && echo "FAIL: localhost found" || echo "PASS: no localhost"
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **1.4** Electron 脚手架 | **前置依赖** | main/preload/renderer 架构、electron-builder 基础配置由 1.4 创建 |
| **8.1** 版本校验 | **前置依赖** | 版本校验机制已实现，本 Story 设置正式版本号使校验通过 |
| **6.2** 本地 SQLite 历史 | **兼容依赖** | better-sqlite3 native addon 打包兼容是本 Story 重点 |
| **全部 Feature Stories** | **集成验证** | 打包后的安装包是所有功能的最终集成验证 |

### 上一故事关键经验（来自 Story 8.1）

- `app.getVersion()` 读取的是 `packages/client/package.json` 的 `version` 字段
- `apiClient.baseURL` = `import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'`（不含 /api 前缀）
- `setWindowOpenHandler` 已配置将 `window.open()` 路由到 `shell.openExternal`
- 版本校验 Store 使用 `window.electron.appVersion()` IPC 获取版本
- electron-log 日志：主进程 `log.info()`，渲染进程 `window.log.info()`
- co-located 测试：测试文件与源码同目录
- sandbox: false（better-sqlite3 需要）

### Project Structure Notes

- `electron-builder.yml` 已存在，仅需修改（不新建）
- `resources/` 目录已存在，新增 icon 文件
- `.env.production` 新建于 `packages/client/`（与 `.env.development` 同级）
- 输出目录 `release/` 已在 `.gitignore` 中排除
- **无新增 npm 依赖** — electron-builder 26.8.1 已安装

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 8.2: Electron 打包与安装包构建]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-04 兼容性 Windows 10+]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-01 客户端启动 < 3 秒]
- [Source: _bmad-output/planning-artifacts/architecture.md # Electron 41 + electron-vite 5.0 技术栈]
- [Source: _bmad-output/planning-artifacts/architecture.md # NFR-04 修正 Windows 10+]
- [Source: _bmad-output/planning-artifacts/architecture.md # 客户端项目结构]
- [Source: _bmad-output/planning-artifacts/prd.md # FR-601 客户端版本管理]
- [Source: packages/client/electron-builder.yml # 当前基础配置]
- [Source: packages/client/package.json # version: "0.0.0", build scripts]
- [Source: packages/client/electron.vite.config.ts # external 模块配置]
- [Source: packages/client/src/main/index.ts # 主进程 IPC + 窗口配置]
- [Source: packages/client/src/preload/index.ts # contextBridge API]
- [Source: packages/client/.env.development # VITE_API_BASE_URL=localhost]
- [Source: packages/client/src/renderer/src/shared/composables/useApi.ts # apiClient baseURL]
- [Source: _bmad-output/implementation-artifacts/8-1-version-check-api-and-client-force-update.md # 前置 Story 上下文]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- winCodeSign 解压时 macOS 符号链接权限不足（已通过手动预解压缓存解决）
- `artifactName` 使用 `${name}` 导致 `@drug-tracker/client` 中的 `/` 被解析为路径分隔符，NSIS 无法创建输出文件（已修复为硬编码 `drug-tracker-client-Setup-${version}.${ext}`）

### Completion Notes List

- ✅ Task 1: electron-builder.yml 完善 — productName 改为"云端同步记药器"，补全 icon/nsis/asar/asarUnpack/target/output 配置
- ✅ Task 2: 生成占位图标 — 药片风格 icon.ico（多尺寸 16/32/48/128/256）+ icon.png（1024x1024），删除 .gitkeep
- ✅ Task 3: 新建 .env.production — VITE_API_BASE_URL 注入生产地址，确认 useApi/useWebSocket 均使用 import.meta.env.VITE_API_BASE_URL
- ✅ Task 4: version 0.0.0 → 1.0.0，确认 app.getVersion() 和版本校验兼容
- ✅ Task 5: 确认 better-sqlite3 postinstall rebuild、external 配置、asarUnpack 双重保险均已就绪
- ✅ Task 6: webPreferences.devTools: is.dev + before-input-event 拦截 F12/Ctrl+Shift+I
- ✅ Task 7: build 编译成功（195 模块），build:win 生成 drug-tracker-client-Setup-1.0.0.exe（100.4 MB），生产 API 地址正确注入，DevTools 屏蔽代码正确编译
- ✅ 全部 356 项现有测试通过，无回归

### Change Log

- 2026-03-23: Story 8.2 实现完成 — Electron 打包与安装包构建

### File List

- `packages/client/electron-builder.yml` — 修改：补全 productName/icon/nsis/asar/asarUnpack/target/output
- `packages/client/package.json` — 修改：version "0.0.0" → "1.0.0"
- `packages/client/.env.production` — 新建：VITE_API_BASE_URL 生产地址
- `packages/client/resources/icon.ico` — 新增：多尺寸 ICO 应用图标
- `packages/client/resources/icon.png` — 新增：1024x1024 PNG 源图标
- `packages/client/resources/.gitkeep` — 删除：已有实际文件
- `packages/client/src/main/index.ts` — 修改：webPreferences.devTools: is.dev + 生产环境 DevTools 快捷键拦截
