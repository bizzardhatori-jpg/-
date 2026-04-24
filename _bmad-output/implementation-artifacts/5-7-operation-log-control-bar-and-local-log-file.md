# Story 5.7: 操作日志、控制栏与本地日志文件

Status: review

## Story

As a 房间内的玩家,
I want 看到最近的操作记录并在本地保留完整的操作日志文件,
So that 我可以快速回溯刚才发生了什么，赛后也能复盘每一步操作。

## Acceptance Criteria (AC)

### AC1: ControlBar 标准模式渲染（UX-DR7）
```
Given ControlBar.vue 渲染
When 标准模式（≥800px）
Then 底部控制栏 64px 高，左侧显示 OperationLog 滚动日志区域，右侧显示红色"开启新局"警示按钮
And "开启新局"按钮本 Story 仅渲染外观，点击弹出"功能即将上线"提示（功能在 Epic 6 实现）
```

### AC2: ControlBar 紧凑模式隐藏
```
Given 紧凑模式（<800px）
When 检查 ControlBar 可见性
Then ControlBar 整体隐藏（BattlePage.vue 已用 hidden md:flex 控制，无需修改）
```

### AC3: OperationLog 显示记药操作（UX-DR22, FR-308）
```
Given OperationLog 组件渲染
When 房间内发生记药操作（收到 drug:updated 广播）
Then 日志区域新增一条记录，格式：[HH:MM:SS] 玩家A 对 目标3 记录 大还丹+1
And 始终保留最近 5 条记录，超出自动滚动淘汰旧记录
And 样式：12px 字号 #8892a0 灰底精简
```

### AC4: 本地日志文件写入（FR-309）
```
Given 任何记药操作发生（本地发起或收到广播）
When electron-log 写入
Then 按天生成本地 .log 文件，记录格式包含：时间戳、操作人、动作（+1/-1）、目标、药品
And 日志文件静默写入，用户无感知
```

### AC5: useWebSocket 监听 drug:updated
```
Given WebSocket 连接已建立
When 收到 drug:updated 广播
Then drugGridStore.gridData 中对应 key 的值更新为服务端返回的 newValue
And 同时触发 OperationLog 新增记录
And 同时触发 electron-log 本地写入
```

## Tasks / Subtasks

