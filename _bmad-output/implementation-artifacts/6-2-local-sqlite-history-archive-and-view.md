# Story 6.2: 本地 SQLite 历史归档与查看

Status: review

## Story

As a 玩家,
I want 每局结束的数据自动保存到本地，以后可以随时查看历史对局,
So that 我可以赛后复盘，分析对手的用药规律。

## Acceptance Criteria (AC)

### AC1: 客户端收到 round:snapshot 后通过 IPC 归档到本地 SQLite
```
Given 服务端执行开启新局（Story 6.1），在清零前广播 round:snapshot 给所有成员
When 渲染进程收到 ROUND_SNAPSHOT 事件，载荷为 { gridData, targetNames }
Then 先检查 gridData 是否为空（Object.keys(gridData).length === 0）
And 若为空则静默跳过归档（log.info 记录"空对局，跳过归档"），不写入 SQLite
And 若非空，渲染进程收集当前 activeDrugColumns（drugKey + name 映射），构造完整归档对象
And 通过 window.electron.historyDb.saveRound(...) IPC 调用发送至 Electron 主进程
And 主进程使用 better-sqlite3 同步写入本地 SQLite 数据库
And 写入字段包含：id（自增）、roomId、timestamp（ISO 8601）、gridData（JSON）、targetNames（JSON）、drugNames（JSON）
And 渲染进程 window.log.info 记录归档成功
```

### AC2: SQLite 数据库自动创建与表初始化
```
Given 应用首次启动或数据库文件不存在
When Electron 主进程初始化 database 模块
Then 在 app.getPath('userData') 下创建 round-history.db 文件
And 创建 round_history 表（若不存在），包含 id/roomId/timestamp/gridData/targetNames/drugNames 字段
And 数据库使用 WAL 模式（写入不阻塞读取）
```

### AC3: 大厅左侧栏显示"历史记录"入口按钮
```
Given 用户在大厅页面（LobbyPage）
When 查看左侧 aside 区域
Then 在 VipBanner 下方显示一个"历史记录"文字链接按钮
And 点击后 router.push('/history') 跳转到历史记录页面
```

### AC4: 历史记录列表页按时间倒序展示
```
Given 用户导航到 /history 页面
When HistoryPage.vue 挂载
Then 通过 window.electron.historyDb.getList(page, pageSize) IPC 查询本地 SQLite
And 按 timestamp 倒序显示所有历史对局记录
And 每条记录显示：对局时间（通过 new Date(isoString) 转为本地时区后格式化为 YYYY-MM-DD HH:mm）、房间号、目标阵容概要（targetNames 逗号拼接）
And 支持分页加载（每页 20 条）
And 页面顶部显示"返回大厅"按钮
```

### AC5: 点击记录展开查看完整网格快照（只读）
```
Given 用户在历史记录列表中看到某条记录
When 点击该记录
Then 通过 window.electron.historyDb.getDetail(id) IPC 查询完整数据
And 展开显示该局完整的 targets × drugs 网格数据（只读展示），使用专用 HistoryGridReadOnly.vue 组件渲染
And 【绝对禁止】复用战斗面板的 DrugGrid.vue / GridCell.vue（它们深度绑定 drugGridStore，会导致当前战局数据被覆盖）
And 网格使用与战斗面板一致的深色主题配色，但不可交互
And 再次点击该记录则收起详情
```

### AC6: 零服务端压力——纯本地存储
```
Given 所有历史数据
When 审查数据流
Then 全部存储在客户端本地 SQLite，不向服务端发送任何历史数据
And 换设备后历史记录不迁移（符合 PRD FR-502 设计）
```

## Tasks / Subtasks

