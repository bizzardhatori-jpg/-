# Story 3.3: 创建房间（服务端 + 客户端）

Status: done

## Story

As a VIP 玩家,
I want 创建一个带密码的私密房间并邀请队友,
So that 我的队伍可以在专属房间里实时记药。

## Acceptance Criteria

1. **AC-1: VIP 用户创建房间**
   Given VIP 用户点击"创建房间"
   When 请求 `POST /api/rooms`（含 password，需 JWT 鉴权 + VIP 校验）
   Then 服务端生成唯一数字房号（4-6 位），在 Redis 中创建 `room:{id}:meta`（Hash 结构）
   And 设置 `EXPIRE room:{id}:meta 7200`（2 小时 TTL）
   And **严禁**预先初始化 `room:{id}:grid`，网格数据由后续 `HINCRBY` 操作按需自动创建
   And 返回 `{ code: 201, data: { roomId, password } }`

2. **AC-2: 创建成功后加入 Socket Room**
   Given 创建成功后
   When 客户端收到 REST 201 响应
   Then 客户端通过 Socket.io `socket.emit('room:join', { roomId })` 加入 Socket Room
   And 服务端将房主加入 Socket.io Room，广播 `room:joined`（ROOM_JOINED）给房间
   And 客户端更新 roomStore 并跳转至战斗面板

3. **AC-3: 同一 VIP 账号已有活跃房间**
   Given 同一 VIP 账号已有一个活跃房间
   When 尝试再次创建房间（FR-201）
   Then 返回 `{ code: 409, error: "ROOM_EXISTS", message: "您已有一个进行中的房间" }`

4. **AC-4: 非 VIP 用户拒绝创建**
   Given 非 VIP 用户尝试创建房间
   When 调用创建 API
   Then 返回 `{ code: 403, error: "VIP_REQUIRED", message: "需要 VIP 权限才能创建房间" }`

5. **AC-5: CreateRoomCard.vue 渲染（UX-DR12）**
   Given 当前用户为 VIP
   When CreateRoomCard 组件渲染
   Then 显示房间密码输入框（4-8 位数字）+ 创建按钮
   And 非 VIP 用户不显示此卡片（v-if 控制）

6. **AC-6: 创建成功后复制房间信息**
   Given 房间创建成功后进入战斗面板
   When 界面提供"复制房间信息"按钮（FR-204）
   Then 点击自动生成标准文案存入剪贴板：`【记药辅助】房间已建好，房号: {房号}，密码: {密码}。`
   And 成功 Toast 提示"房间创建成功"

## Tasks / Subtasks

