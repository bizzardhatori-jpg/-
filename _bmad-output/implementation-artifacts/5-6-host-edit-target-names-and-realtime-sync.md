# Story 5.6: 房主修改敌方称呼与实时同步

Status: review

## Story

As a 房主,
I want 修改敌方 5 个目标的称呼和门派，并实时同步给所有队友,
So that 全队看到的敌方阵容信息保持一致。

## Acceptance Criteria (AC)

### AC1: 房主点击称呼 → 内联编辑
```
Given 当前用户是房主
When 点击 GridTargetRow.vue 中某个目标称呼
Then 称呼文字变为内联可编辑输入框，自动聚焦
And 用户可输入新的称呼/门派名（如将"一速"改为"狮驼-飞机"）
```

### AC2: 编辑确认 → Socket 同步 + Redis 持久化
```
Given 房主完成编辑（blur 或 Enter 确认）
When 新称呼与旧称呼不同
Then 发送 socket.emit('target:update', { roomId, targetIndex, newName })
And 服务端更新 Redis room:{roomId}:meta 中对应目标的称呼
And 刷新 meta + grid 双 TTL
And 广播 target:updated（含 targetIndex、newName）给房间所有成员
```

### AC3: 非房主接收广播 → 实时更新 UI
```
Given 非房主成员收到 target:updated 广播
When roomStore 更新目标称呼
Then GridTargetRow.vue 对应目标行的称呼文字实时更新，无需刷新页面
```

### AC4: 非房主只读
```
Given 当前用户不是房主
When 查看 GridTargetRow.vue
Then 目标称呼为只读纯文字显示，无法点击编辑
```

## Tasks / Subtasks

