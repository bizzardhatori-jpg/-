# Story 5.5: 断线遮罩与快照恢复

Status: review

## Story

As a 房间内的玩家,
I want 断线时被保护不会误操作，重连后数据自动恢复到最新状态,
So that 网络波动不会导致我的面板数据错乱或丢失。

## Acceptance Criteria (AC)

### AC1: 断线遮罩显示
```
Given WebSocket 连接突然断开
When 客户端检测到 disconnect 事件
Then NetworkOverlay.vue（UX-DR8）以 80ms 渐入覆盖整个战斗面板
And 遮罩为半透明暗色，显示"网络断开，正在重连..."文字 + loading 动画
And 禁止所有 +1/-1 操作（GridCell 进入 disabled 状态）
```

### AC2: 重连后发送 room:rejoin
```
Given 断线重连成功（useWebSocket 自动重连策略触发，Socket.io 内建机制）
When Socket 重新连接并通过 socketAuth 认证
Then 客户端立即发送 room:rejoin（含 roomId）重新加入 Socket Room
And 在发送 room:rejoin 到成功接收快照期间，客户端设置 isSyncing = true 锁
And 在 isSyncing = true 期间，收到的任何 drug:updated 广播暂存至缓冲队列，不直接写入 Store
```

### AC3: 服务端处理 room:rejoin 并返回快照
```
Given 服务端收到 room:rejoin 事件
When 验证用户身份和房间归属
Then 将 socket 重新加入 Socket.io Room
And 执行 HGETALL room:{roomId}:grid 获取完整网格数据
And 刷新 grid + meta 双 TTL
And 通过 room:rejoined 事件将完整数据快照返回给客户端
```

### AC4: 客户端接收快照并恢复
```
Given 客户端收到 room:rejoined 快照
When drugGrid Store 处理快照
Then 以快照数据全量替换本地 Store
And 重放 syncBuffer 中缓冲的 drug:updated（用绝对值 newValue 覆写，天然幂等无重复计数风险）
And 释放 isSyncing 锁，清空缓冲队列（确保数据 100% 一致，FR-402）
And NetworkOverlay.vue 以 350ms 渐隐消失
And 所有格子恢复可操作状态
And StatusBar 指示灯恢复绿色
```

### AC5: prefers-reduced-motion 降级
```
Given 用户开启了 prefers-reduced-motion
When 遮罩显示/消失
Then 无渐入渐出动画，即时显示/隐藏
```

### AC6: 服务端 room:rejoin 校验与错误处理
```
Given 客户端发送 room:rejoin 但房间已不存在（过期/解散）
When 服务端校验 room:{roomId}:meta
Then 向客户端 emit error:room { message: '房间已不存在' }

Given 客户端发送 room:rejoin 但用户不在该房间的成员列表中
When 服务端校验 members
Then 向客户端 emit error:room { message: '您不在该房间中' }
```

## Tasks / Subtasks

