# Story 6.1: 开启新局与全房间数据归零

Status: review

## Story

As a 房主,
I want 一键清空当前房间的所有记药数据开始新的一局,
So that 每局 PK 结束后可以快速重置，无需退出房间重建。

## Acceptance Criteria (AC)

### AC1: 房主点击"开启新局"弹出防误触确认弹窗
```
Given 当前用户是房主，ControlBar 底部显示红色"开启新局"按钮
When 房主点击"开启新局"
Then 弹出 ConfirmDialog（复用 useConfirmDialog）：
  - title: "开启新局"
  - message: "确认清空所有记药数据？此操作不可撤销。"
  - confirmText: "确认清空"
  - confirmVariant: "danger"（红色确认按钮）
And 取消则关闭弹窗，不做任何操作
```

### AC2: 确认后客户端发送 round:reset 命令
```
Given 房主在确认弹窗中点击"确认清空"
When 客户端发送 socket.emit(SOCKET_EVENTS.ROUND_RESET, { roomId })
Then 按钮进入 loading 状态（防止重复点击）
And 等待服务端响应（drug:cleared 或 error:room）
```

### AC3: 服务端验证房主身份并执行数据清零
```
Given 服务端收到 round:reset 事件
When 验证操作者为房主
Then 服务端执行 HGETALL room:{roomId}:grid 获取当前快照
And 从 meta 中提取 targetNames（fallback DEFAULT_TARGET_NAMES）
And 将快照通过 round:snapshot 事件发送给房间所有成员，载荷包含 { gridData, targetNames }（用于 Story 6.2 本地归档）
And 执行 DEL room:{roomId}:grid 清空网格数据
And 刷新 EXPIRE room:{roomId}:meta 7200
And 广播 drug:cleared 给房间所有成员
```

### AC4: 客户端收到 drug:cleared 后全面重置 UI
```
Given 客户端收到 drug:cleared 广播
When drugGridStore 处理清零
Then drugGridStore.initGrid() 清空 gridData 和 cellAnimations
And useOperationLog().clearLogs() 清空操作日志
And Toast 提示"新局已开始"
And "开启新局"按钮恢复可点击状态
```

### AC5: 非房主无法操作
```
Given 非房主用户
When 查看"开启新局"按钮
Then 按钮 disabled 状态 + opacity 0.5（Story 5.7 已实现，本故事无需修改）
```

### AC6: 服务端权限拦截
```
Given 非房主通过非法手段发送 round:reset
When 服务端校验 isHost
Then 返回 error:room { code: NOT_HOST, message: '非房主无权操作' }
And 不执行任何数据清除
```

## Tasks / Subtasks

