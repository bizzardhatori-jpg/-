# Story 3.4: 加入房间（服务端 + 客户端）

Status: done

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 已登录玩家,
I want 输入房号和密码加入队友创建的房间,
So that 我可以与队友一起实时记药。

## Acceptance Criteria

1. **AC-1: 成功加入房间**
   Given 用户输入房号和密码
   When 请求 `POST /api/rooms/join`（含 roomId、password，需 JWT 鉴权）
   Then 服务端从 Redis `room:{roomId}:meta` 读取房间信息，验证密码匹配
   And 验证通过后将成员信息 `{ userId, username, isHost: false }` 写入 meta 的 members 列表
   And 刷新 `EXPIRE room:{roomId}:meta 7200`；若 Redis 中已存在 `room:{roomId}:grid`，则同步刷新 `EXPIRE room:{roomId}:grid 7200`，确保 meta 和 grid 的生命周期绝对绑定
   And 返回 `{ code: 200, data: { roomId, hostUsername, members } }`

2. **AC-2: 加入成功后加入 Socket Room**
   Given REST 验证通过后
   When 客户端收到成功响应
   Then 通过 Socket.io `socket.emit('room:join', { roomId })` 加入 Socket Room
   And 服务端广播 `MEMBER_JOINED` 给房间内所有成员
   And 客户端 `router.replace('/battle')` 跳转至战斗面板页面
   And 跳转时显示 loading + "正在加入房间..."（UX-DR28）

3. **AC-3: 密码错误**
   Given 用户输入错误密码
   When 调用加入 API
   Then 返回 `{ code: 401, error: "ROOM_PASSWORD_INVALID", message: "密码不正确" }`

4. **AC-4: 房间已满 8 人**
   Given 房间人数已达 8 人（FR-203）
   When 调用加入 API
   Then 返回 `{ code: 403, error: "ROOM_FULL", message: "当前房间已满 8 人，无法加入" }`

5. **AC-5: 房号不存在**
   Given 输入的房号在 Redis 中不存在（或房间已解散/过期）
   When 调用加入 API
   Then 返回 `{ code: 404, error: "ROOM_NOT_FOUND", message: "房间不存在，请确认房号" }`

6. **AC-6: JoinRoomCard.vue 渲染（UX-DR11）**
   Given 组件显示
   When 任意已登录用户（不限 VIP）
   Then 卡片背景 #161b22、悬浮 hover 变为 #1c2333
   And 包含房号输入框（4-6 位数字）+ 密码输入框（4-8 位数字）+ 绿色加入按钮（#238636）
   And 输入框 onBlur 触发内联格式校验

## Tasks / Subtasks