- [x] Task 1: 安装 better-sqlite3 并配置构建 (AC: #2)
  - [x] 1.1 在 `packages/client/` 执行 `pnpm add better-sqlite3`
  - [x] 1.2 在 `packages/client/` 执行 `pnpm add -D @types/better-sqlite3`
  - [x] 1.3 在 `electron.vite.config.ts` 的 main.build.rollupOptions.external 数组中添加 `'better-sqlite3'`

- [x] Task 2: 创建 database.ts — Electron 主进程 SQLite 封装 (AC: #2)
  - [x] 2.1 新建 `packages/client/src/main/database.ts`
  - [x] 2.2 使用 better-sqlite3 在 `app.getPath('userData')/round-history.db` 创建/打开数据库
  - [x] 2.3 开启 WAL 模式 `db.pragma('journal_mode = WAL')`
  - [x] 2.4 创建 round_history 表（CREATE TABLE IF NOT EXISTS）
  - [x] 2.5 导出 `initDatabase()`、`saveRound()`、`getRoundList()`、`getRoundDetail()` 函数
  - [x] 2.6 注册 IPC handlers：`history:save-round`、`history:get-list`、`history:get-detail`

- [x] Task 3: 修改 main/index.ts — 初始化数据库模块 (AC: #2)
  - [x] 3.1 导入并调用 `initDatabase()` 在 app.whenReady() 中

- [x] Task 4: 修改 preload/index.ts — 暴露 historyDb IPC API (AC: #1, #4, #5)
  - [x] 4.1 在 contextBridge.exposeInMainWorld('electron', {...}) 中新增 historyDb 对象
  - [x] 4.2 包含三个方法：saveRound、getList、getDetail

- [x] Task 5: 修改 preload/index.d.ts — 添加 TypeScript 类型声明 (AC: #1, #4, #5)
  - [x] 5.1 新增 historyDb 类型定义（入参和返回值类型）

- [x] Task 6: 修改 useWebSocket.ts — 实现 ROUND_SNAPSHOT 归档逻辑 (AC: #1)
  - [x] 6.1 在 ROUND_SNAPSHOT 监听中替换 Story 6.1 的 log 占位为实际归档逻辑
  - [x] 6.2 **前置拦截**：若 `Object.keys(payload.gridData).length === 0` 则 log.info 后直接 return，不归档空对局
  - [x] 6.3 收集 roomStore.roomId、configStore.activeDrugColumns 构造 drugNames 映射
  - [x] 6.4 调用 window.electron.historyDb.saveRound(...)
  - [x] 6.5 保留 window.log.info 记录

- [x] Task 7: 创建 features/history/useHistory.ts — 历史数据 composable (AC: #4, #5)
  - [x] 7.1 封装 loadList(page)、loadDetail(id) 函数
  - [x] 7.2 管理 list ref、currentDetail ref、loading ref、hasMore ref

- [x] Task 8: 创建 features/history/HistoryPage.vue — 历史记录页面 (AC: #4, #5)
  - [x] 8.1 页面头部："历史记录"标题 + "返回大厅"按钮
  - [x] 8.2 列表区域：渲染历史条目（时间、房间号、目标阵容概要）
  - [x] 8.3 **新建 `features/history/HistoryGridReadOnly.vue`** — 纯 props 驱动的只读网格组件，不依赖任何 Pinia Store
  - [x] 8.4 HistoryGridReadOnly 通过 props 接收解析后的 gridData 对象、targetNames 数组和 drugNames 数组
  - [x] 8.5 内部使用简单的双重 v-for 渲染 table/grid，复用 bg-cell、border-grid 等 Tailwind 颜色类名，完全剥离 click 事件和动效
  - [x] 8.6 展开/收起详情：点击列表条目展开 HistoryGridReadOnly 网格快照
  - [x] 8.7 分页：滚动到底加载更多（或"加载更多"按钮）
  - [x] 8.8 空状态：暂无历史记录提示
  - [x] 8.9 **时间格式化**：使用 `new Date(isoString).toLocaleString('zh-CN', {...})` 转本地时区，绝对禁止字符串截取

- [x] Task 9: 修改 router/index.ts — 新增 /history 路由 (AC: #4)
  - [x] 9.1 添加 /history 路由，指向 HistoryPage.vue，requiresAuth: true

- [x] Task 10: 修改 LobbyPage.vue — 添加历史记录入口 (AC: #3)
  - [x] 10.1 在左侧 aside 的 VipBanner/CdkInput 下方添加"历史记录"链接按钮
  - [x] 10.2 点击 router.push('/history')

- [x] Task 11: 编写测试
  - [x] 11.1 database.ts 单元测试（主进程测试，mock better-sqlite3）
  - [x] 11.2 useHistory.ts composable 测试（mock window.electron.historyDb）
  - [x] 11.3 HistoryPage.vue 组件测试（列表渲染、展开/收起交互、时间格式化为本地时区）
  - [x] 11.4 HistoryGridReadOnly.vue 组件测试（props 驱动渲染、零 Store 依赖验证）
  - [x] 11.5 useWebSocket ROUND_SNAPSHOT handler 测试（验证 IPC 调用 + 空 gridData 跳过归档）

## Dev Notes

### 前置依赖

**Story 6.1 必须先完成！** 本故事依赖：
- `ROUND_SNAPSHOT` 常量已添加到 `socketEvents.ts`
- 服务端 ROUND_RESET handler 已实现并会广播 `round:snapshot` 事件
- `useWebSocket.ts` 中已有 ROUND_SNAPSHOT 监听占位（log 记录）

如果 6.1 尚未实现，本故事中的 ROUND_SNAPSHOT 监听将无法被触发。开发时先确认 6.1 的文件变更已就位。

### 关键架构决策

#### 1. better-sqlite3 在 Electron 主进程中运行

better-sqlite3 是 Node.js 原生模块，**必须在 Electron 主进程中执行**。渲染进程通过 IPC（contextBridge + ipcRenderer.invoke）间接调用。

**为什么不用 sql.js（纯 WASM）？**
- better-sqlite3 是架构文档指定的方案（Line 111: `better-sqlite3（本地历史记录 FR-502）`）
- 性能更优：原生 C++ 绑定，适合同步阻塞写入
- Electron 天然支持：主进程有完整 Node.js 能力

**构建配置关键：**
```typescript
// electron.vite.config.ts — main.build.rollupOptions.external 必须添加
external: ['electron-log', 'electron-log/main', 'better-sqlite3']
```
better-sqlite3 是原生模块，不能被 rollup 打包。`postinstall: "electron-builder install-app-deps"` 已配置，会自动重编译原生模块。

#### 2. database.ts 完整实现

```typescript
// packages/client/src/main/database.ts
import Database from 'better-sqlite3'
import { app, ipcMain } from 'electron'
import { join } from 'path'
import log from 'electron-log/main'

let db: Database.Database

export function initDatabase(): void {
  const dbPath = join(app.getPath('userData'), 'round-history.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')

  db.exec(`
    CREATE TABLE IF NOT EXISTS round_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roomId TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      gridData TEXT NOT NULL,
      targetNames TEXT NOT NULL,
      drugNames TEXT NOT NULL
    )
  `)

  // 为查询优化添加索引
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_round_history_timestamp
    ON round_history (timestamp DESC)
  `)

  log.info('[database] SQLite 初始化完成:', dbPath)

  // 注册 IPC handlers
  ipcMain.handle('history:save-round', (_event, data: {
    roomId: string
    timestamp: string
    gridData: string
    targetNames: string
    drugNames: string
  }) => {
    const stmt = db.prepare(
      'INSERT INTO round_history (roomId, timestamp, gridData, targetNames, drugNames) VALUES (?, ?, ?, ?, ?)'
    )
    const result = stmt.run(data.roomId, data.timestamp, data.gridData, data.targetNames, data.drugNames)
    log.info('[database] 归档成功, id:', result.lastInsertRowid)
    return { id: result.lastInsertRowid }
  })

  ipcMain.handle('history:get-list', (_event, page: number, pageSize: number) => {
    const offset = (page - 1) * pageSize
    const rows = db.prepare(
      'SELECT id, roomId, timestamp, targetNames FROM round_history ORDER BY timestamp DESC LIMIT ? OFFSET ?'
    ).all(pageSize, offset)

    const total = (db.prepare('SELECT COUNT(*) as count FROM round_history').get() as { count: number }).count
    return { rows, total }
  })

  ipcMain.handle('history:get-detail', (_event, id: number) => {
    return db.prepare('SELECT * FROM round_history WHERE id = ?').get(id) ?? null
  })
}
```

**设计要点：**
- `better-sqlite3` 是同步 API（无需 async/await）—— 写入毫秒级完成，不影响 UX
- `WAL` 模式确保读写不互相阻塞
- `getList` 只查询列表所需字段（不含 gridData），减少内存开销
- `getDetail` 按需加载完整数据（点击展开时才查询）
- timestamp 索引优化倒序查询性能

#### 3. IPC 桥接层（Preload）

```typescript
// preload/index.ts — 在 contextBridge 的 electron 对象中新增
historyDb: {
  saveRound: (data: {
    roomId: string
    timestamp: string
    gridData: string
    targetNames: string
    drugNames: string
  }) => ipcRenderer.invoke('history:save-round', data),
  getList: (page: number, pageSize: number) =>
    ipcRenderer.invoke('history:get-list', page, pageSize),
  getDetail: (id: number) =>
    ipcRenderer.invoke('history:get-detail', id),
}
```

```typescript
// preload/index.d.ts — Window.electron 类型扩展
historyDb: {
  saveRound: (data: {
    roomId: string
    timestamp: string
    gridData: string
    targetNames: string
    drugNames: string
  }) => Promise<{ id: number }>
  getList: (page: number, pageSize: number) => Promise<{
    rows: Array<{ id: number; roomId: string; timestamp: string; targetNames: string }>
    total: number
  }>
  getDetail: (id: number) => Promise<{
    id: number
    roomId: string
    timestamp: string
    gridData: string
    targetNames: string
    drugNames: string
  } | null>
}
```

#### 4. ROUND_SNAPSHOT 归档逻辑（useWebSocket.ts）

替换 Story 6.1 的占位实现：

```typescript
// useWebSocket.ts — 在 connect() 中
// Story 6.2: 清零前快照 → SQLite 归档
socket.value.on(SOCKET_EVENTS.ROUND_SNAPSHOT, (payload: {
  gridData: Record<string, string>
  targetNames: string[]
}) => {
  // 🚨 补丁 1：空对局拦截 — 没有任何记药操作的对局无复盘价值，直接丢弃
  if (!payload.gridData || Object.keys(payload.gridData).length === 0) {
    if (window.log) {
      window.log.info('[ROUND_SNAPSHOT] 空对局，跳过归档')
    }
    return
  }

  // 1. 收集当前药品列名映射（归档时固化，避免日后模板修改导致复盘失真）
  const configStore = useConfigStore()
  const drugNames = configStore.activeDrugColumns.map(d => ({
    key: d.key,
    name: d.name,
  }))

  // 2. 通过 IPC 归档到主进程 SQLite
  if (window.electron?.historyDb) {
    window.electron.historyDb.saveRound({
      roomId: roomStore.roomId || 'unknown',
      timestamp: new Date().toISOString(),
      gridData: JSON.stringify(payload.gridData),
      targetNames: JSON.stringify(payload.targetNames),
      drugNames: JSON.stringify(drugNames),
    }).catch((err) => {
      if (window.log) {
        window.log.error('[ROUND_SNAPSHOT] 归档失败:', err)
      }
    })
  }

  if (window.log) {
    window.log.info(
      `[ROUND_SNAPSHOT] 归档完成, fields: ${Object.keys(payload.gridData).length}, targets: ${payload.targetNames.join(',')}`
    )
  }
})
```

**关键防护：**
- `window.electron?.historyDb` — 非 Electron 环境（如测试或浏览器）不崩溃
- `catch` 捕获 IPC 失败 — 归档失败不影响主流程（round:snapshot 后紧跟 drug:cleared 重置 UI）
- `drugNames` 在归档时固化当前配置 — 三个月后复盘时，即使用户已改模板，历史记录仍能正确显示
- `gridData` 保持 `Record<string, string>` 原始格式 — 与服务端 HGETALL 一致，不做额外转换

#### 5. 历史记录页面（HistoryPage.vue）

```
┌────────────────────────────────────────────┐
│  ← 返回大厅                 历史记录        │
├────────────────────────────────────────────┤
│  2026-03-20 15:30  房间 8866               │
│  一速, 二速, 物理, 法系, 化生               │
│  ▼ 点击展开                                │
│  ┌──────────────────────────────────────┐  │
│  │      大金  九转  五龙  蛇蝎  合计     │  │
│  │ 一速   3    1    2    0    6        │  │
│  │ 二速   1    0    3    1    5        │  │
│  │ 物理   0    2    1    0    3        │  │
│  │ ...                                 │  │
│  └──────────────────────────────────────┘  │
├────────────────────────────────────────────┤
│  2026-03-20 14:15  房间 8866               │
│  一速, 二速, 物理, 法系, 化生               │
├────────────────────────────────────────────┤
│  [ 加载更多 ]                               │
└────────────────────────────────────────────┘
```

**UI 约束：**
- 深色主题：与全局保持一致（`bg-tactical` / `#0d1117`）
- 文字颜色：主文字 `text-data`（#e0e0e0），次要 `text-secondary`（#8892a0）
- 网格只读展示：使用专用 `HistoryGridReadOnly.vue`（见下方），**绝对禁止**复用 DrugGrid.vue/GridCell.vue
- 响应式：使用现有 Tailwind 配置，grid 自适应宽度
- 时间格式化：必须使用 `new Date(isoString)` 转本地时区，**绝对禁止**字符串截取

**时间格式化工具函数（必须使用）：**
```typescript
function formatLocalTime(isoString: string): string {
  const d = new Date(isoString)
  return d.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
}
```

#### 5b. HistoryGridReadOnly.vue（致命隔离组件）

**🚨 为什么必须新建而不复用 DrugGrid.vue / GridCell.vue？**

战斗面板的 `GridCell.vue` 通过 `useDrugGridStore()` 直接读取 `gridData`（当前战局的实时数据）。如果历史页面为了渲染网格，把历史快照塞进 `drugGridStore`，**当玩家退回战斗页面时，正在进行中的这局游戏数据就被彻底覆盖销毁了**！

```vue
<!-- features/history/HistoryGridReadOnly.vue -->
<template>
  <div class="overflow-x-auto">
    <table class="border-collapse text-sm">
      <thead>
        <tr>
          <th class="px-2 py-1 text-secondary text-xs"></th>
          <th
            v-for="drug in drugs"
            :key="drug.key"
            class="px-2 py-1 text-secondary text-xs text-center min-w-[48px]"
          >
            {{ drug.name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(target, tIdx) in targets" :key="tIdx">
          <td class="px-2 py-1 text-secondary text-xs whitespace-nowrap">{{ target }}</td>
          <td
            v-for="drug in drugs"
            :key="drug.key"
            class="px-2 py-1 text-center bg-cell border border-grid min-w-[48px]"
          >
            <span class="text-data font-mono tabular-nums">
              {{ getCellValue(tIdx, drug.key) }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  gridData: Record<string, string>
  targets: string[]
  drugs: Array<{ key: string; name: string }>
}>()

function getCellValue(targetIndex: number, drugKey: string): number {
  const val = props.gridData[`${targetIndex}:${drugKey}`]
  return val ? parseInt(val, 10) || 0 : 0
}
</script>
```

**组件设计要点：**
- **零 Store 依赖**：所有数据通过 props 注入，与 Pinia 完全解耦
- **零事件**：无 click/hover 交互，纯渲染
- **零动效**：无 cellAnimations，无 self-flash/sync-pulse
- **复用配色**：仅复用 Tailwind 类名（bg-cell、border-grid、text-data），不复用组件

#### 6. useHistory.ts Composable

```typescript
// packages/client/src/renderer/src/features/history/useHistory.ts
import { ref } from 'vue'

export interface HistoryListItem {
  id: number
  roomId: string
  timestamp: string
  targetNames: string // JSON string
}

export interface HistoryDetail {
  id: number
  roomId: string
  timestamp: string
  gridData: string      // JSON string: Record<string, string>
  targetNames: string   // JSON string: string[]
  drugNames: string     // JSON string: Array<{ key: string; name: string }>
}

const PAGE_SIZE = 20

export function useHistory() {
  const list = ref<HistoryListItem[]>([])
  const total = ref(0)
  const currentPage = ref(1)
  const loading = ref(false)
  const expandedId = ref<number | null>(null)
  const currentDetail = ref<HistoryDetail | null>(null)
  const detailLoading = ref(false)

  const hasMore = computed(() => list.value.length < total.value)

  async function loadList(page = 1) {
    loading.value = true
    try {
      const result = await window.electron.historyDb.getList(page, PAGE_SIZE)
      if (page === 1) {
        list.value = result.rows
      } else {
        list.value.push(...result.rows)
      }
      total.value = result.total
      currentPage.value = page
    } finally {
      loading.value = false
    }
  }

  async function toggleDetail(id: number) {
    if (expandedId.value === id) {
      expandedId.value = null
      currentDetail.value = null
      return
    }
    expandedId.value = id
    detailLoading.value = true
    try {
      currentDetail.value = await window.electron.historyDb.getDetail(id)
    } finally {
      detailLoading.value = false
    }
  }

  async function loadMore() {
    if (hasMore.value && !loading.value) {
      await loadList(currentPage.value + 1)
    }
  }

  return { list, total, loading, hasMore, expandedId, currentDetail, detailLoading, loadList, toggleDetail, loadMore }
}
```

#### 7. 路由新增

```typescript
// router/index.ts — routes 数组中新增
{
  path: '/history',
  name: 'History',
  component: () => import('@/features/history/HistoryPage.vue'),
  meta: { requiresAuth: true }
}
```

#### 8. LobbyPage.vue 入口

```vue
<!-- 在 aside 最下方，CdkInput 后面添加 -->
<button
  class="w-full text-left text-sm py-2 px-3 rounded transition-colors"
  style="color: #8b949e;"
  @mouseenter="($event.currentTarget as HTMLElement).style.color = '#58a6ff'"
  @mouseleave="($event.currentTarget as HTMLElement).style.color = '#8b949e'"
  @click="$router.push('/history')"
>
  历史记录
</button>
```

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `useWebSocket.ts` | ROUND_SNAPSHOT 占位（6.1 创建） | **修改**：替换 log 占位为 SQLite 归档逻辑 |
| `preload/index.ts` | 已有 tokenStorage IPC 模式 | **修改**：新增 historyDb IPC 方法 |
| `preload/index.d.ts` | 已有 Window 类型声明 | **修改**：新增 historyDb 类型 |
| `main/index.ts` | 已有 IPC handler 注册模式 | **修改**：导入并调用 initDatabase() |
| `electron.vite.config.ts` | 已有 external 配置 | **修改**：新增 better-sqlite3 到 external |
| `router/index.ts` | 3 条路由已注册 | **修改**：新增 /history 路由 |
| `LobbyPage.vue` | 左侧栏已有用户信息/VIP/CDK | **修改**：添加"历史记录"入口按钮 |
| `configStore` | 已有 activeDrugColumns | 直接使用（归档时读取药品名映射） |
| `roomStore` | 已有 roomId | 直接使用（归档时记录房间号） |
| `useToast` | 全局 Toast | 按需使用（归档失败等场景） |
| `SOCKET_EVENTS` | ROUND_SNAPSHOT 由 6.1 添加 | 直接使用 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/client/package.json` | 新增 better-sqlite3 + @types/better-sqlite3 依赖 |
| **修改** | `packages/client/electron.vite.config.ts` | main.external 添加 'better-sqlite3' |
| **新建** | `packages/client/src/main/database.ts` | SQLite 初始化 + IPC handlers（saveRound/getList/getDetail） |
| **修改** | `packages/client/src/main/index.ts` | 导入并调用 initDatabase() |
| **修改** | `packages/client/src/preload/index.ts` | 新增 historyDb IPC 桥接 |
| **修改** | `packages/client/src/preload/index.d.ts` | 新增 historyDb TypeScript 类型声明 |
| **修改** | `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` | ROUND_SNAPSHOT 监听：调用 IPC 归档 |
| **新建** | `packages/client/src/renderer/src/features/history/useHistory.ts` | 历史数据查询 composable |
| **新建** | `packages/client/src/renderer/src/features/history/HistoryPage.vue` | 历史记录页面（列表+网格详情展开） |
| **新建** | `packages/client/src/renderer/src/features/history/HistoryGridReadOnly.vue` | 纯 props 只读网格组件（零 Store 依赖，禁止复用战斗面板组件） |
| **修改** | `packages/client/src/renderer/src/router/index.ts` | 新增 /history 路由 |
| **修改** | `packages/client/src/renderer/src/features/room/LobbyPage.vue` | 添加"历史记录"入口按钮 |
| **新建** | `packages/client/src/main/database.test.ts` | database.ts 单元测试 |
| **新建** | `packages/client/src/renderer/src/features/history/useHistory.test.ts` | composable 测试 |
| **新建** | `packages/client/src/renderer/src/features/history/HistoryPage.test.ts` | 组件测试 |
| **新建** | `packages/client/src/renderer/src/features/history/HistoryGridReadOnly.test.ts` | 只读网格组件测试 |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| better-sqlite3 原生模块未被 rollup external 导致构建失败 | **必须** — `electron.vite.config.ts` 的 main.external 添加 `'better-sqlite3'`。已有 electron-log 先例 |
| better-sqlite3 打包后缺少 .node 二进制文件 | **已覆盖** — `package.json` 的 `postinstall: "electron-builder install-app-deps"` 自动重编译原生模块 |
| 渲染进程直接 require('better-sqlite3') 导致安全漏洞 | **禁止** — contextIsolation: true + nodeIntegration: false 已配置。只能通过 IPC 间接访问 |
| ROUND_SNAPSHOT 事件中 gridData 为空（从未记药就开新局） | **必须** — 前置拦截 `Object.keys(payload.gridData).length === 0` 时静默跳过归档，防止房主连续点击"开启新局"产生大量空记录污染历史列表 |
| 历史网格复用战斗面板组件导致 Pinia Store 状态污染 | **致命禁止** — 绝对不能复用 DrugGrid.vue / GridCell.vue（它们深度绑定 drugGridStore）！必须使用专用 HistoryGridReadOnly.vue（纯 props 驱动，零 Store 依赖）。否则历史快照会覆盖当前战局数据 |
| UTC 时间戳直接字符串截取导致显示时区偏移 8 小时 | **必须** — 绝对禁止 `timestamp.substring()` 截取！必须使用 `new Date(isoString).toLocaleString('zh-CN', { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false })` 转为本地时区 |
| 归档时 roomStore.roomId 为 null（极端时序：收到 snapshot 时已离开房间） | **必须** — fallback 为 `'unknown'`，确保不崩溃 |
| 归档时 configStore.activeDrugColumns 为空 | **必须** — fallback 为空数组 `[]`，历史详情可降级展示 gridKey 原始值 |
| SQLite 写入失败（磁盘满/权限不足） | **必须** — IPC catch 捕获异常，log.error 记录，不影响主流程（drug:cleared UI 重置正常进行） |
| 用户频繁快速开新局导致并发写入 | **无风险** — better-sqlite3 同步 API + WAL 模式，单进程串行执行无竞争 |
| 历史记录无限增长占满磁盘 | **可接受** — 每条记录约 1-5KB，10000 局约 10-50MB。MVP 不做自动清理，后续可加"清空历史"功能 |
| 非 Electron 环境（测试/浏览器）调用 window.electron.historyDb 崩溃 | **必须** — `if (window.electron?.historyDb)` 可选链防护 |
| 修改 useWebSocket.ts 时破坏现有事件监听 | **禁止** — 仅修改 ROUND_SNAPSHOT handler 内部逻辑，不改动其他任何事件监听 |
| 在渲染进程引入新状态管理（Pinia store） | **禁止** — 使用 composable（useHistory.ts）模式，与 useOperationLog 保持一致 |
| 引入外部 UI 库（Element Plus 等） | **禁止** — 纯 Vue + Tailwind 手写组件，与项目约定一致 |
| 网格详情数据解析失败（JSON.parse 异常） | **必须** — try/catch 包裹所有 JSON.parse 调用，解析失败时显示"数据损坏"提示 |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**database.test.ts（主进程测试）：**
1. initDatabase 创建表成功（使用 :memory: 数据库）
2. saveRound 正确插入数据并返回 id
3. getRoundList 按时间倒序返回，分页正确
4. getRoundDetail 返回完整记录
5. getRoundDetail 传入不存在的 id 返回 null
6. 空 gridData 场景正常写入和读取

**useHistory.test.ts（composable 测试）：**
```typescript
// Mock window.electron.historyDb
vi.stubGlobal('electron', {
  historyDb: {
    saveRound: vi.fn().mockResolvedValue({ id: 1 }),
    getList: vi.fn().mockResolvedValue({ rows: [...], total: 25 }),
    getDetail: vi.fn().mockResolvedValue({ id: 1, ... }),
  }
})
```
1. loadList 调用 getList IPC 并更新 list/total
2. loadMore 在 hasMore 时加载下一页并追加数据
3. toggleDetail 切换展开/收起状态
4. toggleDetail 相同 id 时收起（expandedId 清空）

**HistoryPage.test.ts（组件测试）：**
1. 挂载后自动调用 loadList
2. 渲染历史列表条目（时间、房间号、目标阵容）
3. 点击条目展开网格详情
4. 再次点击收起
5. "返回大厅"按钮 → router.push('/lobby')
6. 空状态显示"暂无历史记录"
7. 加载更多按钮在 hasMore 时可见

**useWebSocket ROUND_SNAPSHOT handler 测试：**
1. 收到非空 ROUND_SNAPSHOT → 调用 window.electron.historyDb.saveRound
2. 传参包含正确的 roomId、gridData（JSON string）、targetNames、drugNames
3. 收到空 gridData（`{}`）的 ROUND_SNAPSHOT → 不调用 saveRound（空对局拦截）
4. window.electron 不存在时不崩溃（非 Electron 环境防护）

**HistoryGridReadOnly.vue 测试：**
1. 传入 gridData/targets/drugs props → 正确渲染表格
2. 不引用任何 Pinia Store（import 检查）
3. 无 click 事件绑定
4. getCellValue 返回正确数值，缺失 key 返回 0

**测试文件位置（co-located 同目录）：**
- `packages/client/src/main/database.test.ts`
- `packages/client/src/renderer/src/features/history/useHistory.test.ts`
- `packages/client/src/renderer/src/features/history/HistoryPage.test.ts`
- `packages/client/src/renderer/src/features/history/HistoryGridReadOnly.test.ts`

**测试执行目录：** `packages/client`

**Mock 策略：**

```typescript
// HistoryPage.test.ts Mock
const mockHistoryDb = {
  getList: vi.fn().mockResolvedValue({
    rows: [
      { id: 1, roomId: '8866', timestamp: '2026-03-20T15:30:00.000Z', targetNames: '["一速","二速","物理","法系","化生"]' },
      { id: 2, roomId: '8866', timestamp: '2026-03-20T14:15:00.000Z', targetNames: '["一速","二速","物理","法系","化生"]' },
    ],
    total: 2,
  }),
  getDetail: vi.fn().mockResolvedValue({
    id: 1,
    roomId: '8866',
    timestamp: '2026-03-20T15:30:00.000Z',
    gridData: '{"0:dajin":"3","0:jiuzhuan":"1","1:dajin":"1"}',
    targetNames: '["一速","二速","物理","法系","化生"]',
    drugNames: '[{"key":"dajin","name":"大金"},{"key":"jiuzhuan","name":"九转"}]',
  }),
  saveRound: vi.fn().mockResolvedValue({ id: 1 }),
}

vi.stubGlobal('electron', { historyDb: mockHistoryDb })

// Mock router
const mockPush = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}))

// Mock window.log
vi.stubGlobal('log', {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
  verbose: vi.fn(),
})
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **6.1** 开启新局与数据归零 | **强依赖** | 6.1 实现 ROUND_SNAPSHOT 事件广播和 socketEvents 常量。本故事在此事件上接入归档逻辑 |
| **5.4** 实时同步引擎 | **无关** | 5.4 的 drug:increment/drug:updated 流程不受影响 |
| **5.5** 断线重连快照 | **无关** | ROOM_REJOINED 快照恢复与历史归档无交集 |
| **4.2** 客户端字典缓存 | **读取** | 归档时读取 configStore.activeDrugColumns 获取药品名 |
| **7.x** 管理后台 | **无关** | 历史记录纯本地，不涉及服务端 |
| **8.x** 打包与更新 | **集成** | better-sqlite3 原生模块在 electron-builder 打包时需正确处理 |

### 上一故事关键经验（来自 6.1 Dev Notes）

- **IPC 模式**：已有 `token:save/load/clear` 先例 → historyDb 方法命名同样用 `history:` 前缀
- **window.log 防护**：非 Electron 环境下使用 `if (window.log)` 防护 → 同理 `if (window.electron?.historyDb)`
- **electron.vite.config.ts external**：electron-log 已配置 → better-sqlite3 同理添加
- **composable 单例模式**：useOperationLog 用模块顶层 ref → useHistory 可采用相同模式
- **co-located 测试**：测试文件与源文件同目录
- **组件命名**：PascalCase.vue，TS 文件 camelCase.ts
- **禁止外部 UI 库**：Vue 原生 + Tailwind 类名
- **从 `packages/client` 执行测试**

### Project Structure Notes

- `database.ts` 新建在 `src/main/` — 架构文档指定位置（`main/database.ts`）
- `features/history/` 新建目录 — 架构文档指定位置，包含 HistoryPage.vue 和 useHistory.ts
- `preload/index.ts` 修改 — 扩展 contextBridge，不改动已有 tokenStorage
- `router/index.ts` 修改 — 新增一条路由，不影响已有三条
- `LobbyPage.vue` 修改 — aside 底部添加一个按钮，不影响已有布局
- `useWebSocket.ts` 修改 — 仅修改 ROUND_SNAPSHOT handler 内部，不改其他事件

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 6.2: 本地 SQLite 历史归档与查看]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-502 本地 SQLite 历史归档]
- [Source: _bmad-output/planning-artifacts/architecture.md # better-sqlite3 本地历史记录 FR-502]
- [Source: _bmad-output/planning-artifacts/architecture.md # main/database.ts — better-sqlite3 本地历史]
- [Source: _bmad-output/planning-artifacts/architecture.md # features/history/HistoryList.vue + useHistory.ts]
- [Source: _bmad-output/planning-artifacts/architecture.md # contextBridge + IPC 通信模式]
- [Source: _bmad-output/planning-artifacts/architecture.md # electron.vite.config.ts external 配置]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # 静默自动化：历史记录本地存储]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # 防灾优先于效率原则]
- [Source: _bmad-output/planning-artifacts/prd.md # FR-502 纯本地存储零服务端压力]
- [Source: packages/client/src/preload/index.ts # contextBridge + ipcRenderer.invoke 模式]
- [Source: packages/client/src/main/index.ts # IPC handler 注册模式（token:save/load/clear）]
- [Source: packages/client/electron.vite.config.ts # rollupOptions.external 配置]
- [Source: packages/client/package.json # postinstall: electron-builder install-app-deps]
- [Source: packages/shared/src/constants/socketEvents.ts # ROUND_SNAPSHOT 由 6.1 添加]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts # 事件监听模式]
- [Source: packages/client/src/renderer/src/stores/config.ts # activeDrugColumns 药品列计算属性]
- [Source: packages/client/src/renderer/src/stores/room.ts # roomStore.roomId]
- [Source: packages/shared/src/types/drug.ts # DrugConfig 接口]
- [Source: _bmad-output/implementation-artifacts/6-1-new-round-and-room-data-reset.md # ROUND_SNAPSHOT 占位实现 + 经验]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- better-sqlite3 原生模块为 Electron 编译（NODE_MODULE_VERSION 145），系统 Node.js（137）无法直接加载。database.test.ts 使用 `@vitest-environment node` + mock better-sqlite3 方式解决
- HistoryPage.test.ts 中 `trigger('click')` 在 happy-dom 环境报 `SupportedEventInterface is not a constructor`，改用 `element.click()` 原生 DOM 方法

### Completion Notes List

- ✅ Task 1: better-sqlite3 ^12.8.0 + @types/better-sqlite3 ^7.6.13 已安装，electron-builder install-app-deps 自动重编译原生模块
- ✅ Task 2: database.ts 实现 initDatabase() + 3个 IPC handlers，WAL 模式 + timestamp 索引
- ✅ Task 3: main/index.ts 在 app.whenReady() 中调用 initDatabase()
- ✅ Task 4: preload/index.ts 新增 historyDb IPC 桥接（saveRound/getList/getDetail）
- ✅ Task 5: preload/index.d.ts 新增 historyDb 完整类型声明
- ✅ Task 6: useWebSocket.ts ROUND_SNAPSHOT handler 替换占位为 SQLite 归档逻辑，含空对局拦截 + 可选链防护
- ✅ Task 7: useHistory.ts composable 封装 loadList/toggleDetail/loadMore + computed hasMore
- ✅ Task 8: HistoryPage.vue（列表+展开/收起+分页+空状态+时间格式化）+ HistoryGridReadOnly.vue（纯 props 零 Store 零事件）
- ✅ Task 9: router/index.ts 新增 /history 路由 requiresAuth: true
- ✅ Task 10: LobbyPage.vue aside 底部新增"历史记录"按钮
- ✅ Task 11: 全部 5 组测试编写完成（database 8 tests + useHistory 4 tests + HistoryPage 8 tests + HistoryGridReadOnly 5 tests + useWebSocket 3 new tests = 28 new tests），全套 345 测试通过

### File List

| 操作 | 文件路径 |
|------|---------|
| 修改 | packages/client/package.json |
| 修改 | packages/client/electron.vite.config.ts |
| 新建 | packages/client/src/main/database.ts |
| 新建 | packages/client/src/main/database.test.ts |
| 修改 | packages/client/src/main/index.ts |
| 修改 | packages/client/src/preload/index.ts |
| 修改 | packages/client/src/preload/index.d.ts |
| 修改 | packages/client/src/renderer/src/shared/composables/useWebSocket.ts |
| 修改 | packages/client/src/renderer/src/shared/composables/useWebSocket.test.ts |
| 新建 | packages/client/src/renderer/src/features/history/useHistory.ts |
| 新建 | packages/client/src/renderer/src/features/history/useHistory.test.ts |
| 新建 | packages/client/src/renderer/src/features/history/HistoryPage.vue |
| 新建 | packages/client/src/renderer/src/features/history/HistoryPage.test.ts |
| 新建 | packages/client/src/renderer/src/features/history/HistoryGridReadOnly.vue |
| 新建 | packages/client/src/renderer/src/features/history/HistoryGridReadOnly.test.ts |
| 修改 | packages/client/src/renderer/src/router/index.ts |
| 修改 | packages/client/src/renderer/src/features/room/LobbyPage.vue |

### Change Log

- 2026-03-22: Story 6.2 完整实现 — 本地 SQLite 历史归档与查看功能，包含 11 个任务、28 个新增测试用例