- [x] Task 1: 新增共享类型和 Socket 事件常量 (AC: #2, #3)
  - [x] 1.1 在 `packages/shared/src/constants/socketEvents.ts` 新增 `TARGET_UPDATE: 'target:update'`（客户端→服务端）
  - [x] 1.2 在 `packages/shared/src/constants/socketEvents.ts` 新增 `TARGET_UPDATED: 'target:updated'`（服务端→客户端）
  - [x] 1.3 在 `packages/shared/src/types/room.ts` 新增 `TargetUpdatePayload` 接口：`{ roomId: string; targetIndex: number; newName: string }`
  - [x] 1.4 在 `packages/shared/src/types/room.ts` 新增 `TargetUpdatedPayload` 接口：`{ targetIndex: number; newName: string }`
  - [x] 1.5 在 `packages/shared/src/index.ts` 确认导出（已有 `export * from './types/room'`）

- [x] Task 2: 扩展 roomStore — targetNames 状态管理 (AC: #1, #3, #4)
  - [x] 2.1 新增 `targetNames: ref<string[]>([])` 状态
  - [x] 2.2 新增 `isCurrentUserHost: computed<boolean>` — 从 members 中查找当前用户 isHost 标志
  - [x] 2.3 修改 `setRoom(id, memberList, targetNamesList?)` — 接收并存储 targetNames（默认 `['一速', '二速', '物理', '法系', '化生']`）
  - [x] 2.4 新增 `updateTargetName(targetIndex: number, newName: string)` action — 更新单个称呼
  - [x] 2.5 修改 `clearRoom()` — 同时清空 targetNames
  - [x] 2.6 在 return 中暴露新增的 state 和 action

- [x] Task 3: 服务端 target:update 处理器 (AC: #2)
  - [x] 3.1 在 `packages/server/src/socket/handlers/roomHandler.ts` 新增 `TARGET_UPDATE` 事件监听
  - [x] 3.2 从 socket.data 提取 userId（零信任）
  - [x] 3.3 校验 room:{roomId}:meta 存在性
  - [x] 3.4 校验 members JSON 中当前用户 isHost === true
  - [x] 3.5 校验 targetIndex 范围合法（0-4 整数）
  - [x] 3.6 校验 newName 非空且长度 ≤ 20（防滥用）
  - [x] 3.7 使用 `WATCH metaKey` 开启乐观锁
  - [x] 3.8 读取现有 targetNames（若无则初始化默认值）→ 更新指定 index
  - [x] 3.9 使用 `MULTI` 事务：HSET targetNames + EXPIRE metaKey + EXPIRE gridKey
  - [x] 3.10 `EXEC` 提交：若返回 null（WATCH 冲突）→ emit ERROR_ROOM 提示重试
  - [x] 3.11 成功后向房间 `io.to(roomId).emit(TARGET_UPDATED, { targetIndex, newName })` 广播（含发送者）
  - [x] 3.12 错误处理：房间不存在 / 非房主 / 参数非法 / WATCH 冲突 → emit ERROR_ROOM
  - [x] 3.13 finally 块中确保 `redisClient.unwatch()` 释放（校验失败的 early return 路径）

- [x] Task 4: 扩展 useWebSocket — TARGET_UPDATED 监听 (AC: #3)
  - [x] 4.1 在 `connect()` 中新增 `TARGET_UPDATED` 事件监听
  - [x] 4.2 收到广播后调用 `roomStore.updateTargetName(payload.targetIndex, payload.newName)`

- [x] Task 5: 修改 DrugGrid.vue — 目标名来源切换 (AC: #1, #3, #4)
  - [x] 5.1 从 roomStore 读取 targetNames（当 roomStore.targetNames 非空时使用，否则 fallback 到 configStore.currentTemplate.targets）
  - [x] 5.2 将 `displayTargetNames` computed 传递给 GridTargetRow

- [x] Task 6: 修改 GridTargetRow.vue — 内联编辑功能 (AC: #1, #3, #4)
  - [x] 6.1 新增 prop `isHost: boolean`
  - [x] 6.2 新增 `isEditing: ref<boolean>(false)` 局部状态
  - [x] 6.3 新增 `editValue: ref<string>('')` 局部状态
  - [x] 6.4 房主：称呼区域显示为可点击元素（cursor-pointer + hover 态）
  - [x] 6.5 点击后切换为 `<input>`，自动聚焦（`nextTick` + `.focus()`），预填当前称呼
  - [x] 6.6 `blur` 或 `Enter` 确认：**必须在开头加 `if (!isEditing.value) return` 防重复触发**；若 editValue !== targetName → emit socket TARGET_UPDATE
  - [x] 6.7 `Escape` 取消：恢复显示模式，不发送请求
  - [x] 6.8 非房主：纯文字显示，无交互样式
  - [x] 6.9 输入框样式遵循 UX 规范：border-color #30363d / focus #58a6ff / 13px / height 匹配行高

- [x] Task 7: 编写服务端测试 (AC: #2)
  - [x] 7.1 正常更新 → 验证 HSET targetNames 调用 + TARGET_UPDATED 广播
  - [x] 7.2 非房主尝试更新 → 验证 emit ERROR_ROOM + 未修改 Redis
  - [x] 7.3 房间不存在 → 验证 emit ERROR_ROOM
  - [x] 7.4 targetIndex 越界（-1、5、非整数） → 验证 emit ERROR_ROOM
  - [x] 7.5 newName 空字符串或超长 → 验证 emit ERROR_ROOM
  - [x] 7.6 TTL 刷新 → 验证 pipeline.expire 对 metaKey 和 gridKey 各调用一次
  - [x] 7.7 Redis 异常 → 验证 catch + emit ERROR_ROOM + logger.error

- [x] Task 8: 编写客户端测试 (AC: #1, #3, #4)
  - [x] 8.1 roomStore 测试：updateTargetName 正确更新指定 index；setRoom 带 targetNames 初始化；clearRoom 清空 targetNames
  - [x] 8.2 GridTargetRow.vue 测试：isHost=true → 点击称呼进入编辑模式；isHost=false → 点击无反应
  - [x] 8.3 GridTargetRow.vue 测试：Enter 确认 → 验证 socket emit（名称变化时）；blur 确认；Escape 取消
  - [x] 8.4 GridTargetRow.vue 测试：Enter 后 blur 不会触发第二次 emit（防重复触发回归测试）
  - [x] 8.5 DrugGrid.vue 测试：roomStore.targetNames 非空时优先使用；为空时 fallback configStore

- [x] Task 9: 修复 Story 5.5 的 ROOM_REJOINED 契约 — targetNames 补齐 (AC: #3)
  - [x] 9.1 在 `packages/shared/src/types/drug.ts` 的 `GridSnapshotPayload` 接口追加可选字段 `targetNames?: string[]`
  - [x] 9.2 修改 Story 5.5 的服务端 `room:rejoin` handler：返回快照时从 meta 读取 targetNames 一并返回（`targetNames: meta.targetNames ? JSON.parse(meta.targetNames) : []`）
  - [x] 9.3 修改客户端 `useWebSocket.ts` 中处理 `ROOM_REJOINED` 的逻辑：收到快照时除了调用 `drugGridStore.applySnapshot(gridData)` 外，若 `payload.targetNames?.length > 0` 则同步更新 `roomStore.targetNames = payload.targetNames`

## Dev Notes

### 前置依赖

本故事为**客户端 + 服务端双端实现**。

已实现并可复用：
- **Story 3.3/3.4**: roomStore（roomId、members、setRoom/clearRoom）、useWebSocket connect/disconnect 框架
- **Story 3.6**: roomHandler.ts MEMBER_KICK（含 isHost 校验模式、WATCH/MULTI 事务模式）
- **Story 5.2**: DrugGrid.vue 渲染框架、GridTargetRow.vue（当前只读显示称呼）、GridCell.vue
- **共享包**: SOCKET_EVENTS 常量、RoomMember 类型、ROOM_TTL_SECONDS = 7200
- **socketAuth 中间件**: socket.data.userId / socket.data.username 已绑定
- **roomHandler.ts**: HGETALL + WATCH/MULTI 的 Redis 操作模式、isHost 鉴权模式

### 关键架构决策

#### 1. Socket 事件命名

遵循 architecture.md 命名规范：
- 客户端→服务端（命令）：`target:update`（verb:noun）
- 服务端→客户端（通知）：`target:updated`（noun:verb-past）

**注意**：socketEvents.ts 中已存在 `MEMBER_RENAME: 'member:rename'`（预占位），但 epic 明确使用 `target:update/target:updated`。`MEMBER_RENAME` 语义不匹配（target ≠ member），故新增 `TARGET_UPDATE` / `TARGET_UPDATED`。`MEMBER_RENAME` 保留不动（可能留给未来成员改名功能）。

```typescript
// socketEvents.ts 新增
TARGET_UPDATE: 'target:update',    // 客户端→服务端
TARGET_UPDATED: 'target:updated',  // 服务端→客户端
```

#### 2. Redis 存储方案 — targetNames 字段

在 `room:{roomId}:meta` Hash 中新增字段 `targetNames`，存储为 JSON 字符串化的数组：

```
room:{roomId}:meta
├── members: '[{"userId":1,"username":"a","isHost":true}, ...]'
├── password: "1234"
├── status: "active"
├── bannedUsers: '[]'
├── targetNames: '["一速","二速","物理","法系","化生"]'    ← 新增
└── TTL: 7200s
```

**默认值**：`['一速', '二速', '物理', '法系', '化生']`

若 `targetNames` 字段不存在（旧房间兼容），服务端处理 target:update 时应自动初始化默认值再执行更新。

#### 3. target:update 完整数据流

```
房主点击 GridTargetRow 称呼文字
  → isEditing = true，显示 <input> 自动聚焦
  → 用户输入新称呼
  → blur / Enter 确认
  → editValue !== targetName → 发送 socket
  → socket.emit(TARGET_UPDATE, { roomId, targetIndex, newName })
  → 服务端 roomHandler 接收
  → 校验 isHost + room 存在性 + 参数合法性
  → WATCH metaKey（乐观锁）
  → 读取 meta.targetNames（或初始化默认值）
  → targetNames[targetIndex] = newName
  → MULTI: HSET targetNames + EXPIRE metaKey + EXPIRE gridKey
  → EXEC：若 null（WATCH 冲突）→ emit ERROR_ROOM 提示重试
  → 成功 → io.to(roomId).emit(TARGET_UPDATED, { targetIndex, newName })
  → 所有客户端 useWebSocket 监听 TARGET_UPDATED
  → roomStore.updateTargetName(targetIndex, newName)
  → DrugGrid.vue computed 重新计算
  → GridTargetRow.vue 对应行称呼文字更新
```

#### 4. 必须使用 WATCH/MULTI 乐观锁（Read-Modify-Write 并发保护）

**虽然只有房主能触发 target:update，但"单用户"不等于"无并发"！**

Node.js 异步事件循环下，房主快速连续修改两个称呼（如 Tab 切换输入框后立即 Enter），会产生两个并发的异步请求。由于 `targetNames` 是 JSON 字符串化的数组（Read → JSON.parse → 修改 → JSON.stringify → HSET），两个请求的 Read 可能读到相同的旧值，后写入的会覆盖先写入的结果，导致**称呼丢失**。

**灾难场景**：
```
请求 A（改 index 0 为"封系"）: HGETALL → 读到 ['一速','二速',...] → 改为 ['封系','二速',...]
请求 B（改 index 1 为"奶妈"）: HGETALL → 读到 ['一速','二速',...] → 改为 ['一速','奶妈',...]
请求 A: HSET → 写入 ['封系','二速',...]
请求 B: HSET → 写入 ['一速','奶妈',...] → 覆盖了请求 A 的 "封系"！
```

**解决方案**：使用 `WATCH metaKey` + `MULTI/EXEC` 乐观锁，检测到并发冲突时返回错误提示客户端重试。与 MEMBER_KICK 的 retry 循环不同，此处单次失败直接返回错误即可（用户重新编辑的成本极低）。

#### 5. 目标名来源优先级

```typescript
// DrugGrid.vue 中的目标名来源
const displayTargetNames = computed(() => {
  // 在房间中且 targetNames 已从服务端同步 → 使用房间级名称
  if (roomStore.targetNames.length > 0) {
    return roomStore.targetNames
  }
  // 否则 fallback 到个人模板（本地配置）
  return configStore.currentTemplate.targets
})
```

**设计理由**：
- 个人模板（configStore）：用户在设置页面自定义的默认称呼，仅影响本地
- 房间级名称（roomStore）：房主在房间内修改的称呼，全房间同步覆盖
- 进入房间后，房间名称优先；退出房间后，恢复个人模板

#### 6. targetNames 初始化时机

**房间创建时**（Epic 3 已实现的 create room 流程）：
- 当前创建房间时 meta 中不含 targetNames 字段
- 本故事不修改房间创建流程
- 服务端 target:update handler 中，若 meta.targetNames 不存在，自动用默认值初始化

**客户端进入房间时**：
- joinRoom REST 返回 `{ roomId, members }` — 当前不含 targetNames
- 方案 A（推荐）：进入房间后，客户端从 roomStore.targetNames 保持空数组 → DrugGrid fallback 到 configStore → 当房主第一次编辑称呼时，TARGET_UPDATED 广播会将名称同步到所有成员
- 方案 B（备选）：在 room:join socket 事件中返回 targetNames → 需要修改 socket handler（但 room:join 的实现尚不在当前 roomHandler 中，可能在其他文件或尚未实现）

**选择方案 A**：最小改动，不影响已有 join 流程。首次进入房间时显示个人模板名称，房主编辑后全房同步覆盖。

**rejoin 场景（Story 5.5 集成点 — 必须修复）**：
- Story 5.5 的 room:rejoin handler 返回 gridData 快照，**但不包含 targetNames**
- **致命问题**：断线期间房主可能修改了称呼，重连后玩家看到最新数字但称呼还是旧的，造成战术误导
- **本故事 Task 9 强制修复此契约**：在 ROOM_REJOINED 响应中追加 targetNames 字段
- 客户端收到快照时同步更新 `roomStore.targetNames`
- 修改 `GridSnapshotPayload` 接口追加 `targetNames?: string[]`（可选字段，向后兼容）

#### 7. GridTargetRow 内联编辑 UX

遵循 UX-DR23 规范：

```vue
<!-- 房主：可编辑 -->
<div v-if="isHost && !isEditing" @click="startEdit" class="cursor-pointer hover:text-primary">
  {{ targetName }}
</div>
<input
  v-if="isHost && isEditing"
  ref="editInput"
  v-model="editValue"
  @blur="confirmEdit"
  @keyup.enter="confirmEdit"
  @keyup.escape="cancelEdit"
  class="w-full bg-input border border-input rounded-md text-data text-xs font-medium
         focus:border-focus focus:outline-none h-full px-1"
  maxlength="20"
/>

<!-- 非房主：只读 -->
<div v-if="!isHost">{{ targetName }}</div>
```

输入框样式遵循 UX 规范：
- 默认 border: `#30363d`（border-input）
- 聚焦 border: `#58a6ff`（border-focus）
- 字号: 13px medium（text-xs font-medium，与现有称呼文字一致）
- 高度: 与 cell 行高匹配

#### 8. isHost 判断方式

```typescript
// roomStore 中新增 computed
const isCurrentUserHost = computed(() => {
  const authStore = useAuthStore()
  return members.value.some(
    (m) => m.userId === authStore.userId && m.isHost
  )
})
```

DrugGrid.vue 将 `roomStore.isCurrentUserHost` 作为 `isHost` prop 传递给每个 GridTargetRow。

### 实现参考代码

#### socketEvents.ts 新增

```typescript
// 在 Commands 区块新增
TARGET_UPDATE: 'target:update',

// 在 Notifications 区块新增
TARGET_UPDATED: 'target:updated',
```

#### room.ts 类型新增

```typescript
/** 房主修改目标称呼 — 客户端→服务端 */
export interface TargetUpdatePayload {
  roomId: string
  targetIndex: number
  newName: string
}

/** 目标称呼更新广播 — 服务端→客户端 */
export interface TargetUpdatedPayload {
  targetIndex: number
  newName: string
}
```

#### roomStore 扩展

```typescript
import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from './auth'
import type { RoomMember } from '@drug-tracker/shared'

const DEFAULT_TARGET_NAMES = ['一速', '二速', '物理', '法系', '化生']

export const useRoomStore = defineStore('room', () => {
  const roomId = ref<string | null>(null)
  const members = ref<RoomMember[]>([])
  const connectionStatus = ref<'disconnected' | 'connecting' | 'connected'>('disconnected')
  const targetNames = ref<string[]>([])

  const isCurrentUserHost = computed(() => {
    const authStore = useAuthStore()
    return members.value.some(
      (m) => m.userId === authStore.userId && m.isHost
    )
  })

  function setRoom(id: string, memberList: RoomMember[], names?: string[]) {
    roomId.value = id
    members.value = memberList
    targetNames.value = names ?? []
  }

  function clearRoom() {
    roomId.value = null
    members.value = []
    targetNames.value = []
  }

  function removeMember(userId: number) {
    members.value = members.value.filter((m) => m.userId !== userId)
  }

  function updateTargetName(targetIndex: number, newName: string) {
    if (targetIndex < 0 || targetIndex >= 5) return
    // 若 targetNames 为空，先初始化默认值
    if (targetNames.value.length === 0) {
      targetNames.value = [...DEFAULT_TARGET_NAMES]
    }
    targetNames.value[targetIndex] = newName
  }

  return {
    roomId, members, connectionStatus, targetNames,
    isCurrentUserHost,
    setRoom, clearRoom, removeMember, updateTargetName,
  }
})
```

#### 服务端 target:update handler（roomHandler.ts 新增）

```typescript
const DEFAULT_TARGET_NAMES = ['一速', '二速', '物理', '法系', '化生']

// 在 registerRoomHandler 函数内新增
socket.on(
  SOCKET_EVENTS.TARGET_UPDATE,
  async (data: { roomId: string; targetIndex: number; newName: string }) => {
    const userId = socket.data.userId as number
    const { roomId, targetIndex, newName } = data

    // 参数校验（在 WATCH 之前，避免无谓锁定）
    if (!roomId || typeof targetIndex !== 'number' || !Number.isInteger(targetIndex)
        || targetIndex < 0 || targetIndex > 4) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '参数非法' })
      return
    }
    const trimmedName = (newName || '').trim()
    if (!trimmedName || trimmedName.length > 20) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '称呼长度需为 1-20 个字符' })
      return
    }

    const metaKey = `room:${roomId}:meta`
    const gridKey = `room:${roomId}:grid`

    // WATCH 乐观锁 — 防止房主快速连续修改导致 Read-Modify-Write 覆盖
    await redisClient.watch(metaKey)

    try {
      // 读取房间 meta
      const meta = await redisClient.hgetall(metaKey)
      if (!meta || !meta.members) {
        await redisClient.unwatch()
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
        return
      }

      // 校验操作者是否为房主
      const members: RoomMemberEntry[] = JSON.parse(meta.members)
      const operator = members.find((m) => m.userId === userId)
      if (!operator?.isHost) {
        await redisClient.unwatch()
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, {
          code: ErrorCode.NOT_HOST,
          message: '非房主无权修改称呼',
        })
        return
      }

      // 读取或初始化 targetNames
      let targetNames: string[] = meta.targetNames
        ? JSON.parse(meta.targetNames)
        : [...DEFAULT_TARGET_NAMES]

      // 更新指定位置称呼
      targetNames[targetIndex] = trimmedName

      // MULTI/EXEC 事务提交
      const multi = redisClient.multi()
      multi.hset(metaKey, 'targetNames', JSON.stringify(targetNames))
      multi.expire(metaKey, ROOM_TTL_SECONDS)
      multi.expire(gridKey, ROOM_TTL_SECONDS)

      const execResult = await multi.exec()

      if (!execResult) {
        // WATCH 检测到并发修改（房主快速连续编辑两个称呼）
        logger.warn('target:update — WATCH 冲突', { roomId, userId, targetIndex })
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '操作冲突，请重试' })
        return
      }

      // 广播给房间所有成员（含发送者）
      const io = getIO()
      io.to(roomId).emit(SOCKET_EVENTS.TARGET_UPDATED, {
        targetIndex,
        newName: trimmedName,
      })

      logger.info('房主修改目标称呼', {
        roomId,
        userId,
        targetIndex,
        newName: trimmedName,
      })
    } catch (error) {
      await redisClient.unwatch()
      logger.error('[roomHandler] target:update error:', error)
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '修改称呼失败' })
    }
  },
)
```

#### useWebSocket 新增 TARGET_UPDATED 监听

```typescript
// 在 connect() 函数中，与其他事件监听并列新增
socket.value.on(
  SOCKET_EVENTS.TARGET_UPDATED,
  (data: { targetIndex: number; newName: string }) => {
    roomStore.updateTargetName(data.targetIndex, data.newName)
  },
)
```

#### DrugGrid.vue 目标名来源切换

```typescript
// script setup 新增
import { useRoomStore } from '@/stores/room'
const roomStore = useRoomStore()

const displayTargetNames = computed(() => {
  if (roomStore.targetNames.length > 0) {
    return roomStore.targetNames
  }
  return configStore.currentTemplate.targets
})
```

```vue
<!-- template 中将 configStore.currentTemplate.targets 替换为 displayTargetNames -->
<GridTargetRow
  v-for="(target, index) in displayTargetNames"
  :key="index"
  :target-index="index"
  :target-name="target"
  :is-host="roomStore.isCurrentUserHost"
/>
```

#### GridTargetRow.vue 内联编辑改造

```vue
<script setup lang="ts">
import { ref, nextTick } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useDrugGridStore } from '@/stores/drugGrid'
import { useRoomStore } from '@/stores/room'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import GridCell from './GridCell.vue'

const props = defineProps<{
  targetIndex: number
  targetName: string
  isHost: boolean
}>()

const configStore = useConfigStore()
const drugGridStore = useDrugGridStore()
const roomStore = useRoomStore()
const { socket } = useWebSocket()

const rowTotalValue = drugGridStore.rowTotal(props.targetIndex)

// 内联编辑状态
const isEditing = ref(false)
const editValue = ref('')
const editInput = ref<HTMLInputElement | null>(null)

function startEdit() {
  if (!props.isHost) return
  isEditing.value = true
  editValue.value = props.targetName
  nextTick(() => {
    editInput.value?.focus()
    editInput.value?.select()
  })
}

function confirmEdit() {
  // 🚨 防御：Enter 触发后 v-if 销毁 input 导致 blur 再次触发 confirmEdit
  if (!isEditing.value) return
  isEditing.value = false
  const trimmed = editValue.value.trim()
  if (!trimmed || trimmed === props.targetName) return
  if (!socket.value?.connected || !roomStore.roomId) return

  socket.value.emit(SOCKET_EVENTS.TARGET_UPDATE, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    newName: trimmed,
  })
}

function cancelEdit() {
  isEditing.value = false
}
</script>

<template>
  <div class="flex items-center" data-testid="grid-target-row">
    <!-- 左侧 sticky 目标称呼列 -->
    <div
      class="sticky left-0 z-10 flex items-center justify-center shrink-0 bg-header text-data text-xs font-medium border border-grid
             w-[var(--target-col-width)] h-[var(--cell-size-compact)] md:h-[var(--cell-size)]"
      :class="{ 'cursor-pointer hover:text-primary': isHost && !isEditing }"
      data-testid="target-name"
      @click="startEdit"
    >
      <input
        v-if="isHost && isEditing"
        ref="editInput"
        v-model="editValue"
        class="w-full h-full bg-transparent border border-input rounded-sm text-data text-xs font-medium
               text-center focus:border-focus focus:outline-none px-1"
        maxlength="20"
        data-testid="target-name-input"
        @blur="confirmEdit"
        @keyup.enter="confirmEdit"
        @keyup.escape="cancelEdit"
      />
      <span v-else>{{ targetName }}</span>
    </div>

    <!-- 中部：每种药品一格 -->
    <GridCell
      v-for="drug in configStore.activeDrugColumns"
      :key="drug.key"
      :target-index="targetIndex"
      :drug-key="drug.key"
    />

    <!-- 最右侧横向统计 -->
    <div
      class="flex items-center justify-center shrink-0 bg-header text-data text-xs font-bold border border-grid
             w-[var(--cell-size-compact)] h-[var(--cell-size-compact)]
             md:w-[var(--cell-size)] md:h-[var(--cell-size)]
             hidden md:flex"
      data-testid="row-total"
    >
      {{ rowTotalValue }}
    </div>
  </div>
</template>
```

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `socketEvents.ts` | 已有 ROOM_JOIN/MEMBER_KICK 等 | **修改**：新增 TARGET_UPDATE / TARGET_UPDATED |
| `room.ts` (shared types) | 已有 RoomMeta/RoomMember | **修改**：新增 TargetUpdatePayload / TargetUpdatedPayload |
| `shared/index.ts` | 已有 export * from room | 无需修改（自动导出新类型） |
| `roomHandler.ts` | 已有 MEMBER_KICK/ROOM_LEAVE handler | **修改**：新增 TARGET_UPDATE handler |
| `roomStore (room.ts)` | 已有 roomId/members/setRoom/clearRoom | **修改**：新增 targetNames/isCurrentUserHost/updateTargetName；修改 setRoom/clearRoom |
| `useWebSocket.ts` | 已有 connect/disconnect + 多事件监听 | **修改**：新增 TARGET_UPDATED 监听 |
| `DrugGrid.vue` | 已有 configStore.currentTemplate.targets 渲染 | **修改**：目标名来源切换为 roomStore 优先 |
| `GridTargetRow.vue` | 已有只读称呼显示 | **修改**：新增 isHost prop + 内联编辑功能 |
| `GridTargetRow.test.ts` | 已有基础渲染测试 | **修改**：新增编辑模式测试 |
| `getIO()` | socketInstance.ts 已导出 | 直接使用 |
| `redisClient` | config/redis.ts 已初始化 | 直接使用 watch/multi/hgetall |
| `socketAuth.ts` | socket.data 已绑定 | 直接使用 |
| `ROOM_TTL_SECONDS` | shared/limits.ts = 7200 | 直接导入 |
| `ErrorCode.NOT_HOST` | shared/errorCodes.ts | 直接使用 |
| `logger` | server config/logger.ts | 直接使用 |
| `authStore` | stores/auth.ts 含 userId | 直接使用（isCurrentUserHost 判断） |
| `useToast` | shared/composables/useToast.ts | 不需要（无 Toast 提示设计） |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/shared/src/constants/socketEvents.ts` | 新增 TARGET_UPDATE / TARGET_UPDATED 常量 |
| **修改** | `packages/shared/src/types/room.ts` | 新增 TargetUpdatePayload / TargetUpdatedPayload 接口 |
| **修改** | `packages/server/src/socket/handlers/roomHandler.ts` | 新增 TARGET_UPDATE 事件处理逻辑 |
| **修改** | `packages/client/src/renderer/src/stores/room.ts` | 新增 targetNames/isCurrentUserHost/updateTargetName |
| **修改** | `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` | 新增 TARGET_UPDATED 监听 |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` | 目标名来源切换 + isHost prop 传递 |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue` | 新增 isHost prop + 内联编辑功能 |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.test.ts` | 新增编辑模式测试 |
| **新建** | `packages/server/src/socket/handlers/roomHandler.targetUpdate.test.ts` | 服务端 target:update 测试 |
| **修改** | `packages/shared/src/types/drug.ts` | GridSnapshotPayload 追加 targetNames 可选字段（5.5 契约修复） |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 房主快速连续修改两个称呼导致 Read-Modify-Write 覆盖丢失 | **必须 WATCH/MULTI** — Node.js 异步事件循环下"单用户"不等于"无并发"，JSON 数组的读-改-写必须加乐观锁 |
| 断线重连后 targetNames 未同步导致称呼数据割裂 | **必须** — Task 9 修复 5.5 的 ROOM_REJOINED 契约，返回快照时附加 targetNames |
| Enter 确认后 v-if 销毁 input 触发 blur 导致重复 emit | **必须** — confirmEdit 开头加 `if (!isEditing.value) return` 防御 |
| 非房主能修改称呼导致权限泄漏 | **必须** — 服务端校验 members 中 isHost===true，禁止客户端篡改 |
| 从客户端 payload 取 userId 判断身份 | **绝对禁止** — 从 socket.data.userId 获取（socketAuth 中间件绑定） |
| targetIndex 越界导致数组越界写入 | **必须** — 服务端校验 0 ≤ targetIndex ≤ 4 且为整数 |
| newName 为空或超长导致 UI 撑爆 | **必须** — 服务端 trim + 长度校验 1-20；客户端 input maxlength=20 |
| 旧房间无 targetNames 字段导致 JSON.parse 崩溃 | **必须** — 服务端判空后用默认值初始化，不直接 JSON.parse |
| 修改 configStore.currentTemplate.targets（个人模板） | **禁止** — 房间内称呼修改走 roomStore.targetNames，不影响个人模板 |
| DrugGrid 直接读 configStore.targets 无视房间名称 | **必须** — 新增 displayTargetNames computed，roomStore 优先 |
| clearRoom 时未清空 targetNames 导致脏数据残留 | **必须** — clearRoom 中同时重置 targetNames = [] |
| 编辑时按 Escape 仍发送 socket 请求 | **必须** — cancelEdit 只设 isEditing=false，不触发 emit |
| 编辑后称呼未变化仍发送无意义请求 | **必须** — confirmEdit 中比对 trimmed !== props.targetName 才发送 |
| 客户端未连接时尝试 emit 导致报错 | **必须** — confirmEdit 中检查 socket.value?.connected |
| 创建新文件放错目录 | 测试文件放在 handlers/ 同目录（co-located） |
| 引入新依赖（UI 库等） | **禁止** — 使用 Vue 原生 + Tailwind 类名 |
| 修改已有事件 handler（MEMBER_KICK/ROOM_LEAVE） | **禁止** — 只新增 TARGET_UPDATE handler |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**服务端测试 — roomHandler.targetUpdate.test.ts 新建：**

1. **正常更新**：
   - Mock hgetall(metaKey) 返回含 host 成员的 members + 无 targetNames
   - 验证 multi.hset 调用写入 targetNames JSON
   - 验证 io.to(roomId).emit(TARGET_UPDATED, { targetIndex: 1, newName: '狮驼-飞机' })
   - 验证 multi.expire 对 metaKey 和 gridKey 各调用一次

2. **有已有 targetNames 的更新**：
   - Mock meta.targetNames = '["一速","二速","物理","法系","化生"]'
   - 更新 index 2 为 "地府"
   - 验证写入的 targetNames 为 '["一速","二速","地府","法系","化生"]'

3. **非房主尝试更新**：
   - Mock members 中 userId 的 isHost=false
   - 验证 emit ERROR_ROOM + pipeline 未调用

4. **房间不存在**：
   - Mock hgetall 返回空对象
   - 验证 emit ERROR_ROOM

5. **targetIndex 越界**：
   - 分别测试 -1、5、1.5、NaN
   - 验证均 emit ERROR_ROOM

6. **newName 非法**：
   - 空字符串 / 全空格 / 21 字符超长
   - 验证均 emit ERROR_ROOM

7. **Redis 异常**：
   - Mock hgetall 抛出 Error
   - 验证 emit ERROR_ROOM + logger.error

8. **WATCH 冲突（乐观锁竞态）**：
   - Mock multi.exec() 返回 null
   - 验证 emit ERROR_ROOM '操作冲突，请重试' + 不广播 TARGET_UPDATED
   - 验证 unwatch 被调用

**Mock 策略（服务端）：**
```typescript
// 复用 roomHandler.test.ts 的 mock 模式（WATCH/MULTI 版本）
const mockHgetall = vi.fn()
const mockWatch = vi.fn().mockResolvedValue('OK')
const mockUnwatch = vi.fn().mockResolvedValue('OK')
const mockMultiHset = vi.fn()
const mockMultiExpire = vi.fn()
const mockMultiExec = vi.fn().mockResolvedValue([['OK'], ['OK'], ['OK']])
vi.mock('../../config/redis', () => ({
  redisClient: {
    hgetall: mockHgetall,
    watch: mockWatch,
    unwatch: mockUnwatch,
    multi: () => ({
      hset: mockMultiHset,
      expire: mockMultiExpire,
      exec: mockMultiExec,
    }),
  },
}))

const mockEmitToRoom = vi.fn()
vi.mock('../../config/socketInstance', () => ({
  getIO: () => ({
    to: () => ({ emit: mockEmitToRoom }),
  }),
}))

const mockSocket = {
  data: { userId: 1, username: 'hostUser' },
  on: vi.fn(),
  emit: vi.fn(),
}
```

**客户端测试：**

1. **roomStore.test.ts 新增用例**：
   - `updateTargetName(1, '狮驼')` 更新 targetNames[1]
   - `updateTargetName` 在 targetNames 为空时自动初始化默认值再更新
   - `updateTargetName(-1, ...)` 和 `updateTargetName(5, ...)` 无效（越界保护）
   - `setRoom('123', members, ['a','b','c','d','e'])` 正确设置 targetNames
   - `setRoom('123', members)` 不传 names → targetNames 为空数组
   - `clearRoom()` 清空 targetNames
   - `isCurrentUserHost` computed 正确判断

2. **GridTargetRow.test.ts 新增用例**：
   - `isHost=true` + 点击 target-name → 出现 target-name-input + 聚焦
   - 输入新称呼 + Enter → 验证 socket emit TARGET_UPDATE（需 mock useWebSocket）
   - 输入新称呼 + blur → 同上
   - 输入相同称呼 + blur → 不触发 emit
   - Escape → 输入框消失，不触发 emit
   - `isHost=false` + 点击 → 无输入框出现

3. **DrugGrid.test.ts 补充**：
   - roomStore.targetNames 非空时 → GridTargetRow 收到的 targetName 来自 roomStore
   - roomStore.targetNames 为空 → fallback 到 configStore.currentTemplate.targets
   - isHost prop 传递正确性

**测试文件位置：**
- `packages/server/src/socket/handlers/roomHandler.targetUpdate.test.ts`（新建）
- `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.test.ts`（更新）
- `packages/client/src/renderer/src/stores/room.test.ts`（更新或新建）

**测试执行目录：**
- 服务端测试从 `packages/server` 执行
- 客户端测试从 `packages/client` 执行

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **5.2** 网格渲染 | **依赖** | 5.2 实现 DrugGrid.vue + GridTargetRow.vue 只读显示。本故事扩展为可编辑 |
| **5.3** 网格交互动效 | **独立** | 5.3 处理 GridCell 的 +1/-1 交互。本故事仅修改 GridTargetRow 的称呼列，不影响 GridCell |
| **5.4** 实时同步引擎 | **独立** | 5.4 处理 drug:increment → drug:updated。本故事处理 target:update → target:updated，事件和 handler 完全独立 |
| **5.5** 断线重连快照 | **集成点（本故事修复）** | 5.5 的 room:rejoined 快照必须包含 targetNames（从 meta 读取）。**Task 9 强制修复此契约**，防止重连后称呼数据割裂 |
| **5.7** 操作日志 | **独立** | 5.7 记录 drug:updated 操作日志。target:updated 不属于记药操作，无需记入日志 |
| **3.6** 踢人 | **参考** | 3.6 的 MEMBER_KICK handler 提供 isHost 校验模式和 WATCH/MULTI 事务模式参考 |
| **4.3** 模板配置 | **关联** | 4.3 的 configStore.currentTemplate.targets 存储个人默认称呼。本故事的 roomStore.targetNames 在房间内覆盖它 |

### 上一故事关键经验（来自 5.5 Dev Notes）

- **测试需从对应 package 目录执行**（vitest.config.ts 路径定位）
- 当前全局 **188 测试通过**（截至 5.2 完成时），本故事不能引入回归
- `socket.data.userId` 和 `socket.data.username` 由 socketAuth 中间件绑定，可直接信任
- roomHandler 的 WATCH/MULTI/EXEC + retry 模式适用于并发写；本故事 target:update 也必须使用 WATCH/MULTI（单用户 ≠ 无并发，Node.js 异步 Read-Modify-Write 必须加锁）
- Redis pipeline 模式用于合并多个命令减少网络往返（仅适用于纯写/纯读场景，不适用于 Read-Modify-Write）
- roomHandler.test.ts 中的 mock 模式可直接参考复用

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

- [Source: _bmad-output/planning-artifacts/epics.md # Story 5.6: 房主修改敌方称呼与实时同步 — 完整 AC 定义]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-302 房主可修改敌方5个单位的称呼/门派]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR23 GridTargetRow.vue 目标行组件]
- [Source: _bmad-output/planning-artifacts/architecture.md # Socket.io 事件命名规范: verb:noun / noun:verb-past]
- [Source: _bmad-output/planning-artifacts/architecture.md # Redis room:{id}:meta 数据结构]
- [Source: _bmad-output/planning-artifacts/architecture.md # Pinia Store 隔离策略: drugGrid 独立]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # GridTargetRow.vue 内联编辑规范]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # 输入框样式: border #30363d / focus #58a6ff]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # 列头/行头: 13px medium weight]
- [Source: _bmad-output/implementation-artifacts/5-5-disconnection-overlay-and-snapshot-recovery.md # rejoin 快照恢复模式]
- [Source: packages/server/src/socket/handlers/roomHandler.ts # MEMBER_KICK isHost 鉴权模式]
- [Source: packages/server/src/socket/handlers/roomHandler.ts # RoomMemberEntry 接口]
- [Source: packages/client/src/renderer/src/stores/room.ts # roomStore 现有结构]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts # gridData Record 结构]
- [Source: packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue # 目标行渲染循环]
- [Source: packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue # 称呼只读显示]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts # 事件监听模式]
- [Source: packages/shared/src/constants/socketEvents.ts # 现有事件常量 + MEMBER_RENAME 预占位]
- [Source: packages/shared/src/types/room.ts # RoomMeta/RoomMember 骨架]
- [Source: packages/shared/src/types/drug.ts # DrugTemplate.targets 个人模板]
- [Source: packages/shared/src/constants/limits.ts # ROOM_TTL_SECONDS = 7200]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无异常。所有测试一次通过。

### Completion Notes List

- ✅ Task 1: 新增 TARGET_UPDATE/TARGET_UPDATED 事件常量 + TargetUpdatePayload/TargetUpdatedPayload 类型
- ✅ Task 2: roomStore 扩展 — targetNames 状态、isCurrentUserHost computed、updateTargetName action、setRoom/clearRoom 修改
- ✅ Task 3: 服务端 TARGET_UPDATE handler — 完整 WATCH/MULTI 乐观锁、isHost 鉴权、参数校验（targetIndex 0-4、newName 1-20 trim）
- ✅ Task 4: useWebSocket 新增 TARGET_UPDATED 监听 → roomStore.updateTargetName
- ✅ Task 5: DrugGrid.vue — displayTargetNames computed（roomStore 优先、fallback configStore）+ isHost prop 传递
- ✅ Task 6: GridTargetRow.vue — 内联编辑（isHost prop、isEditing/editValue 状态、startEdit/confirmEdit/cancelEdit、防重复触发、UX 样式规范）
- ✅ Task 7: 服务端测试 16 用例全过 — 正常更新/非房主/房间不存在/参数越界/名称非法/TTL 刷新/Redis 异常/WATCH 冲突/trim 验证
- ✅ Task 8: 客户端测试 32 用例全过 — roomStore 11 用例 + GridTargetRow 15 用例 + DrugGrid 9 用例（含 roomStore targetNames 优先级）
- ✅ Task 9: 修复 5.5 ROOM_REJOINED 契约 — GridSnapshotPayload 追加 targetNames?; rejoin handler 返回 targetNames; 客户端同步 roomStore.targetNames
- 测试总计：服务端 182 + 客户端 263 = 445 测试全部通过，零回归

### File List

- 修改: `packages/shared/src/constants/socketEvents.ts` — 新增 TARGET_UPDATE / TARGET_UPDATED
- 修改: `packages/shared/src/types/room.ts` — 新增 TargetUpdatePayload / TargetUpdatedPayload
- 修改: `packages/shared/src/types/drug.ts` — GridSnapshotPayload 追加 targetNames?
- 修改: `packages/server/src/socket/handlers/roomHandler.ts` — 新增 TARGET_UPDATE handler + rejoin 返回 targetNames
- 新建: `packages/server/src/socket/handlers/roomHandler.targetUpdate.test.ts` — 16 测试用例
- 修改: `packages/client/src/renderer/src/stores/room.ts` — 新增 targetNames/isCurrentUserHost/updateTargetName; 修改 setRoom/clearRoom
- 新建: `packages/client/src/renderer/src/stores/room.test.ts` — 11 测试用例
- 修改: `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` — 新增 TARGET_UPDATED 监听 + ROOM_REJOINED targetNames 同步
- 修改: `packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` — displayTargetNames computed + isHost prop
- 修改: `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue` — 内联编辑功能
- 修改: `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.test.ts` — 15 测试用例（含编辑模式）
- 修改: `packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts` — 9 测试用例（含 roomStore 优先级）