- [x] Task 1: socketEvents.ts 新增 ROUND_SNAPSHOT 常量 (AC: #3)
  - [x] 1.1 在 `packages/shared/src/constants/socketEvents.ts` 服务端→客户端通知区域新增 `ROUND_SNAPSHOT: 'round:snapshot'`

- [x] Task 2: 服务端 ROUND_RESET handler (AC: #3, #6)
  - [x] 2.1 在 `roomHandler.ts` 新增 `ROUND_RESET` 事件监听
  - [x] 2.2 校验 roomId 参数合法性
  - [x] 2.3 HGETALL 获取 meta，解析 members，校验 socket.data.userId 对应的成员 isHost
  - [x] 2.4 非房主 → emit error:room { code: ErrorCode.NOT_HOST }
  - [x] 2.5 HGETALL room:{roomId}:grid 获取清零前快照
  - [x] 2.6 从 meta.targetNames 提取目标名称（fallback DEFAULT_TARGET_NAMES）
  - [x] 2.7 io.to(roomId).emit(ROUND_SNAPSHOT, { gridData: snapshot, targetNames }) 广播快照
  - [x] 2.8 pipeline: DEL room:{roomId}:grid + EXPIRE room:{roomId}:meta 7200
  - [x] 2.9 io.to(roomId).emit(DRUG_CLEARED, {}) 广播清零通知
  - [x] 2.10 logger.info 记录操作日志

- [x] Task 3: 改造 ControlBar.vue handleNewRound (AC: #1, #2)
  - [x] 3.1 导入 useConfirmDialog、useWebSocket、SOCKET_EVENTS
  - [x] 3.2 新增 isResetting ref 控制按钮 loading 状态
  - [x] 3.3 handleNewRound 改为 async：先 await confirm() 防误触
  - [x] 3.4 确认后 socket.emit(SOCKET_EVENTS.ROUND_RESET, { roomId: roomStore.roomId })
  - [x] 3.5 按钮加 :disabled="isResetting" 防重复点击
  - [x] 3.6 isResetting 在 drug:cleared 回调中恢复 false（通过 provide/事件/watch）

- [x] Task 4: 增强 drugGridStore.initGrid() 阻断跨回合幽灵重放 (AC: #4)
  - [x] 4.1 在 initGrid() 中新增 `syncBuffer.value = []` 和 `isSyncing.value = false`
  - [x] 4.2 确保新局重置时彻底清理断线重连缓冲，防止旧回合数据在 applySnapshot 时被重放

- [x] Task 5: useWebSocket.ts 新增 DRUG_CLEARED 监听 (AC: #4)
  - [x] 5.1 在 connect() 中新增 DRUG_CLEARED 事件监听
  - [x] 5.2 调用 drugGridStore.initGrid() 清空网格（已含 syncBuffer/isSyncing 清理）
  - [x] 5.3 调用 useOperationLog().clearLogs() 清空日志
  - [x] 5.4 toast.success('新局已开始')
  - [x] 5.5 写入本地日志 window.log.info('[ROUND_RESET] 新局已开始')

- [x] Task 6: useWebSocket.ts 新增 ROUND_SNAPSHOT 监听（占位）(AC: #3)
  - [x] 6.1 监听 ROUND_SNAPSHOT 事件，载荷类型 { gridData: Record<string, string>; targetNames: string[] }
  - [x] 6.2 当前仅 window.log.info('[ROUND_SNAPSHOT] received') 记录日志
  - [x] 6.3 留注释说明 Story 6.2 将在此处实现 SQLite 归档逻辑

- [x] Task 7: 编写测试
  - [x] 7.1 服务端 roundReset handler 测试（验证房主校验、Redis DEL、广播、快照含 targetNames）
  - [x] 7.2 ControlBar.vue 测试更新（ConfirmDialog 交互 + socket emit）
  - [x] 7.3 useWebSocket DRUG_CLEARED handler 测试（initGrid + clearLogs + toast）
  - [x] 7.4 drugGridStore.initGrid() 测试（验证同时清空 syncBuffer 和 isSyncing）

## Dev Notes

### 前置依赖与已实现基础

**服务端已实现可直接复用：**
- **roomHandler.ts**: 已有 ROOM_REJOIN、MEMBER_KICK、ROOM_LEAVE、TARGET_UPDATE handler，提供了标准的房主校验模式和 Redis WATCH/MULTI 模板
- **drugHandler.ts**: 已有 DRUG_INCREMENT handler，展示了 gridKey (`room:${roomId}:grid`) 和 field 格式 (`${targetIndex}:${drugKey}`)
- **socket/index.ts**: `registerRoomHandler(socket)` 已注册，新 handler 加在 roomHandler.ts 内即可，无需修改 index.ts
- **ErrorCode.NOT_HOST**: 已定义，直接使用
- **SOCKET_EVENTS**: `ROUND_RESET` 和 `DRUG_CLEARED` 已定义，只需新增 `ROUND_SNAPSHOT`

**客户端已实现可直接复用：**
- **ControlBar.vue**: "开启新局"按钮已存在（Story 5.7），当前 handleNewRound 为 `toast.info('功能即将上线')` 占位 → 本故事替换为真实逻辑
- **ConfirmDialog + useConfirmDialog**: 已实现 Promise-based 确认弹窗（UX-DR16），MemberSidebar 踢人功能已使用过，API: `const confirmed = await confirm({ title, message, confirmText, confirmVariant: 'danger' })`
- **drugGridStore.initGrid()**: 已实现，清空 gridData 和 cellAnimations → 本故事需增强：同时清空 syncBuffer 和 isSyncing，防止跨回合幽灵重放
- **useOperationLog().clearLogs()**: 已实现，清空操作日志 → 直接调用即可
- **useWebSocket.ts**: 已有多个事件监听模板，新增 DRUG_CLEARED/ROUND_SNAPSHOT 监听即可
- **useToast**: 全局 Toast 组件，直接使用
- **roomStore.roomId**: 当前房间 ID，emit 时使用
- **roomStore.isCurrentUserHost**: 房主判断 computed，已在 ControlBar 中使用

### 关键架构决策

#### 1. ROUND_RESET handler 放在 roomHandler.ts 内

新局重置是房间生命周期管理的一部分，与 ROOM_LEAVE（房间解散）、MEMBER_KICK（踢人）属于同一领域。无需创建新的 handler 文件。

```typescript
// roomHandler.ts 新增，与其他 socket.on 并列
socket.on(SOCKET_EVENTS.ROUND_RESET, async (data: { roomId: string }) => {
  // 实现逻辑见 Task 2
})
```

#### 2. 服务端 ROUND_RESET 完整实现

```typescript
// 在 registerRoomHandler 函数内新增
socket.on(SOCKET_EVENTS.ROUND_RESET, async (data: { roomId: string }) => {
  const userId = socket.data.userId as number
  const { roomId } = data

  if (!roomId || typeof roomId !== 'string') {
    socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '参数缺失' })
    return
  }

  try {
    const metaKey = `room:${roomId}:meta`
    const gridKey = `room:${roomId}:grid`

    // 1. 读取房间 meta 并校验房主身份
    const meta = await redisClient.hgetall(metaKey)
    if (!meta || !meta.members) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
      return
    }

    const members: RoomMemberEntry[] = JSON.parse(meta.members)
    const operator = members.find((m) => m.userId === userId)
    if (!operator?.isHost) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, {
        code: ErrorCode.NOT_HOST,
        message: '非房主无权操作',
      })
      return
    }

    // 2. HGETALL 获取清零前快照（Story 6.2 归档用）
    const snapshot = await redisClient.hgetall(gridKey)

    // 3. 提取目标名称（归档时必须携带，否则 6.2 复盘时无法还原"目标 0"是谁）
    const targetNames: string[] = meta.targetNames
      ? JSON.parse(meta.targetNames)
      : [...DEFAULT_TARGET_NAMES]

    // 4. 广播快照给所有成员（先于 DEL，确保客户端拿到数据）
    const io = getIO()
    io.to(roomId).emit(SOCKET_EVENTS.ROUND_SNAPSHOT, {
      gridData: snapshot || {},
      targetNames,
    })

    // 4. DEL 清空网格 + 刷新 meta TTL
    const pipeline = redisClient.pipeline()
    pipeline.del(gridKey)
    pipeline.expire(metaKey, ROOM_TTL_SECONDS)
    await pipeline.exec()

    // 5. 广播 drug:cleared 通知所有客户端重置 UI
    io.to(roomId).emit(SOCKET_EVENTS.DRUG_CLEARED, {})

    logger.info('房主开启新局', {
      roomId,
      userId,
      username: socket.data.username,
      snapshotFieldCount: Object.keys(snapshot || {}).length,
    })
  } catch (error) {
    logger.error('[roomHandler] round:reset error:', error)
    socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '开启新局失败，请重试' })
  }
})
```

**设计要点：**
- **不使用 WATCH/MULTI** — 与 MEMBER_KICK 不同，ROUND_RESET 不涉及 Read-Modify-Write 竞争（不修改 members 数组）。DEL 是幂等操作，即使并发也不会产生不一致
- **先广播 ROUND_SNAPSHOT 再 DEL** — 确保时序正确：客户端先收到快照（6.2 归档），再收到 drug:cleared（UI 重置）
- **ROUND_SNAPSHOT 携带 targetNames** — 归档时必须知道"目标 0"是谁（可能被房主改为"狮驼"等），否则三个月后复盘变成致盲文件
- **pipeline 合并 DEL + EXPIRE** — 减少网络往返

#### 2.5. drugGridStore.initGrid() 增强（阻断跨回合幽灵重放）

```typescript
// drugGridStore.ts — 增强 initGrid
function initGrid(): void {
  gridData.value = {}
  cellAnimations.value = {}
  // 🚨 致命防御：彻底阻断跨回合的数据重放
  // 场景：玩家断线重连中（isSyncing=true），房主开启新局，
  //       DRUG_CLEARED 触发 initGrid 清空 gridData，
  //       但 syncBuffer 中残留旧回合数据，applySnapshot 时被重放为幽灵数据
  syncBuffer.value = []
  isSyncing.value = false
}
```

#### 3. ControlBar.vue 改造后完整实现

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useRoomStore } from '@/stores/room'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import OperationLog from './OperationLog.vue'

const roomStore = useRoomStore()
const { confirm } = useConfirmDialog()
const { socket } = useWebSocket()
const isResetting = ref(false)

async function handleNewRound() {
  const confirmed = await confirm({
    title: '开启新局',
    message: '确认清空所有记药数据？此操作不可撤销。',
    confirmText: '确认清空',
    confirmVariant: 'danger',
  })

  if (!confirmed) return

  isResetting.value = true
  socket.value?.emit(SOCKET_EVENTS.ROUND_RESET, { roomId: roomStore.roomId })

  // isResetting 会在 useWebSocket 的 DRUG_CLEARED handler 中通过事件机制恢复
  // 兜底：5 秒超时自动恢复，防止服务端异常时按钮永久锁死
  setTimeout(() => {
    isResetting.value = false
  }, 5000)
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
      :disabled="isResetting"
      class="shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md
             hover:bg-danger/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      @click="handleNewRound"
    >
      {{ isResetting ? '重置中...' : '开启新局' }}
    </button>
    <button
      v-else
      data-testid="new-round-btn"
      disabled
      class="shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md opacity-50 cursor-not-allowed"
    >
      开启新局
    </button>
  </footer>
</template>
```

**isResetting 恢复策略：**
- **主路径**：useWebSocket 收到 DRUG_CLEARED → 通过 provide/inject 或全局事件恢复 isResetting
- **推荐方案**：将 isResetting 提升到一个简单的模块级 ref（类似 useOperationLog 的单例模式），useWebSocket 的 DRUG_CLEARED handler 直接导入并设为 false
- **兜底**：5 秒 setTimeout 防止服务端异常时按钮永久锁死

```typescript
// packages/client/src/renderer/src/features/drug-grid/useRoundReset.ts
import { ref } from 'vue'

const isResetting = ref(false)

export function useRoundReset() {
  function startReset() { isResetting.value = true }
  function endReset() { isResetting.value = false }
  return { isResetting, startReset, endReset }
}
```

ControlBar 和 useWebSocket 都通过 `useRoundReset()` 访问同一份 isResetting 状态。

#### 4. useWebSocket.ts DRUG_CLEARED 监听

```typescript
// 在 connect() 函数中，与其他事件监听并列新增
import { useRoundReset } from '@/features/drug-grid/useRoundReset'

// Story 6.1: 新局重置 — 全面清零
socket.value.on(SOCKET_EVENTS.DRUG_CLEARED, () => {
  // 1. 清空网格数据
  drugGridStore.initGrid()

  // 2. 清空操作日志
  const { clearLogs } = useOperationLog()
  clearLogs()

  // 3. 恢复按钮状态
  const { endReset } = useRoundReset()
  endReset()

  // 4. Toast 提示
  toast.success('新局已开始')

  // 5. 本地日志
  if (window.log) {
    window.log.info('[ROUND_RESET] 新局已开始')
  }
})

// Story 6.1: 清零前快照（Story 6.2 将在此实现 SQLite 归档）
socket.value.on(SOCKET_EVENTS.ROUND_SNAPSHOT, (payload: { gridData: Record<string, string>; targetNames: string[] }) => {
  // TODO: Story 6.2 — 通过 IPC 发送到 Electron 主进程写入 SQLite
  //       payload 已携带 targetNames，归档时可还原"目标 0 = 一速"等映射
  if (window.log) {
    window.log.info(`[ROUND_SNAPSHOT] received, fields: ${Object.keys(payload.gridData).length}, targets: ${payload.targetNames.join(',')}`)
  }
})
```

#### 5. socketEvents.ts 变更

```typescript
// 服务端 → 客户端（Notifications）区域新增：
ROUND_SNAPSHOT: 'round:snapshot',
```

仅新增一行，`ROUND_RESET` 和 `DRUG_CLEARED` 已存在。

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `ControlBar.vue` | 已有"开启新局"占位按钮 | **改造**：替换 toast 占位为 ConfirmDialog + socket.emit |
| `useConfirmDialog.ts` | 已实现 Promise-based 弹窗 | 直接使用（已在 MemberSidebar 踢人中验证） |
| `ConfirmDialog.vue` | 已实现（App.vue 中已全局挂载） | 直接使用 |
| `useWebSocket.ts` | 已有多事件监听 | **修改**：新增 DRUG_CLEARED + ROUND_SNAPSHOT 监听 |
| `drugGridStore` | 已有 initGrid() | **修改**：增强 initGrid() 同时清空 syncBuffer 和 isSyncing（阻断跨回合幽灵重放） |
| `useOperationLog` | 已有 clearLogs() | 直接调用（清空操作日志） |
| `roomHandler.ts` | 已有房主校验模式 | **修改**：新增 ROUND_RESET handler |
| `socketEvents.ts` | ROUND_RESET/DRUG_CLEARED 已定义 | **修改**：仅新增 ROUND_SNAPSHOT |
| `socket/index.ts` | registerRoomHandler 已注册 | **无需修改**（handler 在 roomHandler.ts 内新增） |
| `useToast` | 已有 success 方法 | 直接使用 |
| `roomStore` | 已有 roomId/isCurrentUserHost | 直接使用 |
| `ErrorCode` | 已有 NOT_HOST | 直接使用 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/shared/src/constants/socketEvents.ts` | 新增 ROUND_SNAPSHOT 常量 |
| **修改** | `packages/server/src/socket/handlers/roomHandler.ts` | 新增 ROUND_RESET handler（房主校验 + HGETALL 快照含 targetNames + DEL 清零 + 广播） |
| **修改** | `packages/client/src/renderer/src/stores/drugGrid.ts` | 增强 initGrid() 同时清空 syncBuffer/isSyncing（阻断跨回合幽灵重放） |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/useRoundReset.ts` | isResetting 状态共享 composable |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` | handleNewRound 替换为 ConfirmDialog + socket.emit + loading 状态 |
| **修改** | `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` | 新增 DRUG_CLEARED + ROUND_SNAPSHOT 监听 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/useRoundReset.test.ts` | composable 测试 |
| **更新** | `packages/client/src/renderer/src/features/drug-grid/ControlBar.test.ts` | 更新测试：ConfirmDialog 交互 + socket.emit |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 非房主绕过 UI 直接发送 round:reset | **必须** — 服务端校验 socket.data.userId 对应 members 中 isHost，非房主返回 NOT_HOST |
| 快速双击"开启新局"导致重复清零 | **必须** — isResetting ref 锁定按钮 + ConfirmDialog 内部并发拦截（已有 `if (isOpen.value) return Promise.resolve(false)`） |
| 服务端异常导致 isResetting 永久锁死 | **必须** — 5 秒 setTimeout 兜底恢复 + DRUG_CLEARED/ERROR_ROOM 回调恢复 |
| DEL 和广播之间服务端崩溃导致客户端未收到 drug:cleared | **可接受** — DEL 是幂等操作，客户端下次操作时服务端返回 newValue 会自动修正；或重连触发 ROOM_REJOIN 快照恢复空网格 |
| ROUND_SNAPSHOT 在 DRUG_CLEARED 之后到达导致 6.2 归档数据为空 | **必须** — 服务端先 emit ROUND_SNAPSHOT 再 DEL 再 emit DRUG_CLEARED，保证时序 |
| drugGridStore.initGrid() 未清空 syncBuffer 导致跨回合幽灵重放 | **必须** — 增强 initGrid() 同时清空 `syncBuffer = []` 和 `isSyncing = false`。场景：玩家断线重连中（isSyncing=true）房主开新局，旧回合 syncBuffer 数据在 applySnapshot 时被重放 |
| 异步穿插脏写：DRUG_UPDATED 在 DRUG_CLEARED 之后到达 | **已知竞态，可接受** — drugHandler 的 HINCRBY 在 DEL 之前执行但广播在 DEL 之后（Node.js 事件循环 await 让出），导致客户端先收到 DRUG_CLEARED（清零）再收到旧回合 DRUG_UPDATED（脏写）。此竞态窗口极窄（<1ms），且脏数据为临时性——下一次 DRUG_UPDATED 或 ROOM_REJOIN 会自动修正。彻底修复需在 DRUG_UPDATED payload 中引入 round counter（跨 Story 5.4 范围），暂不实现 |
| useOperationLog 单例 clearLogs 影响其他实例 | **预期行为** — 单例模式下 clearLogs 清空所有共享日志，正是新局重置的期望效果 |
| 直接修改 drugGridStore.gridData = {} 绕过 initGrid | **禁止** — 必须调用 initGrid()，它同时清空 cellAnimations，避免残留动效状态 |
| 引入新依赖 | **禁止** — 全部使用已有组件：ConfirmDialog、useToast、Socket.io |
| 修改 drugGridStore 结构（gridData/cellAnimations 之外的新 state） | **禁止** — 仅增强 initGrid() 方法体，不新增 state 或 action |
| 修改 BattlePage.vue 布局 | **禁止** — 不涉及布局变更 |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**useRoundReset.test.ts 新建：**
1. startReset 将 isResetting 设为 true
2. endReset 将 isResetting 设为 false
3. 多次调用 useRoundReset() 返回同一份 isResetting（单例验证）

**ControlBar.test.ts 更新：**
1. 房主点击按钮 → 调用 useConfirmDialog.confirm（验证传参 title/message/confirmVariant）
2. confirm 返回 true → socket.emit 被调用，参数为 `(ROUND_RESET, { roomId })`
3. confirm 返回 false → socket.emit 未被调用
4. emit 后按钮显示"重置中..."且 disabled
5. 非房主按钮仍然 disabled（保持原有测试）

**服务端 roundReset 测试（在现有 roomHandler 测试文件中新增）：**
1. 非房主发送 round:reset → 收到 error:room { code: NOT_HOST }
2. 房间不存在 → 收到 error:room { message: '房间不存在' }
3. 房主发送 → HGETALL 获取快照 → emit ROUND_SNAPSHOT → DEL grid → emit DRUG_CLEARED
4. 快照为空（从未记药）→ 正常执行，ROUND_SNAPSHOT.gridData = {}

**测试文件位置：**
- `packages/client/src/renderer/src/features/drug-grid/useRoundReset.test.ts`
- `packages/client/src/renderer/src/features/drug-grid/ControlBar.test.ts`（更新）
- 服务端测试跟随现有测试目录结构

**测试执行目录：**
- 客户端：从 `packages/client` 执行
- 服务端：从 `packages/server` 执行

**Mock 策略：**

```typescript
// ControlBar.test.ts Mock

// Mock useConfirmDialog
const mockConfirm = vi.fn()
vi.mock('@/shared/composables/useConfirmDialog', () => ({
  useConfirmDialog: () => ({
    isOpen: ref(false),
    options: ref({}),
    confirm: mockConfirm,
    handleConfirm: vi.fn(),
    handleCancel: vi.fn(),
  }),
}))

// Mock useWebSocket
const mockSocket = { emit: vi.fn() }
vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    socket: ref(mockSocket),
    isConnected: ref(true),
    latency: ref(0),
    connectionStatus: ref('connected'),
    connect: vi.fn(),
    disconnect: vi.fn(),
  }),
}))

// Mock roomStore
vi.mock('@/stores/room', () => ({
  useRoomStore: () => ({
    isCurrentUserHost: true,
    roomId: 'test-room-123',
    targetNames: ['一速', '二速', '物理', '法系', '化生'],
  }),
}))

// Mock useRoundReset
vi.mock('./useRoundReset', () => {
  const isResetting = ref(false)
  return {
    useRoundReset: () => ({
      isResetting,
      startReset: () => { isResetting.value = true },
      endReset: () => { isResetting.value = false },
    }),
  }
})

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
| **5.7** 操作日志与控制栏 | **依赖** | 5.7 实现了 ControlBar 占位按钮、OperationLog 组件、useOperationLog。本故事替换占位为真实功能 |
| **5.5** 断线重连快照 | **集成点** | 5.5 的 isSyncing/syncBuffer 机制在新局重置时必须被清理。增强 initGrid() 同时清空 syncBuffer 和 isSyncing，防止跨回合幽灵重放 |
| **5.4** 实时同步引擎 | **独立** | 5.4 的 drug:increment/drug:updated 流程不变。DEL grid 后新的 HINCRBY 从 0 开始 |
| **6.2** SQLite 历史归档 | **集成点** | 6.2 将监听 ROUND_SNAPSHOT 事件并通过 IPC 写入 SQLite。本故事仅发送快照 + 客户端 log 占位 |
| **3.6** 成员管理与踢人 | **复用模式** | 3.6 的 useConfirmDialog 踢人弹窗验证了 ConfirmDialog 组件可靠性 |

### 上一故事关键经验（来自 5.7 Dev Notes）

- 测试需从对应 package 目录执行（vitest.config.ts 路径定位）
- useOperationLog 使用模块顶层 ref 实现单例 — useRoundReset 应采用相同模式
- 使用 Vue 原生 + Tailwind 类名，禁止引入外部 UI 库
- co-located 测试文件（与源文件同目录）
- drugGridStore 的 Action 不可绕过 — initGrid() 是安全的全量清零方法，本故事增强为同时清空 syncBuffer/isSyncing
- 组件命名 PascalCase.vue，TS 文件 camelCase.ts
- `if (window.log)` 防护 — 非 Electron 环境下不崩溃

### Project Structure Notes

- ControlBar.vue 已存在于 `features/drug-grid/` — 改造，不新建
- useRoundReset.ts 新建在 `features/drug-grid/` 目录（与 useOperationLog.ts 同级，专属 drug-grid 功能模块）
- ROUND_RESET handler 加在 roomHandler.ts 内 — 不新建 handler 文件
- socketEvents.ts 仅新增一行 ROUND_SNAPSHOT — ROUND_RESET 和 DRUG_CLEARED 已存在
- socket/index.ts 无需修改
- BattlePage.vue 无需修改
- drugGridStore 需修改 initGrid()（增强同步锁清理）

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 6.1: 开启新局与全房间数据归零 — 完整 AC 定义]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-501 底部常驻"开启新局"按钮，仅房主可操作]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR7 ControlBar.vue 底部控制栏 64px 高]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR16 确认弹窗复用]
- [Source: packages/shared/src/constants/socketEvents.ts # ROUND_RESET/DRUG_CLEARED 已定义]
- [Source: packages/server/src/socket/handlers/roomHandler.ts # 房主校验模式（MEMBER_KICK handler）]
- [Source: packages/server/src/socket/handlers/drugHandler.ts # gridKey 格式 room:{roomId}:grid]
- [Source: packages/client/src/renderer/src/features/drug-grid/ControlBar.vue # 当前占位实现]
- [Source: packages/client/src/renderer/src/shared/composables/useConfirmDialog.ts # Promise-based 确认弹窗 API]
- [Source: packages/client/src/renderer/src/shared/components/ConfirmDialog.vue # 弹窗 UI 组件]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts # initGrid() 方法]
- [Source: packages/client/src/renderer/src/features/drug-grid/useOperationLog.ts # clearLogs() 方法]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts # 事件监听模式]
- [Source: packages/client/src/renderer/src/stores/room.ts # roomStore.roomId / isCurrentUserHost]
- [Source: packages/shared/src/constants/errorCodes.ts # ErrorCode.NOT_HOST]
- [Source: packages/server/src/socket/index.ts # handler 注册入口]
- [Source: _bmad-output/implementation-artifacts/5-7-operation-log-control-bar-and-local-log-file.md # 上一故事经验]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- 服务端 integration.test.ts 因本地未启动 Redis 服务超时失败，属于环境依赖问题，与本故事代码变更无关

### Completion Notes List

- Task 1: socketEvents.ts 新增 ROUND_SNAPSHOT 常量，位于服务端→客户端通知区域
- Task 2: roomHandler.ts 新增 ROUND_RESET handler — 完整实现房主校验、HGETALL 快照（含 targetNames）、pipeline DEL+EXPIRE、广播 ROUND_SNAPSHOT 和 DRUG_CLEARED
- Task 3: ControlBar.vue 从 toast 占位改造为 ConfirmDialog + socket.emit + isResetting loading 状态 + 5秒超时兜底
- Task 3 补充: 创建 useRoundReset.ts composable（模块级 ref 单例模式，与 useOperationLog 一致）
- Task 4: drugGridStore.initGrid() 增强，同时清空 syncBuffer 和 isSyncing，阻断跨回合幽灵重放
- Task 5: useWebSocket.ts 新增 DRUG_CLEARED 监听 — initGrid + clearLogs + endReset + toast.success
- Task 6: useWebSocket.ts 新增 ROUND_SNAPSHOT 监听占位 — 仅 window.log.info 记录，留 TODO 注释给 Story 6.2
- Task 7: 全部测试通过 — 服务端 8 个新测试（roundReset handler），客户端 useRoundReset 3 个测试，ControlBar 9 个测试（含新增），drugGrid.test.ts 新增 2 个 initGrid 测试，useWebSocket.test.ts 新增 3 个测试（DRUG_CLEARED + ROUND_SNAPSHOT）
- 决策：isResetting 状态通过 useRoundReset composable 共享（ControlBar 和 useWebSocket 的 DRUG_CLEARED handler），采用模块顶层 ref 单例模式

### Change Log

- 2026-03-22: Story 6-1 全部任务完成，状态更新为 review

### File List

- `drug-tracker/packages/shared/src/constants/socketEvents.ts` — 修改：新增 ROUND_SNAPSHOT 常量
- `drug-tracker/packages/server/src/socket/handlers/roomHandler.ts` — 修改：新增 ROUND_RESET handler
- `drug-tracker/packages/server/src/socket/handlers/roomHandler.roundReset.test.ts` — 新建：8 个测试
- `drug-tracker/packages/client/src/renderer/src/stores/drugGrid.ts` — 修改：增强 initGrid() 清空 syncBuffer/isSyncing
- `drug-tracker/packages/client/src/renderer/src/stores/drugGrid.test.ts` — 修改：新增 2 个 initGrid 测试
- `drug-tracker/packages/client/src/renderer/src/features/drug-grid/useRoundReset.ts` — 新建：isResetting 状态共享 composable
- `drug-tracker/packages/client/src/renderer/src/features/drug-grid/useRoundReset.test.ts` — 新建：3 个测试
- `drug-tracker/packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` — 改造：ConfirmDialog + socket.emit + loading
- `drug-tracker/packages/client/src/renderer/src/features/drug-grid/ControlBar.test.ts` — 重写：9 个测试覆盖新逻辑
- `drug-tracker/packages/client/src/renderer/src/shared/composables/useWebSocket.ts` — 修改：新增 DRUG_CLEARED + ROUND_SNAPSHOT 监听
- `drug-tracker/packages/client/src/renderer/src/shared/composables/useWebSocket.test.ts` — 修改：新增 3 个测试