- [x] Task 1: 创建 OperationLog.vue 组件 (AC: #3)
  - [x] 1.1 在 `packages/client/src/renderer/src/features/drug-grid/` 新建 `OperationLog.vue`
  - [x] 1.2 维护 reactive 数组 `logs: ref<OperationLogEntry[]>([])`，最多 5 条
  - [x] 1.3 暴露 `addLog(entry: OperationLogEntry)` 方法供父组件调用
  - [x] 1.4 格式化时间为 `HH:MM:SS`，渲染格式 `[HH:MM:SS] {username} 对 {targetName} 记录 {drugName}{delta}`
  - [x] 1.5 样式：12px 字号，颜色 #8892a0，灰底精简，溢出自动滚动

- [x] Task 2: 改造 ControlBar.vue（AC: #1, #2）
  - [x] 2.1 左侧区域嵌入 OperationLog 组件
  - [x] 2.2 右侧渲染红色"开启新局"按钮（破坏性按钮样式 bg-danger）
  - [x] 2.3 "开启新局"点击 → `useToast().info('功能即将上线')`（占位，Epic 6 实现真实功能）
  - [x] 2.4 仅房主可见/可用"开启新局"按钮（非房主 disabled + opacity 0.5，或仅房主渲染）
  - [x] 2.5 布局：`flex justify-between items-center`，左侧 flex-1 日志区，右侧 shrink-0 按钮

- [x] Task 3: useWebSocket 新增 DRUG_UPDATED 监听（AC: #5）
  - [x] 3.1 在 `connect()` 函数中新增 `DRUG_UPDATED` 事件监听
  - [x] 3.2 先读 `oldValue = drugGridStore.gridData[key] ?? 0`（必须在更新前读取）
  - [x] 3.3 调用 `drugGridStore.applyServerUpdate(targetIndex, drugKey, newValue, operatorUsername)`（禁止直接修改 gridData）
  - [x] 3.4 计算 `diff = newValue - oldValue`，若 `diff === 0` 直接 return（拦截幽灵日志）
  - [x] 3.5 解析目标名和药品名后调用 `useOperationLog().addLog(entry)`
  - [x] 3.6 调用 `window.log.info(...)` 写入本地日志文件（加 `if (window.log)` 防护）

- [x] Task 4: 本地日志文件写入（AC: #4）
  - [x] 4.1 在 useWebSocket 的 DRUG_UPDATED 回调中调用 `window.log.info(...)`
  - [x] 4.2 日志格式：`[DRUG_OP] ${username} ${delta > 0 ? '+1' : '-1'} target:${targetName} drug:${drugName}`
  - [x] 4.3 electron-log 已配置按天轮转（主进程 index.ts 已设置），无需额外配置

- [x] Task 5: 定义 OperationLogEntry 类型
  - [x] 5.1 在 OperationLog.vue 内部或单独文件定义接口
  - [x] 5.2 字段：timestamp, username, targetName, drugName, delta

- [x] Task 6: ControlBar 与 OperationLog 数据流连接
  - [x] 6.1 ControlBar 持有 OperationLog 的 ref，暴露 addLog 方法
  - [x] 6.2 BattlePage.vue 持有 ControlBar ref，通过 provide 或 ref 链传递
  - [x] 6.3 或：使用 Pinia store / provide-inject / 独立 composable `useOperationLog()` 管理日志状态

- [x] Task 7: 编写测试
  - [x] 7.1 OperationLog.vue 测试：添加日志显示正确格式、超过 5 条自动淘汰旧记录
  - [x] 7.2 ControlBar.vue 测试：包含 OperationLog 和"开启新局"按钮、按钮点击弹 Toast

## Dev Notes

### 前置依赖与已实现基础

本故事为**纯客户端实现**，无需修改服务端代码。

已实现并可直接复用：
- **Story 5.1**: BattlePage.vue 三段布局（StatusBar + DrugGrid + ControlBar），ControlBar 已作为占位组件存在，`hidden md:flex` 响应式已配好
- **Story 5.2**: DrugGrid.vue 网格渲染框架、GridTargetRow.vue、GridCell.vue、drugGridStore（gridData Record 结构、rowTotal/colTotal）
- **Story 5.6**: roomStore.targetNames（目标称呼数组）、roomStore.isCurrentUserHost（房主判断 computed）
- **electron-log**: 主进程已初始化（`packages/client/src/main/index.ts`），preload 已暴露 `window.log`（`packages/client/src/preload/index.ts`）
- **useToast**: `packages/client/src/renderer/src/shared/composables/useToast.ts` 全局 Toast 组件
- **SOCKET_EVENTS**: `packages/shared/src/constants/socketEvents.ts` 已定义 `DRUG_UPDATED: 'drug:updated'`
- **configStore**: `activeDrugColumns` 提供药品字典信息（key → name 映射）

### 关键架构决策

#### 1. drug:updated 广播数据结构

Story 5.4 定义的 `drug:updated` 广播载荷（来自 epics.md AC）：

```typescript
interface DrugUpdatedPayload {
  targetIndex: number
  drugKey: string
  newValue: number           // 服务端 HINCRBY 后的最新值
  operatorUsername: string   // 操作人用户名
  timestamp: number          // 服务端时间戳
}
```

**重要**：Story 5.4 的 drugHandler 尚未实现（状态 ready-for-dev）。本故事的 useWebSocket `DRUG_UPDATED` 监听器需要与 5.4 的广播结构完全匹配。使用上述接口作为约定，5.4 实现时必须遵守此结构。

#### 2. OperationLog 数据流方案（推荐：独立 composable）

```
useWebSocket 收到 drug:updated
  → 先读 oldValue = drugGridStore.gridData[key] ?? 0
  → drugGridStore.applyServerUpdate(targetIndex, drugKey, newValue, operatorUsername)
     （通过 Action 更新网格数据，兼容 5.5 的 isSyncing 锁 + syncBuffer 缓冲队列）
  → 计算 diff = newValue - oldValue
  → 如果 diff === 0 → return（拦截无效更新，防止幽灵日志）
  → useOperationLog().addLog(entry)（添加操作日志）
  → window.log.info(...)（写入本地文件）
```

**推荐创建 `useOperationLog.ts` composable**：
- 集中管理日志状态（logs 数组、addLog 方法）
- ControlBar/OperationLog 通过 composable 访问
- useWebSocket 通过 composable 添加日志
- 避免复杂的 ref 链或 provide/inject

```typescript
// packages/client/src/renderer/src/features/drug-grid/useOperationLog.ts
import { ref } from 'vue'

export interface OperationLogEntry {
  timestamp: Date
  username: string
  targetName: string
  drugName: string
  delta: 1 | -1
}

const MAX_LOGS = 5
const logs = ref<OperationLogEntry[]>([])

export function useOperationLog() {
  function addLog(entry: OperationLogEntry) {
    logs.value.push(entry)
    if (logs.value.length > MAX_LOGS) {
      logs.value = logs.value.slice(-MAX_LOGS)
    }
  }

  function clearLogs() {
    logs.value = []
  }

  return { logs, addLog, clearLogs }
}
```

**设计理由**：logs 定义在模块顶层（单例模式），所有调用 `useOperationLog()` 的组件共享同一份数据。简单、无需 Pinia、无需 provide/inject。

#### 3. 目标名和药品名的解析

`drug:updated` 广播只包含 `targetIndex`（数字）和 `drugKey`（字符串），OperationLog 需要显示可读的目标名和药品名。

```typescript
// 在 useWebSocket 的 DRUG_UPDATED handler 中解析：
const roomStore = useRoomStore()
const configStore = useConfigStore()

// 目标名：优先 roomStore.targetNames，fallback configStore
const targetName = roomStore.targetNames[payload.targetIndex]
  || configStore.currentTemplate.targets[payload.targetIndex]
  || `目标${payload.targetIndex + 1}`

// 药品名：从 activeDrugColumns 查找
const drugConfig = configStore.activeDrugColumns.find(d => d.key === payload.drugKey)
const drugName = drugConfig?.name || payload.drugKey
```

#### 4. ControlBar 完整实现

```vue
<!-- ControlBar.vue -->
<script setup lang="ts">
import { useRoomStore } from '@/stores/room'
import { useToast } from '@/shared/composables/useToast'
import OperationLog from './OperationLog.vue'

const roomStore = useRoomStore()
const toast = useToast()

function handleNewRound() {
  // Epic 6 实现真实功能，当前占位
  toast.info('功能即将上线')
}
</script>

<template>
  <footer data-testid="control-bar" class="items-center justify-between px-3 bg-header text-secondary">
    <!-- 左侧：操作日志 -->
    <div class="flex-1 overflow-hidden mr-3">
      <OperationLog />
    </div>

    <!-- 右侧：开启新局按钮 -->
    <button
      v-if="roomStore.isCurrentUserHost"
      data-testid="new-round-btn"
      class="shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md
             hover:bg-danger/90 transition-colors"
      @click="handleNewRound"
    >
      开启新局
    </button>
    <button
      v-else
      disabled
      class="shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md opacity-50 cursor-not-allowed"
    >
      开启新局
    </button>
  </footer>
</template>
```

#### 5. OperationLog 组件实现

```vue
<!-- OperationLog.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useOperationLog } from './useOperationLog'

const { logs } = useOperationLog()

function formatTime(date: Date): string {
  return date.toTimeString().slice(0, 8) // HH:MM:SS
}

function formatDelta(delta: number): string {
  return delta > 0 ? '+1' : '-1'
}
</script>

<template>
  <div data-testid="operation-log" class="flex flex-col gap-0.5 overflow-y-auto max-h-full">
    <div
      v-for="(log, i) in logs"
      :key="i"
      class="text-[12px] leading-[1.4] text-[#8892a0] whitespace-nowrap truncate"
      data-testid="log-entry"
    >
      [{{ formatTime(log.timestamp) }}] {{ log.username }} 对 {{ log.targetName }} 记录 {{ log.drugName }}{{ formatDelta(log.delta) }}
    </div>
    <div v-if="logs.length === 0" class="text-[12px] text-[#4a5568]">
      暂无操作记录
    </div>
  </div>
</template>
```

#### 6. useWebSocket DRUG_UPDATED 监听新增

```typescript
// 在 connect() 函数中，与其他事件监听并列新增
import { useOperationLog } from '@/features/drug-grid/useOperationLog'

// ... 在 connect() 内部：

socket.value.on(
  SOCKET_EVENTS.DRUG_UPDATED,
  (data: { targetIndex: number; drugKey: string; newValue: number; operatorUsername: string; timestamp: number }) => {
    // 1. 🚨 先读旧值（必须在 applyServerUpdate 之前，否则 delta 计算失真）
    const gridKey = `${data.targetIndex}:${data.drugKey}`
    const oldValue = drugGridStore.gridData[gridKey] ?? 0

    // 2. 🚨 必须通过 Action 更新，绝对禁止直接修改 gridData！
    //    applyServerUpdate 内部封装了 5.5 的 isSyncing 锁 + syncBuffer 缓冲队列，
    //    直接赋值会穿透同步锁，导致断线重连期间数据错乱。
    drugGridStore.applyServerUpdate(
      data.targetIndex,
      data.drugKey,
      data.newValue,
      data.operatorUsername
    )

    // 3. 🚨 计算真实 diff，拦截无效更新（防止幽灵日志）
    //    场景：当前值已是 0，玩家误点 -1，服务端 HINCRBY 拦截后返回 newValue: 0，
    //    此时 diff === 0，不应产生任何操作日志
    const diff = data.newValue - oldValue
    if (diff === 0) return

    const delta: 1 | -1 = diff > 0 ? 1 : -1

    // 4. 解析可读名称
    const roomStore = useRoomStore()
    const configStore = useConfigStore()

    const targetName = roomStore.targetNames[data.targetIndex]
      || configStore.currentTemplate.targets[data.targetIndex]
      || `目标${data.targetIndex + 1}`

    const drugConfig = configStore.activeDrugColumns.find(d => d.key === data.drugKey)
    const drugName = drugConfig?.name || data.drugKey

    // 5. 添加操作日志
    const { addLog } = useOperationLog()
    addLog({
      timestamp: new Date(data.timestamp),
      username: data.operatorUsername,
      targetName,
      drugName,
      delta,
    })

    // 6. 写入本地日志文件（FR-309）
    if (window.log) {
      window.log.info(
        `[DRUG_OP] ${data.operatorUsername} ${delta > 0 ? '+1' : '-1'} target:${targetName} drug:${drugName}`
      )
    }
  },
)
```

**delta 计算策略（方案 B 安全实现 + 零值拦截）**：

1. **先读 oldValue** → 在 `applyServerUpdate` 覆写之前取快照
2. **通过 Action 更新** → 调用 `applyServerUpdate`，兼容 5.5 的断线重连锁
3. **计算 diff = newValue - oldValue** → 若 `diff === 0`（触底防跌穿场景）直接 return，不产生日志
4. **delta = diff > 0 ? 1 : -1** → 仅在真正发生数值变化时生成日志

**注意**：`applyServerUpdate` 是 Story 5.5 定义的 drugGridStore Action，封装了 `isSyncing` 锁和 `syncBuffer` 缓冲队列。若 5.5 尚未实现此 Action，dev agent 应先创建一个直通版本作为兼容桥：

```typescript
// drugGridStore 中的兼容桥（5.5 未实现前的过渡方案）
function applyServerUpdate(targetIndex: number, drugKey: string, newValue: number, _operatorUsername: string) {
  gridData.value[`${targetIndex}:${drugKey}`] = newValue
}
```

5.5 实现后会用 isSyncing 锁 + syncBuffer 增强此方法，本故事的调用代码无需改动。

#### 7. window.log 类型声明

preload 已暴露 `window.log`，类型声明文件 `electron-log.d.ts` 已存在。若 TS 编译器报错，确认 `tsconfig.json` 的 include 包含 preload 目录或添加全局声明：

```typescript
// env.d.ts 或已有的声明文件中补充
interface Window {
  log: {
    info: (...params: unknown[]) => void
    warn: (...params: unknown[]) => void
    error: (...params: unknown[]) => void
    debug: (...params: unknown[]) => void
    verbose: (...params: unknown[]) => void
  }
}
```

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `ControlBar.vue` | 已有占位（仅显示"控制栏"文字） | **改造**：嵌入 OperationLog + "开启新局"按钮 |
| `BattlePage.vue` | 已有三段布局，ControlBar 已 `hidden md:flex` | **无需修改** |
| `useWebSocket.ts` | 已有 connect/disconnect + 多事件监听 | **修改**：新增 DRUG_UPDATED 监听 |
| `drugGridStore` | 已有 gridData/rowTotal/colTotal/initGrid | **修改**：新增 `applyServerUpdate` Action（5.5 未实现前作为兼容桥；5.5 实现后增强为带 isSyncing 锁版本） |
| `roomStore` | 已有 targetNames/isCurrentUserHost（Story 5.6） | 直接使用 |
| `configStore` | 已有 activeDrugColumns + currentTemplate | 直接使用（药品名解析） |
| `useToast` | 已有全局 Toast | 直接使用（"功能即将上线"提示） |
| `SOCKET_EVENTS` | 已有 DRUG_UPDATED 常量 | 直接使用 |
| `window.log` | preload 已暴露 electron-log functions | 直接使用 |
| `electron-log` | 主进程已初始化 + 按天轮转配置 | **无需修改** |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **新建** | `packages/client/src/renderer/src/features/drug-grid/OperationLog.vue` | 操作日志滚动显示组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/useOperationLog.ts` | 操作日志状态管理 composable |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` | 嵌入 OperationLog + "开启新局"按钮 |
| **修改** | `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` | 新增 DRUG_UPDATED 监听 |
| **修改** | `packages/client/src/renderer/src/stores/drugGrid.ts` | 新增 `applyServerUpdate` Action（兼容桥） |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/OperationLog.test.ts` | OperationLog 测试 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/ControlBar.test.ts` | ControlBar 测试 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/useOperationLog.test.ts` | composable 测试 |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 从 drug:updated 直接取 delta 字段但 5.4 未提供 | **必须** — 用 `newValue - oldValue` 计算 diff，`diff === 0` 时直接 return 拦截幽灵日志 |
| window.log 在浏览器开发环境不存在 | **必须** — 加 `if (window.log)` 防护；Vitest 中 `vi.stubGlobal('log', { info: vi.fn(), ... })` 避免空指针 |
| 绕过 drugGridStore Action 直接修改 gridData | **绝对禁止** — 必须调用 `applyServerUpdate` Action，否则穿透 5.5 的 isSyncing 锁导致断线重连数据错乱 |
| 服务端触底防跌穿返回 newValue === oldValue === 0 | **必须** — diff === 0 拦截，不产生操作日志，不写本地文件 |
| OperationLog 无限增长撑爆内存 | **必须** — 硬编码 MAX_LOGS = 5，超出裁剪 |
| 紧凑模式下 ControlBar 仍渲染导致布局错乱 | **无需担心** — BattlePage 已用 `hidden md:flex` 控制，ControlBar 组件不需要自己处理显隐 |
| roomStore.targetNames 为空（5.6 未完成时） | **必须** — fallback 到 configStore.currentTemplate.targets，再 fallback 到 `目标N` |
| configStore.activeDrugColumns 中找不到 drugKey | **必须** — fallback 到 drugKey 原始值 |
| useOperationLog 在不同组件中创建多个实例导致数据不同步 | **必须** — logs ref 定义在模块顶层（单例模式），所有调用共享同一份 |
| "开启新局"按钮被非房主点击 | **必须** — 非房主 disabled 或不渲染 |
| 引入新依赖（UI 库等） | **禁止** — 使用 Vue 原生 + Tailwind 类名 |
| 修改 BattlePage.vue 布局 | **禁止** — 三段布局已完善，只改 ControlBar 内部 |
| 修改 drugGridStore 结构 | **禁止** — 直接用现有 gridData Record 结构 |
| DRUG_UPDATED 监听中遗漏 configStore 导入 | **必须** — 在 connect() 内部惰性获取 configStore |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**useOperationLog.test.ts 新建：**
1. `addLog` 正确添加日志条目到 logs 数组
2. 超过 5 条自动裁剪，保留最新 5 条
3. `clearLogs` 清空所有日志
4. 多次调用 `useOperationLog()` 返回同一份 logs（单例验证）

**OperationLog.test.ts 新建：**
1. 初始渲染显示"暂无操作记录"
2. 通过 useOperationLog().addLog 添加日志后显示正确格式
3. 时间格式化为 HH:MM:SS
4. 日志条目包含正确的 data-testid

**ControlBar.test.ts 新建：**
1. 渲染包含 OperationLog 组件
2. 渲染"开启新局"按钮
3. 房主模式：按钮可点击，点击后 Toast 提示"功能即将上线"
4. 非房主模式：按钮 disabled

**测试文件位置：**
- `packages/client/src/renderer/src/features/drug-grid/useOperationLog.test.ts`
- `packages/client/src/renderer/src/features/drug-grid/OperationLog.test.ts`
- `packages/client/src/renderer/src/features/drug-grid/ControlBar.test.ts`

**测试执行目录：** 从 `packages/client` 执行

**Mock 策略：**
```typescript
// Mock roomStore
vi.mock('@/stores/room', () => ({
  useRoomStore: () => ({
    isCurrentUserHost: true, // 或 false
    targetNames: ['一速', '二速', '物理', '法系', '化生'],
    roomId: 'test-room',
  }),
}))

// Mock useToast
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    info: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
  }),
}))