- [x] Task 1: 新增共享类型和 Socket 事件常量 (AC: #2, #3)
  - [x] 1.1 在 `packages/shared/src/constants/socketEvents.ts` 新增 `ROOM_REJOIN: 'room:rejoin'`（客户端→服务端）
  - [x] 1.2 在 `packages/shared/src/constants/socketEvents.ts` 新增 `ROOM_REJOINED: 'room:rejoined'`（服务端→客户端）
  - [x] 1.3 在 `packages/shared/src/types/drug.ts` 新增 `GridSnapshotPayload` 接口：`{ gridData: Record<string, string> }`
  - [x] 1.4 在 `packages/shared/src/index.ts` 导出新类型

- [x] Task 2: 服务端 room:rejoin 处理器 (AC: #3, #6)
  - [x] 2.1 在 `packages/server/src/socket/handlers/roomHandler.ts` 新增 `ROOM_REJOIN` 事件监听
  - [x] 2.2 从 socket.data 提取 userId/username（零信任）
  - [x] 2.3 校验 room:{roomId}:meta 存在性
  - [x] 2.4 校验 members JSON 中包含当前用户
  - [x] 2.5 调用 `socket.join(roomId)` 重新加入 Socket.io Room
  - [x] 2.6 执行 `HGETALL room:{roomId}:grid` 获取完整快照
  - [x] 2.7 Pipeline 刷新 grid + meta 双 TTL（ROOM_TTL_SECONDS = 7200）
  - [x] 2.8 向该 socket emit `ROOM_REJOINED` 返回快照
  - [x] 2.9 错误处理：房间不存在 → emit ERROR_ROOM；用户不在成员中 → emit ERROR_ROOM

- [x] Task 3: 扩展 drugGrid Store — 快照恢复与同步锁 (AC: #2, #4)
  - [x] 3.1 新增 `isSyncing: ref<boolean>(false)` 同步锁标志
  - [x] 3.2 新增 `syncBuffer: ref<DrugUpdatedPayload[]>([])` 缓冲队列
  - [x] 3.3 新增 `startSync()` action：设置 isSyncing = true，清空 syncBuffer
  - [x] 3.4 新增 `applySnapshot(rawData: Record<string, string>)` action：将 HGETALL 返回的字符串值解析为数字，全量替换 gridData，然后**重放 syncBuffer**（逐条用绝对值 newValue 覆写 gridData 对应键），最后释放 isSyncing 锁并清空 syncBuffer
  - [x] 3.5 修改现有 `applyServerUpdate()`：若 isSyncing === true 则将 payload 推入 syncBuffer 而非直接更新 gridData

- [x] Task 4: 扩展 useWebSocket — 重连后 rejoin + 快照恢复流程 (AC: #2, #4)
  - [x] 4.1 在 `connect` 事件回调中判断是否为重连（检查 roomStore.roomId 是否存在）
  - [x] 4.2 若为重连：调用 drugGridStore.startSync() 开启同步锁
  - [x] 4.3 若为重连：emit ROOM_REJOIN { roomId }
  - [x] 4.4 新增 ROOM_REJOINED 事件监听：调用 drugGridStore.applySnapshot(payload.gridData)
  - [x] 4.5 新增 ERROR_ROOM 监听逻辑：若 rejoin 失败（房间不存在），**必须先调用 `drugGridStore.isSyncing = false` + `drugGridStore.syncBuffer = []`（或 `$reset()`）解除同步锁**，再清空 room/drugGrid Store 并导航至 /lobby，防止 isSyncing 死锁污染下一局

- [x] Task 5: 创建 NetworkOverlay.vue 组件 (AC: #1, #4, #5)
  - [x] 5.1 新建 `packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.vue`
  - [x] 5.2 通过 useWebSocket 的 connectionStatus 驱动显隐（'reconnecting' → 显示，'connected' → 隐藏）
  - [x] 5.3 结合 drugGridStore.isSyncing 控制：connected 但 isSyncing 时仍显示遮罩（文字改为"正在同步数据..."）
  - [x] 5.4 实现 80ms 渐入 / 350ms 渐隐的 CSS transition
  - [x] 5.5 半透明暗色背景（rgba(0,0,0,0.7)）+ 居中文字 + LoadingSpinner 动画
  - [x] 5.6 prefers-reduced-motion 降级：无动画过渡，即时显示/隐藏
  - [x] 5.7 position: absolute inset-0 + z-50 覆盖整个面板

- [x] Task 6: 集成 NetworkOverlay 到 BattlePage.vue (AC: #1)
  - [x] 6.1 在 BattlePage.vue 中导入并放置 NetworkOverlay 组件（在 grid 容器内层，absolute 定位覆盖）
  - [x] 6.2 确保遮罩 z-index 高于 grid 的 sticky header (z-20) 和 sticky columns (z-10)

- [x] Task 7: GridCell disabled 状态联动 (AC: #1)
  - [x] 7.1 通过 useWebSocket 的 connectionStatus 或 drugGridStore.isSyncing 控制 GridCell 的 disabled 状态
  - [x] 7.2 在 GridCell.vue 的 click handler 中增加 disabled 判断：if (disabled) return
  - [x] 7.3 确认 disabled 时的视觉效果已在 5.3 中实现（pointer-events-none + opacity-50）

- [x] Task 8: 编写服务端测试 (AC: #3, #6)
  - [x] 8.1 正常 rejoin → 验证 socket.join + HGETALL 调用 + ROOM_REJOINED emit 带 gridData
  - [x] 8.2 房间不存在 → 验证 emit ERROR_ROOM + 不调用 socket.join
  - [x] 8.3 用户不在成员列表 → 验证 emit ERROR_ROOM
  - [x] 8.4 Redis 异常 → 验证 catch + emit ERROR_ROOM + logger.error
  - [x] 8.5 TTL 刷新 → 验证 pipeline.expire(gridKey, 7200) 和 pipeline.expire(metaKey, 7200)

- [x] Task 9: 编写客户端测试 (AC: #1-#5)
  - [x] 9.1 drugGrid store 测试：applySnapshot 全量替换 gridData；applySnapshot 后重放 syncBuffer（newValue 覆写）；startSync 设置锁；applyServerUpdate 在 isSyncing=true 时缓冲
  - [x] 9.2 drugGrid store 竞态测试：startSync → applyServerUpdate(缓冲) → applySnapshot → 验证 buffer 中的 newValue 已覆写快照中的旧值
  - [x] 9.3 NetworkOverlay.vue 测试：connectionStatus='reconnecting' → 显示遮罩；isSyncing=false + connected → 隐藏遮罩
  - [x] 9.4 useWebSocket 重连流程测试：重连时 emit ROOM_REJOIN + startSync；收到 ROOM_REJOINED → applySnapshot
  - [x] 9.5 useWebSocket 死锁防护测试：rejoin 失败收到 ERROR_ROOM → 验证 isSyncing 被释放 + syncBuffer 被清空 + Store 被 reset

## Dev Notes

### 前置依赖

本故事为**客户端 + 服务端双端实现**。

已实现并可复用：
- **Story 3.5**: useWebSocket 自动重连框架（Socket.io 内建 auto-reconnect）、connectionStatus ref（'connected' | 'disconnected' | 'reconnecting'）
- **Story 5.3**: GridCell.vue disabled 状态（pointer-events-none + opacity-50）、cellAnimations 动效系统
- **Story 5.4**: drugHandler 服务端处理器、Redis grid 数据格式（`room:{roomId}:grid`，field 格式 `${targetIndex}:${drugKey}`）
- **共享包**: SOCKET_EVENTS 常量、DrugUpdatedPayload 类型、ROOM_TTL_SECONDS = 7200
- **socketAuth 中间件**: socket.data.userId / socket.data.username 已绑定
- **roomHandler.ts**: HGETALL + WATCH/MULTI 的 Redis 操作模式、成员校验模式

### 关键架构决策

#### 1. room:rejoin 完整数据流

```
客户端 disconnect 事件
  → connectionStatus = 'reconnecting'
  → NetworkOverlay 80ms 渐入，GridCell disabled
  → Socket.io 自动重连（内建机制，exponential backoff）
  → socketAuth 中间件重新认证（动态 auth callback 取最新 token）
  → connect 事件触发
  → 检查 roomStore.roomId 存在 → 判定为"重连"
  → drugGridStore.startSync()（isSyncing=true，清空 buffer）
  → socket.emit(ROOM_REJOIN, { roomId })
  → 服务端校验 meta + 成员 → socket.join(roomId)
  → HGETALL room:{roomId}:grid → 返回快照
  → socket.emit(ROOM_REJOINED, { gridData })
  → 客户端 drugGridStore.applySnapshot(gridData)
  → isSyncing=false，syncBuffer 清空
  → NetworkOverlay 350ms 渐隐
  → GridCell 恢复可操作
```

#### 2. HGETALL 返回值到 gridData 的直接映射

Redis HGETALL 返回 `Record<string, string>`，field 格式为 `${targetIndex}:${drugKey}`（如 `"0:dajin": "3"`）。

**与客户端 gridData 格式完全一致**（Story 5.4 有意设计）。applySnapshot 只需将 string 值 parseInt 为 number，然后重放 buffer：

```typescript
function applySnapshot(rawData: Record<string, string>) {
  // 1. 解析快照 — HGETALL 值全是 string
  const parsed: Record<string, number> = {}
  for (const [key, val] of Object.entries(rawData)) {
    parsed[key] = parseInt(val, 10) || 0
  }
  gridData.value = parsed

  // 2. 重放缓冲队列 — newValue 是绝对值，天然幂等
  syncBuffer.value.forEach((update) => {
    gridData.value[`${update.targetIndex}:${update.drugKey}`] = update.newValue
  })

  // 3. 释放锁与队列
  isSyncing.value = false
  syncBuffer.value = []
}
```

#### 3. isSyncing 缓冲策略（含竞态修复）

问题：rejoin → HGETALL 期间若有 drug:updated 广播到达，直接写入 Store 后会被快照全量覆盖导致丢失。

**竞态场景推演（socket.join 与 HGETALL 之间的时间窗口）：**
1. 服务端先 `socket.join(roomId)` — 客户端开始收到该房间的广播
2. 队友此时点击 +1 → 服务端 HINCRBY → 广播 `drug:updated { newValue: 6 }`
3. 客户端收到广播，推入 syncBuffer
4. 服务端的 HGETALL 执行完毕，快照中该字段可能仍为旧值 5（HGETALL 读取时间点在 HINCRBY 之前）
5. 客户端收到快照 { ... "0:dajin": "5" }

**如果丢弃 buffer：** 客户端停留在 5，真实服务端是 6 — **数据永久丢失！**

**解决方案 — 利用 newValue 绝对值的天然幂等性重放 buffer：**
- `startSync()` 设置 `isSyncing = true`
- `applyServerUpdate` 检查 isSyncing，若 true 则 push 到 syncBuffer（存 `{ targetIndex, drugKey, newValue, operatorUsername }`）
- `applySnapshot` 先用快照全量替换 gridData，然后**逐条重放 syncBuffer 中的 newValue**
- 由于 `drug:updated` 广播的是**绝对值 newValue 而非增量 delta**，重放操作是 `gridData[key] = newValue`，天然幂等：
  - 若 buffer 条目晚于快照 → 用更新的值覆盖旧快照 (**正确**)
  - 若 buffer 条目早于快照且快照已包含 → 用相同值覆盖 (**幂等无副作用**)
- 重放完毕后释放 isSyncing 锁，清空 syncBuffer

#### 4. 重连判定逻辑

在 useWebSocket 的 `connect` 回调中判断是否为重连：

```typescript
socket.value.on('connect', () => {
  isConnected.value = true
  connectionStatus.value = 'connected'
  startPingInterval()

  // 重连判定：如果 roomStore.roomId 存在，说明用户断线前在房间中
  const roomStore = useRoomStore()
  if (roomStore.roomId) {
    // 这是重连，需要 rejoin
    const drugGridStore = useDrugGridStore()
    drugGridStore.startSync()
    socket.value!.emit(SOCKET_EVENTS.ROOM_REJOIN, { roomId: roomStore.roomId })
  }
})
```

**无需额外 flag 判断首次连接 vs 重连**：首次连接时 roomStore.roomId 为空（尚未加入房间），只有断线重连时 roomId 才非空。

#### 5. NetworkOverlay 显隐逻辑

```typescript
// NetworkOverlay.vue
const { connectionStatus } = useWebSocket()
const drugGridStore = useDrugGridStore()

const isVisible = computed(() =>
  connectionStatus.value === 'reconnecting' ||
  connectionStatus.value === 'disconnected' ||
  drugGridStore.isSyncing
)

const overlayText = computed(() => {
  if (connectionStatus.value === 'reconnecting') return '网络断开，正在重连...'
  if (connectionStatus.value === 'disconnected') return '网络已断开'
  if (drugGridStore.isSyncing) return '正在同步数据...'
  return ''
})
```

#### 6. 服务端 room:rejoin 不需要 WATCH/MULTI

HGETALL 是读操作，不涉及并发写冲突。只有 TTL 刷新需要 pipeline，无需 WATCH/MULTI/EXEC 事务模式。

#### 7. room:rejoin 放在 roomHandler 中

跟随现有模式：room 相关的 socket 事件都在 roomHandler.ts 中处理。rejoin 是 room 生命周期操作，不是 drug 操作。

#### 8. GridCell disabled 状态传递

BattlePage.vue 通过 provide/inject 或 prop 向下传递 disabled 状态。但最简方案：GridCell 直接读取 useWebSocket 的 connectionStatus 或 drugGridStore.isSyncing：

```typescript
// GridCell.vue 内部（已有 drugGridStore 依赖）
const isDisabled = computed(() =>
  connectionStatus.value !== 'connected' || drugGridStore.isSyncing
)
```

已在 Story 5.3 中预留 disabled 状态视觉处理（pointer-events-none + opacity-50）。

### 实现参考代码

#### room:rejoin 服务端处理（roomHandler.ts 中新增）

```typescript
// 在 registerRoomHandler 中新增
socket.on(
  SOCKET_EVENTS.ROOM_REJOIN,
  async (data: { roomId: string }) => {
    try {
      const { roomId } = data
      const userId = socket.data.userId as number

      // 1. 校验房间存在
      const metaKey = `room:${roomId}:meta`
      const gridKey = `room:${roomId}:grid`
      const meta = await redisClient.hgetall(metaKey)
      if (!meta || !meta.members) {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间已不存在' })
        return
      }

      // 2. 校验用户在成员列表中
      const members: RoomMemberEntry[] = JSON.parse(meta.members)
      const isMember = members.some((m) => m.userId === userId)
      if (!isMember) {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '您不在该房间中' })
        return
      }

      // 3. 重新加入 Socket.io Room
      socket.join(roomId)

      // 4. HGETALL 获取快照 + 刷新 TTL
      const gridData = await redisClient.hgetall(gridKey)
      const pipeline = redisClient.pipeline()
      pipeline.expire(gridKey, ROOM_TTL_SECONDS)
      pipeline.expire(metaKey, ROOM_TTL_SECONDS)
      await pipeline.exec()

      // 5. 返回快照
      socket.emit(SOCKET_EVENTS.ROOM_REJOINED, { gridData: gridData || {} })
    } catch (error) {
      logger.error('[roomHandler] room:rejoin error:', error)
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '重新加入房间失败' })
    }
  },
)
```

#### applySnapshot（drugGrid.ts Store 新增）

```typescript
// drugGrid.ts 新增
const isSyncing = ref(false)
const syncBuffer = ref<Array<{ targetIndex: number; drugKey: string; newValue: number; operatorUsername: string }>>([])

function startSync() {
  isSyncing.value = true
  syncBuffer.value = []
}

function applySnapshot(rawData: Record<string, string>) {
  const parsed: Record<string, number> = {}
  for (const [key, val] of Object.entries(rawData)) {
    parsed[key] = parseInt(val, 10) || 0
  }
  gridData.value = parsed

  // 重放缓冲队列 — newValue 是绝对值，天然幂等
  syncBuffer.value.forEach((update) => {
    gridData.value[`${update.targetIndex}:${update.drugKey}`] = update.newValue
  })

  isSyncing.value = false
  syncBuffer.value = []
}

// 修改现有 applyServerUpdate
function applyServerUpdate(targetIndex: number, drugKey: string, newValue: number, operatorUsername: string) {
  if (isSyncing.value) {
    syncBuffer.value.push({ targetIndex, drugKey, newValue, operatorUsername })
    return
  }
  // ...原有逻辑不变
}
```

#### NetworkOverlay.vue

```vue
<template>
  <Transition name="overlay">
    <div
      v-if="isVisible"
      class="absolute inset-0 z-50 flex flex-col items-center justify-center
             bg-black/70 motion-safe:transition-opacity"
    >
      <LoadingSpinner class="mb-4" />
      <p class="text-lg text-white/90">{{ overlayText }}</p>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useDrugGridStore } from '@/stores/drugGrid'
import LoadingSpinner from '@/shared/components/LoadingSpinner.vue'

const { connectionStatus } = useWebSocket()
const drugGridStore = useDrugGridStore()

const isVisible = computed(() =>
  connectionStatus.value === 'reconnecting' ||
  connectionStatus.value === 'disconnected' ||
  drugGridStore.isSyncing,
)

const overlayText = computed(() => {
  if (connectionStatus.value !== 'connected') return '网络断开，正在重连...'
  if (drugGridStore.isSyncing) return '正在同步数据...'
  return ''
})
</script>

<style scoped>
.overlay-enter-active {
  transition: opacity 80ms ease-in;
}
.overlay-leave-active {
  transition: opacity 350ms ease-out;
}
.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .overlay-enter-active,
  .overlay-leave-active {
    transition: none;
  }
}
</style>
```

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `useWebSocket.ts` | 已有 connect/disconnect/reconnecting 状态管理 | **修改**：connect 回调中添加 rejoin 逻辑 + ROOM_REJOINED 监听 |
| `drugGrid.ts` Store | 已有 gridData/applyServerUpdate/cellAnimations | **修改**：新增 isSyncing/syncBuffer/startSync/applySnapshot；修改 applyServerUpdate 增加 sync 判断 |
| `roomHandler.ts` | 已有 MEMBER_KICK/ROOM_LEAVE handler | **修改**：新增 ROOM_REJOIN handler |
| `socketEvents.ts` | 已有 ROOM_JOIN/ROOM_JOINED 等 | **修改**：新增 ROOM_REJOIN / ROOM_REJOINED |
| `drug.ts` (shared types) | 已有 DrugIncrementPayload/DrugUpdatedPayload | **修改**：新增 GridSnapshotPayload |
| `shared/index.ts` | 已有类型导出 | **修改**：新增导出 GridSnapshotPayload |
| `connectionStatus` ref | useWebSocket 已暴露 | 直接使用 |
| `LoadingSpinner.vue` | shared/components/ 已有 | 直接使用 |
| `redisClient` | config/redis.ts 已初始化 | 直接使用 hgetall/pipeline |
| `socketAuth.ts` | socket.data 已绑定 | 直接使用 |
| `ROOM_TTL_SECONDS` | shared/limits.ts = 7200 | 直接导入 |
| `logger` | server config/logger.ts | 直接使用 |
| `RoomMemberEntry` | roomHandler.ts 内部接口 | 直接使用 |
| `GridCell.vue` | 5.3 已实现 disabled 状态视觉 | **修改**：click handler 中添加 disabled 判断 |
| `BattlePage.vue` | 已有三段布局 | **修改**：添加 NetworkOverlay 组件 |
| `StatusBar.vue` | 3.5 已实现连接指示灯 | 已由 connectionStatus 驱动，不需修改 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/shared/src/constants/socketEvents.ts` | 新增 ROOM_REJOIN / ROOM_REJOINED 常量 |
| **修改** | `packages/shared/src/types/drug.ts` | 新增 GridSnapshotPayload 接口 |
| **修改** | `packages/shared/src/index.ts` | 导出 GridSnapshotPayload |
| **修改** | `packages/server/src/socket/handlers/roomHandler.ts` | 新增 ROOM_REJOIN 事件处理逻辑 |
| **修改** | `packages/client/src/renderer/src/stores/drugGrid.ts` | 新增 isSyncing/syncBuffer/startSync/applySnapshot；修改 applyServerUpdate |
| **修改** | `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` | connect 回调增加 rejoin 逻辑 + ROOM_REJOINED 监听 |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/GridCell.vue` | click handler 增加 disabled 判断 |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/BattlePage.vue` | 添加 NetworkOverlay 组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.vue` | 断线遮罩组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.test.ts` | 遮罩组件测试 |
| **新建** | `packages/server/src/socket/handlers/roomHandler.rejoin.test.ts` | 服务端 rejoin 测试 |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 重连后不发 room:rejoin 导致 Socket.io Room 未加入，后续广播收不到 | **必须** — connect 回调中检查 roomStore.roomId 存在则 emit ROOM_REJOIN |
| 重连期间 drug:updated 直接写入 Store 被快照覆盖丢失 | **必须** — isSyncing 锁 + syncBuffer 缓冲，applySnapshot 后**重放 buffer**（newValue 绝对值天然幂等） |
| applySnapshot 后丢弃 buffer 导致 join→HGETALL 窗口期的更新丢失 | **绝对禁止丢弃** — 必须重放 syncBuffer，因为 socket.join 先于 HGETALL，窗口期内的广播可能比快照更新 |
| HGETALL 返回 string 值直接赋给 gridData（类型 number） | **必须 parseInt** — Redis HGETALL 值全是 string，需 parseInt 转换 |
| 服务端 rejoin 不校验成员直接返回快照 | **必须校验** — 验证 meta.members 包含 userId，防止非法访问 |
| 服务端 rejoin 忘记 socket.join(roomId) | **必须调用** — 否则后续广播收不到 |
| 服务端 rejoin 从客户端 payload 取 userId | **绝对禁止** — 从 socket.data.userId 获取 |
| 使用 WATCH/MULTI 事务处理只读 HGETALL | **不需要** — HGETALL 是只读操作，无并发冲突 |
| NetworkOverlay z-index 低于 grid sticky 元素 | **z-50** — sticky header z-20、sticky column z-10，遮罩 z-50 确保覆盖 |
| connect 回调中首次连接也触发 rejoin | **不会** — 首次连接时 roomStore.roomId 为空，不满足条件 |
| 遮罩消失后 isSyncing 仍为 true 导致永久锁定 | **必须** — applySnapshot 中释放 isSyncing；增加超时保护（5s 后强制释放） |
| rejoin 失败（房间解散/被踢）但 isSyncing 未释放 → 进入新房间后面板死锁 | **必须** — ERROR_ROOM 处理中先释放 isSyncing + 清空 syncBuffer，再清 Store 跳转 /lobby。Pinia Store 是 SPA 常驻内存，不释放锁会污染下一局 |
| 创建新文件放错目录 | NetworkOverlay.vue 放在 `features/drug-grid/` 与战斗面板组件同目录 |
| 引入新依赖（UI 库等） | **禁止** — 使用 Vue 原生 + Tailwind |
| 修改现有 drugHandler.ts | **禁止** — 本故事只修改 roomHandler.ts |
| 修改 gridData 键格式 | **禁止** — 保持 `${targetIndex}:${drugKey}` |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**服务端测试 — roomHandler.rejoin.test.ts 新建：**

1. **正常 rejoin**：
   - Mock hgetall(metaKey) 返回含 members 的有效 meta
   - Mock hgetall(gridKey) 返回 `{ '0:dajin': '3', '1:jiuzhuan': '5' }`
   - 验证 socket.join(roomId) 被调用
   - 验证 emit(ROOM_REJOINED, { gridData: {...} }) payload 结构正确
   - 验证 pipeline.expire 对 gridKey 和 metaKey 各调用一次

2. **房间不存在**：
   - Mock hgetall(metaKey) 返回空对象
   - 验证 emit ERROR_ROOM + socket.join 未调用

3. **用户不在成员列表**：
   - Mock hgetall(metaKey) 返回 members 不含当前 userId
   - 验证 emit ERROR_ROOM + socket.join 未调用

4. **Redis 异常**：
   - Mock hgetall 抛出 Error
   - 验证 emit ERROR_ROOM + logger.error

5. **空 grid（新房间/已清零）**：
   - Mock hgetall(gridKey) 返回空对象 {}
   - 验证 emit(ROOM_REJOINED, { gridData: {} })

**Mock 策略（服务端）：**
```typescript
// Mock redisClient
const mockHgetall = vi.fn()
const mockPipelineExpire = vi.fn()
const mockPipelineExec = vi.fn().mockResolvedValue([])
vi.mock('../../config/redis', () => ({
  redisClient: {
    hgetall: mockHgetall,
    pipeline: () => ({
      expire: mockPipelineExpire,
      exec: mockPipelineExec,
    }),
  },
}))

const mockSocket = {
  data: { userId: 1, username: 'testUser' },
  on: vi.fn(),
  emit: vi.fn(),
  join: vi.fn(),
}
```

**客户端测试：**

1. **drugGrid.test.ts 新增用例**：
   - `startSync()` 设置 isSyncing=true 并清空 syncBuffer
   - `applySnapshot({ '0:dajin': '3' })` 正确替换 gridData 为 `{ '0:dajin': 3 }`
   - `applySnapshot` 后 isSyncing=false、syncBuffer=[]
   - `applyServerUpdate` 在 isSyncing=true 时推入 syncBuffer 而非更新 gridData
   - `applyServerUpdate` 在 isSyncing=false 时正常更新 gridData
   - **竞态重放测试**：startSync → applyServerUpdate({ targetIndex:0, drugKey:'dajin', newValue:6 }) → applySnapshot({ '0:dajin': '5' }) → 验证最终 gridData['0:dajin'] === 6（buffer 中的 newValue 覆写了快照旧值）
   - **幂等重放测试**：startSync → applyServerUpdate(newValue:5) → applySnapshot({ '0:dajin': '5' }) → 验证最终值仍为 5（重播相同值无副作用）

2. **NetworkOverlay.test.ts 新建**：
   - connectionStatus='reconnecting' → 遮罩可见，文字含"网络断开"
   - connectionStatus='connected' + isSyncing=true → 遮罩可见，文字含"正在同步"
   - connectionStatus='connected' + isSyncing=false → 遮罩不可见
   - prefers-reduced-motion 降级验证（CSS 类检查）

3. **useWebSocket 测试补充**：
   - 模拟 connect 事件 + roomStore.roomId 非空 → 验证 startSync() 调用 + ROOM_REJOIN emit
   - 模拟 ROOM_REJOINED 事件 → 验证 applySnapshot 调用
   - 模拟 connect 事件 + roomStore.roomId 为空 → 验证不触发 rejoin
   - **死锁防护测试**：模拟 rejoin 失败收到 ERROR_ROOM → 验证 isSyncing=false + syncBuffer=[] + Store 被清空 + 导航至 /lobby

**测试文件位置：**
- `packages/server/src/socket/handlers/roomHandler.rejoin.test.ts`（新建）
- `packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.test.ts`（新建）
- `packages/client/src/renderer/src/stores/drugGrid.test.ts`（更新）

**测试执行目录：**
- 服务端测试从 `packages/server` 执行
- 客户端测试从 `packages/client` 执行

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **5.3** 网格交互与动效 | **依赖** | 5.3 实现 GridCell disabled 状态 + cellAnimations + applyServerUpdate。本故事扩展 applyServerUpdate 增加 sync 判断 |
| **5.4** 实时同步引擎 | **依赖** | 5.4 实现 Redis grid 数据写入。本故事读取同一数据结构（HGETALL）。field 格式必须一致 |
| **5.6** 称呼修改与同步 | **独立并行** | 5.6 的 target:update 不影响 grid 数据。但 meta 中的称呼信息可能需要在 rejoin 时也同步（本故事暂不处理 meta 称呼，留给 5.6 自行处理） |
| **5.7** 操作日志 | **独立** | 5.7 消费 drug:updated 广播写日志。isSyncing 期间的缓冲不影响日志（日志只记录实际操作，不记录快照恢复） |
| **3.5** 网络状态指示 | **复用** | 3.5 已实现 StatusBar 连接指示灯，由 connectionStatus 驱动，本故事无需修改 |
| **6.1** 开启新局 | **后续** | 6.1 的 round:reset 会清零 grid，不影响本故事的 rejoin 快照逻辑 |

### 上一故事关键经验（来自 5.4 Dev Notes）

- **测试需从对应 package 目录执行**（vitest.config.ts 路径定位）
- 当前全局 **188 测试通过**（截至 5.2 完成时），本故事不能引入回归
- `socket.data.userId` 和 `socket.data.username` 由 socketAuth 中间件绑定，可直接信任
- roomHandler 的 WATCH/MULTI/EXEC + retry 模式适用于并发写；本故事 rejoin 是读操作不需要此模式
- Redis pipeline 模式用于合并多个命令减少网络往返

### Project Structure Notes

- 服务端修改在 `packages/server/src/` 下
- 客户端修改在 `packages/client/src/renderer/src/` 下
- Socket handler 在 `socket/handlers/` 目录
- 组件在 `features/drug-grid/` 目录
- Store 在 `stores/` 目录
- Composable 在 `shared/composables/` 目录
- 共享类型在 `packages/shared/src/types/` 目录
- 共享常量在 `packages/shared/src/constants/` 目录
- 测试文件与源文件同目录（co-located）
- Handler 导出函数命名：`registerXxxHandler(socket, io)`
- 组件命名 PascalCase.vue，TS 文件 camelCase.ts

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Epic 5 Story 5.5 — 完整 AC 定义]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-402 客户端断线后自动重连 + 快照恢复]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-02 断线重连后数据 100% 一致]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR8 NetworkOverlay 断线遮罩规格]
- [Source: _bmad-output/implementation-artifacts/5-4-realtime-sync-engine-server-hincrby-broadcast.md # Redis field 格式无 target 前缀]
- [Source: _bmad-output/implementation-artifacts/5-4-realtime-sync-engine-server-hincrby-broadcast.md # drugHandler 模式参考]
- [Source: _bmad-output/implementation-artifacts/5-3-grid-cell-interaction-and-animation-system.md # GridCell disabled 状态 + cellAnimations + applyServerUpdate]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts # 重连逻辑 + connectionStatus]
- [Source: packages/server/src/socket/handlers/roomHandler.ts # HGETALL + 成员校验模式]
- [Source: packages/server/src/socket/index.ts # handler 注册方式]
- [Source: packages/server/src/socket/middleware/socketAuth.ts # socket.data 绑定]
- [Source: packages/server/src/config/redis.ts # redisClient IORedis 实例]
- [Source: packages/shared/src/constants/socketEvents.ts # 现有事件常量]
- [Source: packages/shared/src/constants/limits.ts # ROOM_TTL_SECONDS = 7200]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts # gridData Record 结构]
- [Source: packages/client/src/renderer/src/features/drug-grid/BattlePage.vue # 三段布局结构]
- [Source: packages/client/src/renderer/src/shared/components/LoadingSpinner.vue # 可复用加载动画]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无调试问题。

### Completion Notes List

- ✅ Task 1: 新增 ROOM_REJOIN / ROOM_REJOINED 常量 + GridSnapshotPayload 接口
- ✅ Task 2: 服务端 room:rejoin handler 实现（零信任校验 + HGETALL 快照 + TTL 刷新）
- ✅ Task 3: drugGrid Store 扩展（isSyncing 锁 + syncBuffer + startSync + applySnapshot + 修改 applyServerUpdate 支持缓冲）
- ✅ Task 4: useWebSocket 重连 rejoin 流程（connect 回调 rejoin 判定 + ROOM_REJOINED 监听 + ERROR_ROOM 死锁防护）
- ✅ Task 5: NetworkOverlay.vue 组件（80ms/350ms 过渡 + bg-black/70 + z-50 + prefers-reduced-motion 降级 + 内联 spinner）
- ✅ Task 6: BattlePage.vue 集成 NetworkOverlay
- ✅ Task 7: GridCell isDisabled computed 联动（connectionStatus + isSyncing + prop disabled）
- ✅ Task 8: 服务端 rejoin 测试 7 用例（正常 rejoin / 房间不存在 / 非成员 / Redis 异常 / 空 grid / TTL 刷新）
- ✅ Task 9: 客户端测试 22+ 新增用例（store 快照 / 竞态重放 / 幂等验证 / NetworkOverlay 6 用例 / useWebSocket rejoin 6 用例）
- 修复了 DrugGrid.test.ts / GridTargetRow.test.ts / GridCell.test.ts 的 mock 以适配新增的 isSyncing 和 connectionStatus

### Change Log

- 2026-03-20: Story 5-5 实现完毕 — 断线遮罩与快照恢复（全量测试通过：shared 45 + server 166 + client 241）

### File List

- `packages/shared/src/constants/socketEvents.ts` — 新增 ROOM_REJOIN / ROOM_REJOINED 常量
- `packages/shared/src/types/drug.ts` — 新增 GridSnapshotPayload 接口
- `packages/server/src/socket/handlers/roomHandler.ts` — 新增 ROOM_REJOIN handler
- `packages/server/src/socket/handlers/roomHandler.rejoin.test.ts` — 新建：rejoin 服务端测试
- `packages/client/src/renderer/src/stores/drugGrid.ts` — 新增 isSyncing / syncBuffer / startSync / applySnapshot；修改 applyServerUpdate
- `packages/client/src/renderer/src/stores/drugGrid.test.ts` — 新增快照恢复 + 竞态测试用例
- `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` — 新增重连 rejoin / ROOM_REJOINED / ERROR_ROOM 监听
- `packages/client/src/renderer/src/shared/composables/useWebSocket.test.ts` — 新增 rejoin 流程 + 死锁防护测试
- `packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.vue` — 新建：断线遮罩组件
- `packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.test.ts` — 新建：遮罩组件测试
- `packages/client/src/renderer/src/features/drug-grid/BattlePage.vue` — 集成 NetworkOverlay
- `packages/client/src/renderer/src/features/drug-grid/GridCell.vue` — 新增 isDisabled computed（connectionStatus + isSyncing）
- `packages/client/src/renderer/src/features/drug-grid/GridCell.test.ts` — 更新 mock 适配新字段
- `packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts` — 更新 mock 适配新字段
- `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.test.ts` — 更新 mock 适配新字段