- [ ] **Task 1: 更新 shared 包类型** (AC: #1)
  - [ ] 1.1 在 `types/room.ts` 新增 `JoinRoomRequest { roomId: string; password: string }`
  - [ ] 1.2 在 `types/room.ts` 新增 `JoinRoomResponse { roomId: string; hostUsername: string; members: RoomMember[] }`

- [ ] **Task 2: roomService.ts 添加 joinRoom 函数** (AC: #1, #3, #4, #5)
  - [ ] 2.1 在已有的 `packages/server/src/services/roomService.ts` 中新增 `joinRoom(userId, username, roomId, password)` 函数
  - [ ] 2.2 实现逻辑（详见 Dev Notes 代码示例）：
    - `HGETALL room:{roomId}:meta` — 不存在或 status !== 'active' → 抛 `ROOM_NOT_FOUND`
    - 比对 `meta.password` 与用户输入 — 不匹配 → 抛 `ROOM_PASSWORD_INVALID` (401)
    - 解析 `meta.members` JSON → 检查人数 < `MAX_ROOM_MEMBERS`(8) — 否则抛 `ROOM_FULL`
    - **幂等处理**：若 `userId` 已在 members 中 → 直接返回成功，不重复添加
    - 追加 `{ userId, username, isHost: false }` 到 members 数组
    - `HSET` 回写更新后的 members JSON
    - 刷新 `EXPIRE room:{roomId}:meta ROOM_TTL_SECONDS`
    - **TTL 联动**：若 `room:{roomId}:grid` 存在（`EXISTS` 检查），同步 `EXPIRE room:{roomId}:grid ROOM_TTL_SECONDS`
    - 返回 `{ roomId, hostUsername: meta.hostUsername, members }`

- [ ] **Task 3: rooms.ts 添加 POST /api/rooms/join 路由** (AC: #1, #3, #4, #5)
  - [ ] 3.1 在已有的 `packages/server/src/routes/rooms.ts` 中新增 `POST /join`
  - [ ] 3.2 挂载 `authMiddleware`
  - [ ] 3.3 从 `req.body` 提取 `{ roomId, password }`
  - [ ] 3.4 使用 shared 的 `isValidRoomId()` / `isValidRoomPassword()` 校验输入格式，不合规则抛 `VALIDATION_ERROR` (400)
  - [ ] 3.5 调用 `roomService.joinRoom(req.user!.userId, req.user!.username, roomId, password)`
  - [ ] 3.6 返回 `res.status(200).json({ code: 200, data: result })`

- [ ] **Task 4: 创建 JoinRoomCard.vue 客户端组件** (AC: #6, #2)
  - [ ] 4.1 创建 `packages/client/src/renderer/src/features/room/JoinRoomCard.vue`
  - [ ] 4.2 卡片样式：bg #161b22, border #30363d, 圆角 8px, hover 整卡片 bg 变 #1c2333
  - [ ] 4.3 房号输入框：限定 4-6 位数字，placeholder "输入房间号"，inputmode="numeric"
  - [ ] 4.4 密码输入框：限定 4-8 位数字，placeholder "输入房间密码"，inputmode="numeric"
  - [ ] 4.5 加入按钮：BaseButton variant="primary"（绿色 #238636），loading 态防重复提交
  - [ ] 4.6 调用 `apiClient.post('/api/rooms/join', { roomId, password })` 发起请求
  - [ ] 4.7 成功后：
    - 更新 `roomStore`：roomId、isHost=false、hostUsername、members
    - 获取 `useWebSocket().socket` 实例，emit `SOCKET_EVENTS.ROOM_JOIN`
    - Toast "加入房间成功"
    - `router.replace('/battle')`
  - [ ] 4.8 失败处理：Toast 显示服务端返回的 `message`（axios 拦截器已处理）
  - [ ] 4.9 输入校验：onBlur 使用 shared 的 `isValidRoomId()` / `isValidRoomPassword()` 校验，不合规显示内联错误文字

- [ ] **Task 5: 更新 LobbyPage.vue 集成 JoinRoomCard** (AC: #6)
  - [ ] 5.1 替换"加入房间"占位 div 为 `<JoinRoomCard />`
  - [ ] 5.2 导入 JoinRoomCard 组件

- [ ] **Task 6: 更新 roomStore 支持加入** (AC: #2)
  - [ ] 6.1 确认 Story 3.3 已添加的 `isHost`、`hostUsername`、`password` 字段和 `setRoom` action
  - [ ] 6.2 扩充 roomStore：添加 `setJoinedRoom(data: { roomId, hostUsername, members })` action，设置 `isHost = false`
  - [ ] 6.3 确认 `members` 类型为 `RoomMember[]`（从 `@drug-tracker/shared` 导入）

- [ ] **Task 7: 更新 roomHandler.ts — grid TTL 联动刷新** (AC: #1)
  - [ ] 7.1 在 `room:join` handler 中，`socket.join()` 成功后，增加 grid TTL 刷新：
    - `const gridExists = await redisClient.exists(\`room:${roomId}:grid\`)`
    - `if (gridExists) await redisClient.expire(\`room:${roomId}:grid\`, ROOM_TTL_SECONDS)`

- [ ] **Task 8: 服务端测试** (AC: #1, #3, #4, #5)
  - [ ] 8.1 在已有的 `packages/server/src/services/roomService.test.ts` 中追加 joinRoom 测试
  - [ ] 8.2 测试：成功加入房间 → members 数组包含新成员，TTL 刷新
  - [ ] 8.3 测试：房号不存在 → 抛出 ROOM_NOT_FOUND (404)
  - [ ] 8.4 测试：密码错误 → 抛出 ROOM_PASSWORD_INVALID (401)
  - [ ] 8.5 测试：房间已满 8 人 → 抛出 ROOM_FULL (403)
  - [ ] 8.6 测试：幂等加入（userId 已在 members 中）→ 返回成功，members 数量不变
  - [ ] 8.7 测试：grid key 存在时 TTL 同步刷新
  - [ ] 8.8 测试：房间 status !== 'active' → 抛出 ROOM_NOT_FOUND
  - [ ] 8.9 在已有的 `packages/server/src/routes/rooms.test.ts` 中追加路由测试
  - [ ] 8.10 测试：POST /api/rooms/join — 未鉴权返回 401
  - [ ] 8.11 测试：POST /api/rooms/join — 格式校验失败（roomId/password 非数字）返回 400
  - [ ] 8.12 测试：POST /api/rooms/join — 成功加入返回 200 + 正确响应体

- [ ] **Task 9: 客户端测试** (AC: #6)
  - [ ] 9.1 创建 `packages/client/src/renderer/src/features/room/JoinRoomCard.test.ts`
  - [ ] 9.2 测试：组件正常渲染（房号、密码输入框、加入按钮）
  - [ ] 9.3 测试：输入校验（非数字/长度不符 → 显示错误提示）
  - [ ] 9.4 测试：点击加入 → loading 态 → 成功后调用 router.replace('/battle')

## Dev Notes

### Story 3.3 提供的关键基础设施（直接复用，禁止重复实现）

| 已有组件 | 位置 | 用途 |
|---------|------|------|
| `roomService.ts` | `server/src/services/roomService.ts` | Story 3.3 创建：含 `createRoom`、`findUserActiveRoom`、`generateRoomId`、`RoomExistsError` |
| `roomHandler.ts` | `server/src/socket/handlers/roomHandler.ts` | Story 3.3 创建：含 `room:join` Socket 事件处理（成员资格校验 + 广播 MEMBER_JOINED） |
| `rooms.ts` 路由 | `server/src/routes/rooms.ts` | Story 3.3 实现：含 `POST /api/rooms` 创建房间路由 |
| `socketAuth` 中间件 | `server/src/socket/middleware/socketAuth.ts` | Socket 连接认证，`socket.data` 已绑定 userId/username |
| `authMiddleware` | `server/src/middleware/authMiddleware.ts` | REST JWT 鉴权，`req.user` 包含 userId/username/isVip |
| `AppError` | `server/src/middleware/errorHandler.ts` | 统一错误响应 `{ code, error, message }` |
| `useWebSocket` | `client/src/renderer/src/shared/composables/useWebSocket.ts` | 已有 socket 实例和 connect/disconnect |
| `apiClient` | `client/src/renderer/src/shared/composables/useApi.ts` | Axios 实例，已含 Auth header 注入和 401 拦截 |
| `useToast` | `client/src/renderer/src/shared/composables/useToast.ts` | Toast 通知（success/error/info） |
| `BaseButton` | `client/src/renderer/src/shared/components/BaseButton.vue` | 三级按钮组件（primary/secondary/text） |
| `useRoomStore` | `client/src/renderer/src/stores/room.ts` | Story 3.3 扩充：含 roomId/isHost/hostUsername/password/members 和 setRoom/clearRoom |
| `useAuthStore` | `client/src/renderer/src/stores/auth.ts` | 含 isVip getter、token、userId |
| `SOCKET_EVENTS` | `shared/src/constants/socketEvents.ts` | ROOM_JOIN='room:join'、MEMBER_JOINED='member:joined'（3.3 新增）、ERROR_ROOM='error:room' |
| `ErrorCode` | `shared/src/constants/errorCodes.ts` | ROOM_NOT_FOUND、ROOM_FULL、ROOM_PASSWORD_INVALID、VIP_REQUIRED |
| `redisClient` | `server/src/config/redis.ts` | ioredis 客户端 |
| `isValidRoomId` | `shared/src/utils/validators.ts` | 校验房间号 4-6 位纯数字 |
| `isValidRoomPassword` | `shared/src/utils/validators.ts` | 校验房间密码 4-8 位纯数字 |

### Redis 房间数据结构（Story 3.3 已建立）

```
Key: room:{roomId}:meta
Type: Hash
Fields:
  hostId: string (用户 ID 字符串化)
  hostUsername: string
  password: string (4-8 位数字)
  status: "active" | "dissolved"
  createdAt: ISO 8601 string
  members: JSON 字符串（成员数组 [{ userId, username, isHost }]）
TTL: EXPIRE 7200 (ROOM_TTL_SECONDS)

Key: room:{roomId}:grid
Type: Hash（由 HINCRBY 按需自动创建，本 Story 不操作此 key，仅刷新其 TTL）
TTL: EXPIRE 7200 (ROOM_TTL_SECONDS)
```

### joinRoom 服务端核心实现

```typescript
// packages/server/src/services/roomService.ts（在已有文件中追加）
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import {
  ErrorCode, ROOM_TTL_SECONDS, MAX_ROOM_MEMBERS,
  isValidRoomId, isValidRoomPassword,
} from '@drug-tracker/shared'
import type { RoomMember } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

export async function joinRoom(
  userId: number,
  username: string,
  roomId: string,
  password: string,
): Promise<{ roomId: string; hostUsername: string; members: RoomMember[] }> {
  // 1. 读取房间元数据
  const meta = await redisClient.hgetall(`room:${roomId}:meta`)
  if (!meta || !meta.status || meta.status !== 'active') {
    throw new AppError(404, ErrorCode.ROOM_NOT_FOUND, '房间不存在，请确认房号')
  }

  // 2. 验证密码
  if (meta.password !== password) {
    throw new AppError(401, ErrorCode.ROOM_PASSWORD_INVALID, '密码不正确')
  }

  // 3. 解析成员列表
  const members: RoomMember[] = meta.members
    ? JSON.parse(meta.members)
    : []

  // 4. 幂等处理：已在房间中 → 直接返回
  const alreadyMember = members.some(m => m.userId === userId)
  if (alreadyMember) {
    return { roomId, hostUsername: meta.hostUsername, members }
  }

  // 5. 检查人数上限
  if (members.length >= MAX_ROOM_MEMBERS) {
    throw new AppError(403, ErrorCode.ROOM_FULL, `当前房间已满 ${MAX_ROOM_MEMBERS} 人，无法加入`)
  }

  // 6. 添加成员
  members.push({ userId, username, isHost: false })
  await redisClient.hset(`room:${roomId}:meta`, 'members', JSON.stringify(members))

  // 7. 刷新 meta TTL
  await redisClient.expire(`room:${roomId}:meta`, ROOM_TTL_SECONDS)

  // 8. TTL 联动：若 grid key 存在，同步刷新
  const gridExists = await redisClient.exists(`room:${roomId}:grid`)
  if (gridExists) {
    await redisClient.expire(`room:${roomId}:grid`, ROOM_TTL_SECONDS)
  }

  logger.info('User joined room', { roomId, userId, username, memberCount: members.length })

  return { roomId, hostUsername: meta.hostUsername, members }
}
```

### routes/rooms.ts 路由追加

```typescript
// 在 packages/server/src/routes/rooms.ts 已有的 POST / 路由之后追加

import { joinRoom } from '../services/roomService.js'
import { isValidRoomId, isValidRoomPassword, ErrorCode } from '@drug-tracker/shared'

// POST /api/rooms/join — 加入房间
router.post('/join',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { roomId, password } = req.body as { roomId?: string; password?: string }

      // 输入格式校验
      if (!roomId || !isValidRoomId(roomId)) {
        throw new AppError(400, ErrorCode.VALIDATION_ERROR, '房间号须为 4-6 位数字')
      }
      if (!password || !isValidRoomPassword(password)) {
        throw new AppError(400, ErrorCode.VALIDATION_ERROR, '房间密码须为 4-8 位数字')
      }

      const result = await joinRoom(
        req.user!.userId,
        req.user!.username,
        roomId,
        password,
      )

      res.status(200).json({ code: 200, data: result })
    } catch (err) {
      next(err)
    }
  },
)
```

### roomHandler.ts 修改要点（grid TTL 联动）

```typescript
// 在已有的 room:join handler 中，socket.join 成功后追加：

// 刷新 meta TTL（已有代码）
await redisClient.expire(`room:${roomId}:meta`, ROOM_TTL_SECONDS)

// 🆕 TTL 联动：若 grid key 存在，同步刷新（Story 3.4 新增）
const gridExists = await redisClient.exists(`room:${roomId}:grid`)
if (gridExists) {
  await redisClient.expire(`room:${roomId}:grid`, ROOM_TTL_SECONDS)
}
```

### JoinRoomCard.vue 实现

```vue
<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import { apiClient } from '@/shared/composables/useApi'
import { useToast } from '@/shared/composables/useToast'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoomStore } from '@/stores/room'
import {
  SOCKET_EVENTS,
  isValidRoomId,
  isValidRoomPassword,
  ROOM_ID_MIN_LENGTH, ROOM_ID_MAX_LENGTH,
  ROOM_PASSWORD_MIN_LENGTH, ROOM_PASSWORD_MAX_LENGTH,
} from '@drug-tracker/shared'
import type { ApiResponse, RoomMember } from '@drug-tracker/shared'
import router from '@/router'

const roomId = ref('')
const password = ref('')
const roomIdError = ref('')
const passwordError = ref('')
const isJoining = ref(false)
const toast = useToast()
const { socket } = useWebSocket()
const roomStore = useRoomStore()

function validateRoomId(): boolean {
  if (!roomId.value) {
    roomIdError.value = '请输入房间号'
    return false
  }
  if (!isValidRoomId(roomId.value)) {
    roomIdError.value = `房间号须为 ${ROOM_ID_MIN_LENGTH}-${ROOM_ID_MAX_LENGTH} 位数字`
    return false
  }
  roomIdError.value = ''
  return true
}

function validatePassword(): boolean {
  if (!password.value) {
    passwordError.value = '请输入房间密码'
    return false
  }
  if (!isValidRoomPassword(password.value)) {
    passwordError.value = `密码须为 ${ROOM_PASSWORD_MIN_LENGTH}-${ROOM_PASSWORD_MAX_LENGTH} 位纯数字`
    return false
  }
  passwordError.value = ''
  return true
}

async function handleJoin() {
  const roomIdValid = validateRoomId()
  const passwordValid = validatePassword()
  if (!roomIdValid || !passwordValid) return
  if (isJoining.value) return

  isJoining.value = true
  try {
    const res = await apiClient.post<ApiResponse<{
      roomId: string
      hostUsername: string
      members: RoomMember[]
    }>>('/api/rooms/join', {
      roomId: roomId.value,
      password: password.value,
    })

    const data = res.data.data

    // 更新 roomStore
    roomStore.setJoinedRoom({
      roomId: data.roomId,
      hostUsername: data.hostUsername,
      members: data.members,
    })

    // 加入 Socket.io Room
    if (socket.value) {
      socket.value.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId: data.roomId })
    }

    toast.success('加入房间成功')
    router.replace('/battle')
  } catch (err: unknown) {
    // axios 拦截器已将 message 设为服务端返回的中文提示
    const error = err as Error
    toast.error(error.message)
  } finally {
    isJoining.value = false
  }
}
</script>

<template>
  <div
    class="w-64 rounded-lg p-6 flex flex-col gap-4 transition-colors duration-200"
    style="background: #161b22; border: 1px solid #30363d;"
    @mouseenter="($event.currentTarget as HTMLElement).style.background = '#1c2333'"
    @mouseleave="($event.currentTarget as HTMLElement).style.background = '#161b22'"
  >
    <h3 class="text-center font-medium" style="color: #e6edf3; font-size: 16px;">
      加入房间
    </h3>

    <!-- 房间号输入 -->
    <div>
      <input
        v-model="roomId"
        type="text"
        inputmode="numeric"
        :maxlength="ROOM_ID_MAX_LENGTH"
        placeholder="输入房间号"
        class="w-full px-3 py-2 rounded-md text-sm outline-none"
        style="background: #0d1117; border: 1px solid #30363d; color: #e6edf3;"
        @blur="validateRoomId"
        @input="roomIdError = ''"
      />
      <p v-if="roomIdError" class="mt-1 text-xs" style="color: #f44336;">
        {{ roomIdError }}
      </p>
    </div>

    <!-- 密码输入 -->
    <div>
      <input
        v-model="password"
        type="text"
        inputmode="numeric"
        :maxlength="ROOM_PASSWORD_MAX_LENGTH"
        placeholder="输入房间密码"
        class="w-full px-3 py-2 rounded-md text-sm outline-none"
        style="background: #0d1117; border: 1px solid #30363d; color: #e6edf3;"
        @blur="validatePassword"
        @input="passwordError = ''"
      />
      <p v-if="passwordError" class="mt-1 text-xs" style="color: #f44336;">
        {{ passwordError }}
      </p>
    </div>

    <BaseButton
      variant="primary"
      :loading="isJoining"
      :disabled="!roomId || !password"
      @click="handleJoin"
    >
      加入房间
    </BaseButton>
  </div>
</template>
```

### LobbyPage.vue 修改要点

```vue
<!-- 替换右侧的"加入房间"占位 div -->
<!-- 旧代码（Story 3.2 占位）：-->
<!-- <div class="w-64 h-48 ...">加入房间</div> -->

<!-- 新代码： -->
<JoinRoomCard />
```

需要 import：
```typescript
import JoinRoomCard from './JoinRoomCard.vue'
```

**注意：** "创建房间"占位卡片已在 Story 3.3 替换为 `<CreateRoomCard v-if="authStore.isVip" />`，本 Story 不碰。

### roomStore 扩充要点

```typescript
// packages/client/src/renderer/src/stores/room.ts
// 在 Story 3.3 已有的基础上追加

import type { RoomMember } from '@drug-tracker/shared'

// Story 3.3 已添加的字段和 actions:
// - isHost, hostUsername, password 字段
// - setRoom(roomId, isHost, password?) action
// - clearRoom() action

// 🆕 Story 3.4 新增 action:
function setJoinedRoom(data: {
  roomId: string
  hostUsername: string
  members: RoomMember[]
}) {
  roomId.value = data.roomId
  isHost.value = false
  hostUsername.value = data.hostUsername
  members.value = data.members
}
```

### 客户端项目路径（关键前缀）

**所有渲染进程代码位于：** `packages/client/src/renderer/src/`

```
renderer/src/
├── features/room/
│   ├── LobbyPage.vue           # 🔧 修改：替换加入房间占位为 JoinRoomCard
│   ├── JoinRoomCard.vue        # 🆕 加入房间卡片
│   ├── CreateRoomCard.vue      # ✅ 已有（Story 3.3）
│   └── UserProfilePanel.vue    # ✅ 已有（Story 3.2）
├── shared/composables/
│   ├── useWebSocket.ts         # ✅ 已有（取 socket 实例 emit room:join）
│   └── useApi.ts               # ✅ 已有（发 POST /api/rooms/join）
├── stores/
│   └── room.ts                 # 🔧 修改：追加 setJoinedRoom action
└── router/
    └── index.ts                # ✅ 已有（/battle 路由已配置）
```

### 服务端项目路径

```
packages/server/src/
├── routes/
│   └── rooms.ts                # 🔧 修改：追加 POST /join 路由
├── services/
│   └── roomService.ts          # 🔧 修改：追加 joinRoom 函数
├── socket/
│   └── handlers/
│       └── roomHandler.ts      # 🔧 修改：追加 grid TTL 联动刷新
└── config/
    └── redis.ts                # ✅ 已有（直接使用 redisClient）
```

### 架构约束清单（必须遵守）

1. **Redis Hash 存储：** 房间元数据使用 `HGETALL`/`HSET` 操作 Hash 结构，**不是** `SET` JSON 字符串
2. **禁止操作 grid key：** `room:{id}:grid` 的内容由后续 HINCRBY 操作管理，本 Story 仅刷新其 TTL
3. **TTL 联动：** 加入房间时必须同步刷新 meta 和 grid（如存在）的 TTL，使用 `ROOM_TTL_SECONDS`（7200）
4. **错误格式：** 使用 `AppError(code, ErrorCode.XXX, '中文消息')`，通过统一 errorHandler 输出
5. **import 路径：** 服务端所有本地 import 带 `.js` 后缀（ESM `"type": "module"`）
6. **TypeScript 严格模式：** 禁止 `any`
7. **Socket 事件名：** 使用 `SOCKET_EVENTS` 常量，禁止硬编码字符串
8. **测试共置：** 测试文件与源文件同目录
9. **共享类型：** 从 `@drug-tracker/shared` 导入类型和常量，禁止在 server/client 中重复定义
10. **路径别名：** 客户端使用 `@/` 引用 `src/renderer/src/`
11. **API 前缀：** REST 路由挂载在 `/api` 下，join 路由为 `/api/rooms/join`
12. **输入校验：** 使用 shared 的 `isValidRoomId()` / `isValidRoomPassword()` 校验，禁止重复写正则
13. **组件风格：** Vue 3 SFC + `<script setup lang="ts">` + Tailwind 布局 + 内联 style 精确色值
14. **密码明文比对：** 房间密码是短数字密码（非用户账号密码），在 Redis Hash 中明文存储，比对时直接 `===`

### 反模式（禁止）

- ❌ 使用 `SET room:{id}:meta` 存 JSON 字符串（必须用 Hash：HSET/HGET/HGETALL）
- ❌ 加入房间时修改 `room:{id}:grid` 的内容（仅刷新 TTL，不碰数据）
- ❌ 硬编码 Socket 事件名 `'room:join'`（必须用 `SOCKET_EVENTS.ROOM_JOIN`）
- ❌ 在 JoinRoomCard 中直接操作 axios（必须用已有的 `apiClient`）
- ❌ 在 joinRoom 中重新实现 JWT 验证（authMiddleware 已处理）
- ❌ 使用 `window.alert` 或 `window.confirm`（Electron 阻塞渲染进程）
- ❌ import 本地模块时漏掉 `.js` 后缀（ESM 必须）
- ❌ 在 validators.ts 中重复定义房间号/密码的正则（已有 `isValidRoomId` / `isValidRoomPassword`）
- ❌ 在客户端使用 `useRouter()` 获取 router（当前项目使用 `import router from '@/router'` 直接导入）
- ❌ 加入房间时不刷新 grid TTL（若 grid 存在但 meta 续命了，grid 会提前过期导致数据丢失）
- ❌ 密码使用 bcrypt 哈希比对（房间密码是 4-8 位短数字，非账号密码，明文比对即可）
- ❌ 不做幂等处理就返回错误（用户断线重连时会重复调用 join，必须幂等）
- ❌ 在 Socket `room:join` handler 中不校验 meta.members 成员资格（Story 3.3 补丁 1 安全红线：REST 负责写入成员，Socket 负责校验成员资格，双通道防线缺一不可）

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **3.5（网络状态+断线重连）** | 加入房间后建立的 Socket Room 和 roomStore 状态 |
| **3.6（踢人管理）** | 复用 joinRoom 的 members 操作逻辑，需增加 kicked 成员检查（FR-206：被踢者本局无法再次加入） |
| **5.x（记药面板）** | 加入房间后跳转的 /battle 页面需要 roomStore 中的 roomId 和 members |

### 设计色值速查表

| 用途 | 色值 |
|------|------|
| 页面背景 | #0d1117 |
| 卡片背景 | #161b22 |
| 卡片悬浮背景 | #1c2333 |
| 边框 | #30363d |
| 主要文字 | #e6edf3 |
| 次要文字 | #8b949e |
| Primary 按钮（加入） | #238636 |
| Error 文字 | #f44336 |
| 输入框背景 | #0d1117 |

### Project Structure Notes

- 所有新增文件和修改均在 `drug-tracker/packages/` monorepo 结构下
- shared 包修改后需确认 `pnpm build --filter @drug-tracker/shared` 能正常编译（若使用 watch mode 则自动）
- 客户端 import 使用 `@/` 路径别名，指向 `src/renderer/src/`
- 服务端 import 使用 `.js` 后缀（ESM 模块规范）

### References

- [Source: epics.md#Story 3.4 — 加入房间（服务端 + 客户端）]
- [Source: 3-3-create-room-server-and-client.md — roomService、roomHandler、rooms 路由、Redis 数据结构]
- [Source: shared/src/constants/errorCodes.ts — ROOM_NOT_FOUND、ROOM_FULL、ROOM_PASSWORD_INVALID]
- [Source: shared/src/constants/limits.ts — MAX_ROOM_MEMBERS、ROOM_TTL_SECONDS]
- [Source: shared/src/utils/validators.ts — isValidRoomId、isValidRoomPassword]
- [Source: shared/src/constants/socketEvents.ts — ROOM_JOIN、MEMBER_JOINED、ERROR_ROOM]
- [Source: architecture.md#Redis 数据结构 — room:{id}:meta Hash 结构 + grid TTL 联动]
- [Source: ux-design-specification.md#UX-DR11 — JoinRoomCard.vue 组件规格]
- [Source: ux-design-specification.md#UX-DR28 — Loading 状态 "正在加入房间..."]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

N/A

### Completion Notes List

- Story 3.4 大部分已由 3.5/3.6 跳跃实现完成（joinRoom service、POST /join 路由、JoinRoomCard.vue）
- 本次补充：joinRoom 返回值增加 hostUsername 字段
- JoinRoomCard.vue 改用 roomStore.setJoinedRoom() 以正确设置 hostUsername
- ROOM_JOIN socket handler 已在 Story 3.3 实现中包含 grid TTL 联动刷新
- JoinRoomResponse 类型已在 Story 3.3 的 shared 类型扩充中添加
- 全量回归零失败（Server 353 pass + Client 366 pass）

### File List

- packages/server/src/services/roomService.ts (修改：joinRoom 返回值增加 hostUsername)
- packages/client/src/renderer/src/features/room/JoinRoomCard.vue (修改：使用 setJoinedRoom)
- packages/server/src/services/roomService.test.ts (修改：validMeta 增加 hostUsername, 断言更新)
- packages/client/src/renderer/src/features/room/JoinRoomCard.test.ts (修改：mock 响应体增加 hostUsername)