// 🚨 必须 mock window.log，防止 JSDOM 环境下 Electron IPC 空指针崩溃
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
| **5.1** Tailwind 设计令牌 | **依赖** | 5.1 定义了 bg-header、text-secondary、bg-danger 等 Tailwind 类名。ControlBar 已使用这些类名 |
| **5.2** 网格渲染 | **依赖** | 5.2 实现了 DrugGrid、GridCell、drugGridStore。本故事的 OperationLog 展示的数据来源于 drug:updated 事件 |
| **5.3** 网格交互动效 | **独立** | 5.3 处理 GridCell 的 +1/-1 交互和动效。本故事处理操作日志显示和本地文件写入 |
| **5.4** 实时同步引擎 | **强关联** | 5.4 创建 drugHandler 并广播 drug:updated。本故事监听该事件。5.4 尚未实现，双方需遵循约定的 payload 结构 |
| **5.5** 断线重连快照 | **集成点** | 5.5 重连时 drugGridStore 全量替换。本故事的 OperationLog 应在 drug:cleared（重连快照恢复后的清零重置）时调用 clearLogs |
| **5.6** 房主修改称呼 | **依赖** | 5.6 实现了 roomStore.targetNames 和 isCurrentUserHost。本故事直接使用 |
| **5.8** 无障碍支持 | **集成点** | 5.8 要求 OperationLog 容器设置 `aria-live="polite"`。本故事可提前加上 |
| **6.1** 开启新局 | **集成点** | 6.1 实现"开启新局"真实功能。本故事仅渲染按钮外观 + 占位 Toast |