- [ ] **Task 1: 更新 shared 包常量和类型** (AC: #1, #3)
  - [ ] 1.1 在 `errorCodes.ts` 添加 `ROOM_EXISTS = 'ROOM_EXISTS'`（房间错误区域）
  - [ ] 1.2 在 `socketEvents.ts` 添加 `MEMBER_JOINED: 'member:joined'`（服务端→客户端通知，广播新成员加入事件）
  - [ ] 1.3 扩充 `types/room.ts` 中的 `RoomMeta` 接口，添加 `hostUsername`、`password`（服务端内部用）、`status`、`members` 字段
  - [ ] 1.4 在 `types/room.ts` 新增 `CreateRoomRequest`、`CreateRoomResponse`、`RoomJoinPayload` 类型

- [ ] **Task 2: 创建 roomService.ts 服务端核心逻辑** (AC: #1, #3, #4)
  - [ ] 2.1 创建 `packages/server/src/services/roomService.ts`
  - [ ] 2.2 实现 `generateRoomId()`：生成 4-6 位唯一数字房号，通过 Redis `EXISTS room:{id}:meta` 校验唯一性，最多重试 10 次
  - [ ] 2.3 实现 `createRoom(userId, username, password)`：
    - 校验密码格式（4-8 位数字）
    - **通过 O(1) 反向映射 key `user:{userId}:activeRoom` 检查该用户是否已有活跃房间**（补丁 2：禁用 SCAN），若有且 meta 仍存在则抛 `ROOM_EXISTS`（**必须携带已存在的 roomId**，详见补丁 3）
    - 生成房号（**使用 `crypto.randomInt`**，禁止 `Math.random`，详见补丁 4），`HSET room:{id}:meta` 写入字段
    - `EXPIRE room:{id}:meta 7200`
    - **写入反向映射 key**：`SET user:{userId}:activeRoom roomId EX 7200`（TTL 与 room:meta 保持一致）
    - 返回 `{ roomId, password }`
  - [ ] 2.4 实现 `findUserActiveRoom(userId)`：通过 `GET user:{userId}:activeRoom` O(1) 查找，若 key 存在但对应 meta 已过期则清理孤儿 key

- [ ] **Task 3: 创建 rooms.ts REST 路由** (AC: #1, #3, #4)
  - [ ] 3.1 修改 `packages/server/src/routes/rooms.ts`
  - [ ] 3.2 `POST /api/rooms`：
    - 挂载 `authMiddleware`
    - 校验 `req.user!.isVip`，否则抛 `AppError(403, VIP_REQUIRED)`
    - 调用 `roomService.createRoom()`
    - **409 ROOM_EXISTS 时必须返回已存在的 `roomId`**（补丁 3：防止状态孤岛锁死用户）：`res.status(409).json({ code: 409, error: 'ROOM_EXISTS', message: '...', data: { roomId } })`
    - 成功返回 `res.status(201).json({ code: 201, data: { roomId, password } })`
  - [ ] 3.3 在 `app.ts` 中注册路由：`import roomsRouter` → `app.use('/api/rooms', roomsRouter)`

- [ ] **Task 4: 创建 roomHandler.ts Socket 事件处理** (AC: #2)
  - [ ] 4.1 创建 `packages/server/src/socket/handlers/roomHandler.ts`
  - [ ] 4.2 实现 `handleRoomJoin(socket, { roomId })`：
    - 从 Redis 读取 `room:{roomId}:meta`，验证房间存在且 status=active
    - **🚨 安全红线（补丁 1）：** 验证 `socket.data.userId` 是否在 `meta.members` 列表中。**这是防止恶意客户端跳过 REST 密码验证直接通过 Socket 穿透进入任何房间的最后防线！** 未通过则 emit `ERROR_ROOM` 并 return
    - `socket.join(roomId)` 加入 Socket.io Room
    - 广播 `SOCKET_EVENTS.MEMBER_JOINED` 给房间：`{ userId, username, isHost }`
    - **刷新 TTL**：`EXPIRE room:{roomId}:meta 7200`
  - [ ] 4.3 导出 `registerRoomHandlers(socket)` 函数
  - [ ] 4.4 在 `socket/index.ts` 的 connection 事件中调用 `registerRoomHandlers(socket)` 注册事件监听

- [ ] **Task 5: 创建 CreateRoomCard.vue 客户端组件** (AC: #5)
  - [ ] 5.1 创建 `packages/client/src/renderer/src/features/room/CreateRoomCard.vue`
  - [ ] 5.2 卡片样式：bg #161b22, border #30363d, 圆角 8px, hover border #58a6ff
  - [ ] 5.3 密码输入框：限定 4-8 位数字，placeholder "设置房间密码（4-8位数字）"
  - [ ] 5.4 创建按钮：使用 BaseButton variant="primary"，loading 态防重复提交
  - [ ] 5.5 调用 `apiClient.post('/api/rooms', { password })` 发起创建请求
  - [ ] 5.6 创建成功后：
    - 获取 `useWebSocket().socket` 实例，emit `SOCKET_EVENTS.ROOM_JOIN`
    - 更新 `roomStore`（roomId、isHost=true 等）
    - Toast "房间创建成功"
    - `router.replace('/battle')`
  - [ ] 5.7 创建失败：Toast 显示服务端返回的 `message`（axios 拦截器已处理）
  - [ ] 5.8 **409 ROOM_EXISTS 自愈处理（补丁 3）：** 捕获 `err.response.data.error === 'ROOM_EXISTS'` 时，从 `err.response.data.data.roomId` 取出已存在房号，Toast 提示"检测到进行中的房间 {roomId}，正在为您重新连接..."，自动更新 roomStore + emit `room:join` + 跳转 `/battle`
  - [ ] 5.9 输入校验：onBlur 校验密码格式，不合规时显示内联错误文字

- [ ] **Task 6: 更新 LobbyPage.vue 集成 CreateRoomCard** (AC: #5)
  - [ ] 6.1 在右侧主区替换"创建房间"占位 div 为 `<CreateRoomCard v-if="authStore.isVip" />`
  - [ ] 6.2 导入 CreateRoomCard 组件

- [ ] **Task 7: 更新 room.ts Store** (AC: #2)
  - [ ] 7.1 扩充 `useRoomStore`：添加 `isHost`、`password`、`hostUsername` 字段
  - [ ] 7.2 添加 `setRoom(roomId, isHost, password?)` action
  - [ ] 7.3 添加 `clearRoom()` action 清理房间状态
  - [ ] 7.4 在 `useWebSocket` 中监听 `SOCKET_EVENTS.MEMBER_JOINED` 事件，更新 roomStore.members

- [ ] **Task 8: 服务端测试** (AC: #1, #3, #4)
  - [ ] 8.1 创建 `packages/server/src/services/roomService.test.ts`
  - [ ] 8.2 测试：VIP 用户成功创建房间 → Redis 中 meta key 存在，字段正确，**user:{id}:activeRoom 反向映射 key 存在**
  - [ ] 8.3 测试：同一用户重复创建 → 抛出 ROOM_EXISTS **且携带已存在 roomId**
  - [ ] 8.4 测试：房号生成唯一性（mock Redis EXISTS）
  - [ ] 8.5 测试：`findUserActiveRoom` — activeRoom key 存在但 meta 已过期 → 清理孤儿 key 并返回 null
  - [ ] 8.6 创建 `packages/server/src/routes/rooms.test.ts`
  - [ ] 8.7 测试：POST /api/rooms — 非 VIP 返回 403
  - [ ] 8.8 测试：POST /api/rooms — VIP 成功返回 201 + roomId
  - [ ] 8.9 测试：POST /api/rooms — 密码格式校验失败返回 400
  - [ ] 8.10 测试：POST /api/rooms — 409 ROOM_EXISTS 返回体包含 `data.roomId`
  - [ ] 8.11 创建 `packages/server/src/socket/handlers/roomHandler.test.ts`
  - [ ] 8.12 测试：非成员发送 room:join → 收到 ERROR_ROOM 拒绝（补丁 1 安全校验）
  - [ ] 8.13 测试：成员发送 room:join → 成功加入 Socket Room

- [ ] **Task 9: 客户端测试** (AC: #5)
  - [ ] 9.1 创建 `packages/client/src/renderer/src/features/room/CreateRoomCard.test.ts`
  - [ ] 9.2 测试：VIP 用户看到卡片渲染
  - [ ] 9.3 测试：密码校验（非数字/长度不符 → 显示错误）
  - [ ] 9.4 测试：点击创建 → loading 态 → 成功后调用 router.replace

## Dev Notes

### Story 3.1 / 3.2 提供的关键基础设施（直接复用，禁止重复实现）

| 已有组件 | 位置 | 用途 |
|---------|------|------|
| `socketAuth` 中间件 | `server/src/socket/middleware/socketAuth.ts` | Socket 连接认证，`socket.data` 已绑定 userId/username |
| `authMiddleware` | `server/src/middleware/authMiddleware.ts` | REST JWT 鉴权，`req.user` 包含 userId/username/isVip |
| `AppError` | `server/src/middleware/errorHandler.ts` | 统一错误响应 `{ code, error, message }` |
| `useWebSocket` | `client/src/renderer/src/shared/composables/useWebSocket.ts` | 已有 socket 实例和 connect/disconnect |
| `apiClient` | `client/src/renderer/src/shared/composables/useApi.ts` | Axios 实例，已含 Auth header 注入和 401 拦截 |
| `useToast` | `client/src/renderer/src/shared/composables/useToast.ts` | Toast 通知 |
| `BaseButton` | `client/src/renderer/src/shared/components/BaseButton.vue` | 三级按钮组件（Story 3.2 创建） |
| `LoadingSpinner` | `client/src/renderer/src/shared/components/LoadingSpinner.vue` | 全屏 loading（Story 3.2 创建） |
| `useRoomStore` | `client/src/renderer/src/stores/room.ts` | 骨架 Store，含 roomId/members/connectionStatus |
| `useAuthStore` | `client/src/renderer/src/stores/auth.ts` | 含 isVip getter、token、userId |
| `SOCKET_EVENTS` | `shared/src/constants/socketEvents.ts` | 已有 ROOM_JOIN='room:join'、ROOM_JOINED='room:joined' |
| `ErrorCode` | `shared/src/constants/errorCodes.ts` | 已有 VIP_REQUIRED、ROOM_NOT_FOUND 等 |
| `redisClient` | `server/src/config/redis.ts` | ioredis 客户端 |
| `getIO()` | `server/src/config/socketInstance.ts` | Socket.io Server 实例获取 |

### Redis 房间数据结构（architecture.md 规定）

```
Key: room:{roomId}:meta
Type: Hash
Fields:
  hostId: number (用户 ID)
  hostUsername: string
  password: string (4-8 位数字)
  status: "active" | "dissolved"
  createdAt: ISO 8601 string
  members: JSON 字符串（成员数组 [{ userId, username, isHost }]）
TTL: EXPIRE 7200 (ROOM_TTL_SECONDS)

⚠️ 严禁初始化 room:{roomId}:grid！
网格 key 由后续 HINCRBY 操作按需自动创建。
```

### Redis 反向映射 key（补丁 2 新增）

```
Key: user:{userId}:activeRoom
Type: String
Value: roomId (例如 "1234")
TTL: EX 7200 (与 room:meta 保持一致)

用途：O(1) 查找用户是否已有活跃房间，替代 O(N) 的 SCAN 遍历。
生命周期：创建房间时写入，房间解散/TTL 过期后由 findUserActiveRoom 惰性清理。
```

### 房号生成算法

```typescript
// packages/server/src/services/roomService.ts
import { randomInt } from 'node:crypto'
import { redisClient } from '../config/redis.js'
import { ROOM_ID_MIN_LENGTH, ROOM_ID_MAX_LENGTH } from '@drug-tracker/shared'

// 补丁 4：使用 crypto.randomInt（密码学安全随机数），禁止 Math.random
// 设置严格重试上限防止高峰期碰撞导致的 CPU 飙升
async function generateRoomId(): Promise<string> {
  for (let len = ROOM_ID_MIN_LENGTH; len <= ROOM_ID_MAX_LENGTH; len++) {
    const min = Math.pow(10, len - 1)  // 4位: 1000, 5位: 10000
    const max = Math.pow(10, len)       // 4位: 10000, 5位: 100000（randomInt 上界为开区间）
    for (let attempt = 0; attempt < 10; attempt++) {
      const id = String(randomInt(min, max))
      const exists = await redisClient.exists(`room:${id}:meta`)
      if (!exists) return id
    }
  }
  throw new AppError(500, ErrorCode.INTERNAL_ERROR, '房号生成失败，请稍后重试')
}
```

### roomService.ts 核心实现要点

```typescript
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import {
  ErrorCode, ROOM_TTL_SECONDS,
  ROOM_PASSWORD_MIN_LENGTH, ROOM_PASSWORD_MAX_LENGTH,
} from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

interface RoomMember {
  userId: number
  username: string
  isHost: boolean
}

// 补丁 3：自定义错误类，携带已存在的 roomId
export class RoomExistsError extends AppError {
  public readonly roomId: string
  constructor(roomId: string) {
    super(409, ErrorCode.ROOM_EXISTS, '您已有一个进行中的房间')
    this.roomId = roomId
  }
}

export async function createRoom(
  userId: number,
  username: string,
  password: string
): Promise<{ roomId: string; password: string }> {
  // 1. 密码格式校验
  const passwordRegex = new RegExp(
    `^\\d{${ROOM_PASSWORD_MIN_LENGTH},${ROOM_PASSWORD_MAX_LENGTH}}$`
  )
  if (!passwordRegex.test(password)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR,
      `房间密码须为 ${ROOM_PASSWORD_MIN_LENGTH}-${ROOM_PASSWORD_MAX_LENGTH} 位数字`)
  }

  // 2. 补丁 2：O(1) 反向映射检查（禁止 SCAN）
  const existingRoomId = await findUserActiveRoom(userId)
  if (existingRoomId) {
    // 补丁 3：抛出携带 roomId 的错误，路由层返回给客户端
    throw new RoomExistsError(existingRoomId)
  }

  // 3. 生成唯一房号（补丁 4：使用 crypto.randomInt）
  const roomId = await generateRoomId()

  // 4. 构建房间元数据
  const members: RoomMember[] = [{ userId, username, isHost: true }]
  const now = new Date().toISOString()

  // 5. 写入 Redis Hash
  await redisClient.hset(`room:${roomId}:meta`, {
    hostId: String(userId),
    hostUsername: username,
    password: password,
    status: 'active',
    createdAt: now,
    members: JSON.stringify(members),
  })
  await redisClient.expire(`room:${roomId}:meta`, ROOM_TTL_SECONDS)

  // 6. 补丁 2：写入反向映射 key（TTL 与 room:meta 保持一致）
  await redisClient.set(`user:${userId}:activeRoom`, roomId, 'EX', ROOM_TTL_SECONDS)

  logger.info('Room created', { roomId, hostId: userId, hostUsername: username })

  return { roomId, password }
}

// 补丁 2：O(1) 反向映射查找，彻底消灭 SCAN
export async function findUserActiveRoom(userId: number): Promise<string | null> {
  const roomId = await redisClient.get(`user:${userId}:activeRoom`)
  if (!roomId) return null

  // 防御性检查：反向映射 key 存在，但 meta 可能已被 TTL 清理（孤儿 key）
  const stillExists = await redisClient.exists(`room:${roomId}:meta`)
  if (stillExists) return roomId

  // 清理孤儿反向映射 key
  await redisClient.del(`user:${userId}:activeRoom`)
  return null
}
```

### routes/rooms.ts 路由实现

```typescript
import { Router, type Request, type Response, type NextFunction } from 'express'
import { authMiddleware } from '../middleware/authMiddleware.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
import { createRoom, RoomExistsError } from '../services/roomService.js'

const router = Router()

// POST /api/rooms — 创建房间
router.post('/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // VIP 校验
      if (!req.user!.isVip) {
        throw new AppError(403, ErrorCode.VIP_REQUIRED, '需要 VIP 权限才能创建房间')
      }

      const { password } = req.body as { password?: string }
      if (!password) {
        throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请设置房间密码')
      }

      const result = await createRoom(req.user!.userId, req.user!.username, password)

      res.status(201).json({ code: 201, data: result })
    } catch (err) {
      // 补丁 3：ROOM_EXISTS 必须携带 roomId，防止状态孤岛锁死用户
      if (err instanceof RoomExistsError) {
        res.status(409).json({
          code: 409,
          error: err.error,
          message: err.message,
          data: { roomId: err.roomId },
        })
        return
      }
      next(err)
    }
  }
)

export default router
```

### roomHandler.ts Socket 事件处理

```typescript
import type { Socket } from 'socket.io'
import { redisClient } from '../../config/redis.js'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'
import { logger } from '../../config/logger.js'

export function registerRoomHandlers(socket: Socket): void {
  socket.on(SOCKET_EVENTS.ROOM_JOIN, async (data: { roomId: string }) => {
    try {
      const { roomId } = data
      const userId = socket.data.userId as number
      const username = socket.data.username as string

      // 1. 验证房间存在（使用 HGETALL 一次性读取，减少 Redis 往返）
      const meta = await redisClient.hgetall(`room:${roomId}:meta`)
      if (!meta || !meta.status || meta.status !== 'active') {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在或已解散' })
        return
      }

      // 2. 🚨 补丁 1 安全红线：Socket 层二次权限校验
      // 防止恶意客户端跳过 REST 密码验证，直接发送 room:join 穿透进入任何房间
      // REST 接口负责将成员写入 meta.members，此处只做"是否已在名单中"的最终校验
      if (!meta.members) {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间数据异常' })
        return
      }
      const members = JSON.parse(meta.members) as Array<{ userId: number; username: string; isHost: boolean }>
      const isAuthorized = members.some(m => m.userId === userId)
      if (!isAuthorized) {
        logger.warn('Unauthorized room:join attempt blocked', { roomId, userId, username })
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '未授权：请先通过密码验证' })
        return
      }

      // 3. 加入 Socket.io Room
      await socket.join(roomId)

      // 4. 刷新 TTL
      await redisClient.expire(`room:${roomId}:meta`, ROOM_TTL_SECONDS)

      // 5. 广播新成员加入（排除自己）
      const member = members.find(m => m.userId === userId)
      socket.to(roomId).emit(SOCKET_EVENTS.MEMBER_JOINED, {
        userId,
        username,
        isHost: member?.isHost ?? false,
      })

      logger.info('User joined socket room', { roomId, userId, username })
    } catch (err) {
      logger.error('room:join handler error', { error: err })
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '加入房间失败' })
    }
  })
}
```

### socket/index.ts 修改要点

```typescript
// 在现有 initSocket 函数中，connection handler 内增加：
import { registerRoomHandlers } from './handlers/roomHandler.js'

// io.on('connection', (socket) => {
//   ...existing logging and disconnect handler...

    // 注册房间事件处理器
    registerRoomHandlers(socket)

// })
```

### app.ts 修改要点

```typescript
// 添加导入
import roomsRouter from './routes/rooms.js'

// 在现有路由注册后添加
app.use('/api/rooms', roomsRouter)
```

### CreateRoomCard.vue 实现要点

```vue
<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import { apiClient } from '@/shared/composables/useApi'
import { useToast } from '@/shared/composables/useToast'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoomStore } from '@/stores/room'
import { SOCKET_EVENTS, ROOM_PASSWORD_MIN_LENGTH, ROOM_PASSWORD_MAX_LENGTH } from '@drug-tracker/shared'
import type { ApiResponse } from '@drug-tracker/shared'
import router from '@/router'

const password = ref('')
const passwordError = ref('')
const isCreating = ref(false)
const toast = useToast()
const { socket } = useWebSocket()
const roomStore = useRoomStore()

const PASSWORD_REGEX = new RegExp(
  `^\\d{${ROOM_PASSWORD_MIN_LENGTH},${ROOM_PASSWORD_MAX_LENGTH}}$`
)

function validatePassword(): boolean {
  if (!password.value) {
    passwordError.value = '请输入房间密码'
    return false
  }
  if (!PASSWORD_REGEX.test(password.value)) {
    passwordError.value = `密码须为 ${ROOM_PASSWORD_MIN_LENGTH}-${ROOM_PASSWORD_MAX_LENGTH} 位纯数字`
    return false
  }
  passwordError.value = ''
  return true
}

async function handleCreate() {
  if (!validatePassword()) return
  if (isCreating.value) return

  isCreating.value = true
  try {
    const res = await apiClient.post<ApiResponse<{ roomId: string; password: string }>>(
      '/api/rooms',
      { password: password.value }
    )
    const { roomId, password: pwd } = res.data.data

    // 更新 roomStore
    roomStore.setRoom(roomId, true, pwd)

    // 加入 Socket.io Room
    if (socket.value) {
      socket.value.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId })
    }

    toast.success('房间创建成功')
    router.replace('/battle')
  } catch (err: unknown) {
    // 补丁 3：409 ROOM_EXISTS 自愈 — 防止"创建成功但断网"导致 VIP 账号锁死 2 小时
    const axiosErr = err as { response?: { data?: { error?: string; data?: { roomId?: string } } } }
    if (axiosErr.response?.data?.error === 'ROOM_EXISTS' && axiosErr.response.data.data?.roomId) {
      const existingRoomId = axiosErr.response.data.data.roomId
      toast.info(`检测到进行中的房间 ${existingRoomId}，正在为您重新连接...`)
      roomStore.setRoom(existingRoomId, true)
      if (socket.value) {
        socket.value.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId: existingRoomId })
      }
      router.replace('/battle')
      return
    }

    // 其他错误：axios 拦截器已将 message 设为服务端返回的中文提示
    const error = err as Error
    toast.error(error.message)
  } finally {
    isCreating.value = false
  }
}
</script>

<template>
  <div
    class="w-64 rounded-lg p-6 flex flex-col gap-4 transition-colors duration-200"
    style="background: #161b22; border: 1px solid #30363d;"
  >
    <h3 class="text-center font-medium" style="color: #e6edf3; font-size: 16px;">
      创建房间
    </h3>
    <div>
      <input
        v-model="password"
        type="text"
        inputmode="numeric"
        :maxlength="ROOM_PASSWORD_MAX_LENGTH"
        placeholder="设置房间密码（4-8位数字）"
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
      :loading="isCreating"
      :disabled="!password"
      @click="handleCreate"
    >
      创建房间
    </BaseButton>
  </div>
</template>
```

### LobbyPage.vue 修改要点

当前 LobbyPage 中"创建房间"占位卡片需替换为 CreateRoomCard 组件：

```vue
<!-- 替换右侧的创建房间占位 div -->
<!-- 旧代码（Story 3.2 占位）：-->
<!-- <div v-if="authStore.isVip" class="w-64 h-48 ...">创建房间</div> -->

<!-- 新代码： -->
<CreateRoomCard v-if="authStore.isVip" />
```

需要 import：
```typescript
import CreateRoomCard from './CreateRoomCard.vue'
```

**注意：** "加入房间"占位卡片**保持不变**，留给 Story 3.4 实现。

### 客户端项目路径（关键前缀）

**所有渲染进程代码位于：** `packages/client/src/renderer/src/`

```
renderer/src/
├── features/room/
│   ├── LobbyPage.vue           # 🔧 修改：替换占位为 CreateRoomCard
│   ├── CreateRoomCard.vue      # 🆕 创建房间卡片
│   └── UserProfilePanel.vue    # ✅ 已有（Story 3.2）
├── shared/composables/
│   ├── useWebSocket.ts         # ✅ 已有（取 socket 实例 emit room:join）
│   └── useApi.ts               # ✅ 已有（发 POST /api/rooms）
├── stores/
│   └── room.ts                 # 🔧 修改：扩充字段和 actions
└── router/
    └── index.ts                # ✅ 已有（/battle 路由已配置）
```

### 服务端项目路径

```
packages/server/src/
├── app.ts                      # 🔧 修改：注册 roomsRouter
├── routes/
│   └── rooms.ts                # 🔧 修改：实现 POST /api/rooms
├── services/
│   ├── authService.ts          # ✅ 已有（无需修改）
│   └── roomService.ts          # 🆕 房间创建核心逻辑
├── socket/
│   ├── index.ts                # 🔧 修改：注册 roomHandler
│   └── handlers/
│       └── roomHandler.ts      # 🆕 Socket room:join 事件处理
└── config/
    └── redis.ts                # ✅ 已有（直接使用 redisClient）
```

### 架构约束清单（必须遵守）

1. **Redis Hash 存储：** 房间元数据使用 `HSET`/`HGET` 操作 Hash 结构，**不是** `SET` JSON 字符串
2. **禁止初始化 grid key：** `room:{id}:grid` 由后续 HINCRBY 按需创建，本 Story 绝对不碰
3. **TTL 联动：** 使用 `ROOM_TTL_SECONDS`（7200）常量，从 `@drug-tracker/shared` 导入
4. **错误格式：** 使用 `AppError(code, ErrorCode.XXX, '中文消息')`，通过统一 errorHandler 输出
5. **import 路径：** 服务端所有本地 import 带 `.js` 后缀（ESM `"type": "module"`）
6. **TypeScript 严格模式：** 禁止 `any`
7. **Socket 事件名：** 使用 `SOCKET_EVENTS` 常量，禁止硬编码字符串
8. **测试共置：** 测试文件与源文件同目录
9. **共享类型：** 从 `@drug-tracker/shared` 导入类型和常量，禁止在 server/client 中重复定义
10. **路径别名：** 客户端使用 `@/` 引用 `src/renderer/src/`
11. **API 前缀：** REST 路由挂载在 `/api` 下，rooms 路由为 `/api/rooms`
12. **VIP 校验：** 通过 `req.user!.isVip`（REST）或 `socket.data`（Socket）判断，已在 JWT payload 中
13. **组件风格：** Vue 3 SFC + `<script setup lang="ts">` + Tailwind 布局 + 内联 style 精确色值

### 反模式（禁止）

- ❌ 使用 `SET room:{id}:meta` 存 JSON 字符串（必须用 Hash：HSET/HGET/HGETALL）
- ❌ 在创建房间时初始化 `room:{id}:grid`（严禁！grid 由 HINCRBY 按需创建）
- ❌ 硬编码 Socket 事件名 `'room:join'`（必须用 `SOCKET_EVENTS.ROOM_JOIN`）
- ❌ 在 CreateRoomCard 中直接操作 axios（必须用已有的 `apiClient`）
- ❌ 在 roomService 中重新实现 JWT 验证（authMiddleware 已处理）
- ❌ 在 roomHandler 中使用 `io.to()` 代替 `socket.to()`（`socket.to()` 排除发送者，`io.to()` 包含发送者）
- ❌ 使用 `window.alert` 或 `window.confirm`（Electron 阻塞渲染进程）
- ❌ import 本地模块时漏掉 `.js` 后缀（ESM 必须）
- ❌ 在 errorCodes.ts 中定义 `ROOM_EXISTS` 后忘记在 shared/index.ts 中确认导出（已经是 `export *` 无需额外操作，但验证一下）
- ❌ 创建房间后不加入 members 数组就直接返回（房主必须在创建时写入 members）
- ❌ 房号生成时不检查 Redis 唯一性（必须 EXISTS 校验）
- ❌ 在客户端 `CreateRoomCard` 中使用 `useRouter()` 获取 router（当前项目使用 `import router from '@/router'` 直接导入）
- ❌ 忘记在 `app.ts` 中注册 roomsRouter（否则 POST /api/rooms 返回 404）
- ❌ **在 Socket `room:join` handler 中不校验 meta.members 成员资格**（补丁 1：恶意客户端可跳过 REST 密码验证，直接通过 Socket 穿透进入任何房间——这是安全绝对红线）
- ❌ **使用 `SCAN`/`KEYS` 遍历 `room:*:meta` 查找用户活跃房间**（补丁 2：O(N) 性能瓶颈，500+ 房间时每次创建都要全量扫描——必须使用 `user:{id}:activeRoom` 反向映射 key 做 O(1) 查找）
- ❌ **409 ROOM_EXISTS 响应不返回已存在的 roomId**（补丁 3："创建成功但断网"导致 VIP 账号锁死 2 小时无法游戏——必须在 409 响应体的 `data.roomId` 中携带已存在房号，客户端据此自动重连）
- ❌ **使用 `Math.random()` 生成房号**（补丁 4：不安全且碰撞率高——必须使用 `crypto.randomInt`，并设严格重试上限 10 次防止 CPU 飙升）
- ❌ **创建房间时不写入 `user:{userId}:activeRoom` 反向映射 key**（补丁 2：后续检查活跃房间将退化为 SCAN 全量扫描）

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **3.4（加入房间）** | 复用 `roomService` 中的 Redis meta 读取逻辑，复用 `roomHandler` 中的 `room:join` Socket 事件 |
| **3.5（网络状态）** | 房间内的 Socket Room 已建立，可基于此做心跳检测 |
| **3.6（踢人管理）** | 复用 `room:{id}:meta` 的 members 字段，需读写成员列表 |
| **5.x（记药面板）** | 房间创建后 grid key 由 HINCRBY 按需创建 |

### 设计色值速查表

| 用途 | 色值 |
|------|------|
| 页面背景 | #0d1117 |
| 卡片背景 | #161b22 |
| 边框 | #30363d |
| 悬浮边框 | #58a6ff |
| 主要文字 | #e6edf3 |
| 次要文字 | #8b949e |
| Primary 按钮 | #238636 |
| Error 文字 | #f44336 |

---

### SM 审查补丁（已合入）

> 以下补丁由 SM 审查后注入，修复 REST+Socket 双通道架构下的安全漏洞、性能反模式和状态一致性灾难。

**补丁 1 — Socket.io `room:join` 的"后门穿透"安全漏洞**

| 项 | 内容 |
|---|------|
| 风险等级 | 🔴 致命（安全漏洞） |
| 问题 | 恶意客户端跳过 REST 密码验证，直接通过 Socket 发送 `room:join` 事件，若 handler 不校验成员资格，将**无需密码直接进入任何房间**并收到后续记药广播 |
| 修复 | roomHandler 的 `room:join` handler **必须**从 Redis `meta.members` 校验 `socket.data.userId` 是否在成员列表中（REST 接口负责将成员写入列表），这是最后也是最坚固的安全防线 |
| 影响范围 | Task 4（4.2）、roomHandler.ts 代码示例、Task 8（8.12 新增安全测试）、反模式列表 |

**补丁 2 — 禁用 SCAN 查找活跃房间（O(N) 性能瓶颈）**

| 项 | 内容 |
|---|------|
| 风险等级 | 🔴 高（性能灾难） |
| 问题 | 使用 `SCAN room:*:meta` 遍历所有房间查找 hostId，500+ 并发房间时每次创建都要 O(N) 全量扫描，是业务主链路上的标准性能反模式 |
| 修复 | 引入 O(1) 反向映射 key `user:{userId}:activeRoom`：创建时写入（TTL=7200 与 meta 一致），查找时 GET 一次即可；`findUserActiveRoom` 增加防御性检查——反向映射 key 存在但 meta 已过期时，惰性清理孤儿 key |
| 影响范围 | Task 2（2.3, 2.4）、roomService.ts 代码示例、Redis 数据结构文档、反模式列表 |

**补丁 3 — 状态孤岛：创建成功但断网的 VIP 账号锁死**

| 项 | 内容 |
|---|------|
| 风险等级 | 🔴 高（UX 灾难） |
| 问题 | VIP 用户 `POST /api/rooms` 成功后网络瞬断，客户端未能 emit `room:join` 也未存下 roomId。再次点击"创建房间"返回 `409 ROOM_EXISTS`，但用户不知道上一个房号，**该 VIP 账号在此后 2 小时内被彻底锁死** |
| 修复 | 409 响应体 **必须** 在 `data.roomId` 中携带已存在的房号；客户端捕获后自动执行"重连遗留房间"逻辑（更新 roomStore + emit `room:join` + 跳转 `/battle`）；`RoomExistsError` 自定义错误类携带 roomId；路由层特殊处理此错误 |
| 影响范围 | Task 3（3.2）、Task 5（5.8 新增）、routes/rooms.ts 代码示例、CreateRoomCard.vue 代码示例、roomService.ts（RoomExistsError 类）、反模式列表 |

**补丁 4 — 房号生成使用 crypto.randomInt**

| 项 | 内容 |
|---|------|
| 风险等级 | 🟡 中（安全 + 碰撞风险） |
| 问题 | `Math.random()` 非密码学安全随机数，碰撞率较高；高峰期频繁碰撞可能导致 CPU 飙升 |
| 修复 | 使用 Node.js 原生 `crypto.randomInt(min, max)`（密码学安全），并设严格重试上限 10 次/位数（4→5→6 位逐级升位），超限抛错而非无限循环 |
| 影响范围 | Task 2（2.2）、房号生成算法代码示例、反模式列表 |

### References

- [Source: epics.md#Story 3.3 — 创建房间（服务端 + 客户端）]
- [Source: architecture.md#Redis 数据结构 — room:{id}:meta Hash 结构]
- [Source: architecture.md#通信职责边界 — REST 验证先行 → Socket.io 随后加入 Room]
- [Source: architecture.md#Socket.io 事件命名规范]
- [Source: architecture.md#REST API 错误响应格式]
- [Source: 3-1-websocket-connection-and-authentication.md — useWebSocket、socketAuth 中间件]
- [Source: 3-2-lobby-layout-and-common-ui-components.md — LobbyPage 布局、BaseButton、LoadingSpinner]
- [Source: ux-design-specification.md — CreateRoomCard.vue 组件规格]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

N/A

### Completion Notes List

- 增量注入策略成功执行：roomService.ts 新增 createRoom/generateRoomId/findUserActiveRoom/RoomExistsError，未触碰已有 joinRoom 代码
- rooms.ts 路由增量添加 POST /（创建房间），保留已有 POST /join
- roomHandler.ts 增量添加 ROOM_JOIN handler（安全红线：members 成员校验 + grid TTL pipeline 刷新）
- socketEvents.ts 新增 MEMBER_JOINED 事件常量
- room.ts 类型扩充：CreateRoomRequest/CreateRoomResponse/JoinRoomResponse/RoomJoinPayload
- roomStore 扩充：password/hostUsername 字段 + setCreatedRoom/setJoinedRoom/addMember actions
- useWebSocket.ts 新增 MEMBER_JOINED 监听
- CreateRoomCard.vue 含 409 ROOM_EXISTS 自愈逻辑
- 全量回归零失败（Server 353 pass + Client 366 pass）

### File List

- packages/shared/src/constants/socketEvents.ts (修改：+MEMBER_JOINED)
- packages/shared/src/types/room.ts (修改：+CreateRoomRequest/CreateRoomResponse/JoinRoomResponse/RoomJoinPayload)
- packages/server/src/services/roomService.ts (修改：+createRoom/generateRoomId/findUserActiveRoom/RoomExistsError)
- packages/server/src/routes/rooms.ts (修改：+POST / 创建房间路由)
- packages/server/src/socket/handlers/roomHandler.ts (修改：+ROOM_JOIN handler)
- packages/server/src/app.ts (无需修改，roomsRouter 已注册)
- packages/client/src/renderer/src/features/room/CreateRoomCard.vue (新建)
- packages/client/src/renderer/src/features/room/LobbyPage.vue (修改：替换占位为 CreateRoomCard)
- packages/client/src/renderer/src/stores/room.ts (修改：+password/hostUsername/setCreatedRoom/setJoinedRoom/addMember)
- packages/client/src/renderer/src/shared/composables/useWebSocket.ts (修改：+MEMBER_JOINED 监听)
- packages/server/src/services/roomService.test.ts (修改：+createRoom/findUserActiveRoom 测试)
- packages/server/src/socket/handlers/roomHandler.join.test.ts (新建：ROOM_JOIN handler 测试)
- packages/server/src/routes/rooms.test.ts (新建：POST /api/rooms 路由测试)
- packages/client/src/renderer/src/features/room/CreateRoomCard.test.ts (新建)