### 上一故事关键经验（来自 5.6 Dev Notes）

- 测试需从对应 package 目录执行（vitest.config.ts 路径定位）
- socket.data.userId 和 socket.data.username 由 socketAuth 中间件绑定
- roomStore 的 isCurrentUserHost computed 已就位
- 使用 Vue 原生 + Tailwind 类名，禁止引入外部 UI 库
- co-located 测试文件（与源文件同目录）
- 组件命名 PascalCase.vue，TS 文件 camelCase.ts

### Project Structure Notes

- ControlBar.vue 已存在于 `features/drug-grid/` 目录 — 改造，不新建
- OperationLog.vue 新建在 `features/drug-grid/` 目录（与 GridCell/GridHeader 同级）
- useOperationLog.ts 新建在 `features/drug-grid/` 目录（与组件同目录，非 shared/composables，因为它专属于 drug-grid 功能模块）
- 测试文件 co-located 在同目录
- BattlePage.vue 不需要修改
- 修改 drugGridStore（stores/drugGrid.ts）新增 `applyServerUpdate` Action
- 服务端不需要任何修改

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 5.7: 操作日志、控制栏与本地日志文件 — 完整 AC 定义]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-308 界面保留最近 5 条操作滚动日志]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-309 客户端后台按天生成本地 .log 文件]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR7 ControlBar.vue 底部控制栏 64px 高]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR22 OperationLog 嵌入 ControlBar 最近 5 条记录]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR2 紧凑模式隐藏日志/统计/控制栏]
- [Source: _bmad-output/planning-artifacts/epics.md # Story 5.4 drug:updated 广播载荷定义]
- [Source: _bmad-output/planning-artifacts/architecture.md # Socket.io 事件命名规范]
- [Source: _bmad-output/planning-artifacts/architecture.md # 日志策略 electron-log]
- [Source: _bmad-output/planning-artifacts/architecture.md # Pinia Store 隔离策略]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # 操作日志 12px #8892a0 灰底精简]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # 按钮层级体系 Primary 破坏性 #f44336]
- [Source: packages/client/src/renderer/src/features/drug-grid/ControlBar.vue # 当前占位实现]
- [Source: packages/client/src/renderer/src/features/drug-grid/BattlePage.vue # 三段布局 hidden md:flex]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts # 事件监听模式]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts # gridData Record 结构]
- [Source: packages/client/src/renderer/src/stores/room.ts # roomStore 现有结构]
- [Source: packages/client/src/renderer/src/stores/config.ts # activeDrugColumns 药品字典]
- [Source: packages/client/src/preload/index.ts # window.log 暴露 electron-log functions]
- [Source: packages/client/src/main/index.ts # electron-log 初始化 + 按天轮转]
- [Source: packages/client/src/preload/electron-log.d.ts # 类型声明]
- [Source: packages/shared/src/constants/socketEvents.ts # DRUG_UPDATED 事件常量]
- [Source: _bmad-output/implementation-artifacts/5-6-host-edit-target-names-and-realtime-sync.md # roomStore.isCurrentUserHost]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无调试问题。

### Completion Notes List

- ✅ Task 1: 创建 `OperationLog.vue` 组件，12px #8892a0 样式，HH:MM:SS 格式化，最多 5 条自动淘汰
- ✅ Task 2: 改造 `ControlBar.vue`，左侧嵌入 OperationLog，右侧红色"开启新局"按钮（房主可点击→Toast，非房主 disabled）
- ✅ Task 3: 增强 `useWebSocket.ts` DRUG_UPDATED handler：先读 oldValue → applyServerUpdate → diff 幽灵日志拦截 → 解析名称 → addLog → window.log
- ✅ Task 4: 本地日志文件写入已集成在 Task 3 中，格式 `[DRUG_OP] username +1/-1 target:name drug:name`，带 `if (window.log)` 防护
- ✅ Task 5: `OperationLogEntry` 接口定义在 `useOperationLog.ts` 中（timestamp, username, targetName, drugName, delta）
- ✅ Task 6: 采用独立 composable `useOperationLog()` 单例模式管理日志状态，无需 Pinia/provide-inject
- ✅ Task 7: 3 个测试文件共 14 个测试用例全部通过；全量回归 24 文件 277 测试 0 失败
- 架构决策：logs ref 定义在模块顶层实现单例共享，useWebSocket 内惰性获取 configStore 避免循环依赖

### File List

- **新建** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/useOperationLog.ts` — 操作日志 composable + OperationLogEntry 类型
- **新建** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/OperationLog.vue` — 操作日志滚动显示组件
- **改造** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` — 嵌入 OperationLog + "开启新局"按钮
- **修改** `drug-tracker/packages/client/src/renderer/src/shared/composables/useWebSocket.ts` — 增强 DRUG_UPDATED handler（日志+本地文件）
- **新建** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/useOperationLog.test.ts` — composable 测试 (4 cases)
- **新建** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/OperationLog.test.ts` — OperationLog 组件测试 (5 cases)
- **新建** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/ControlBar.test.ts` — ControlBar 组件测试 (5 cases)

### Change Log

- 2026-03-20: Story 5-7 全部实现 — 操作日志组件、ControlBar 改造、DRUG_UPDATED 增强、本地日志写入、14 个测试用例
