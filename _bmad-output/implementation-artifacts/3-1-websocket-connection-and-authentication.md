# Story 3.1: WebSocket 连接建立与认证

Status: review

## Story

As a 已登录玩家,
I want 客户端自动建立 WebSocket 连接并完成身份认证,
So that 我可以接收实时消息（房间事件、互踢通知等）。

## Acceptance Criteria

1. **AC-1: 客户端自动建立 Socket 连接**
   Given 用户已登录且 auth Store 持有有效 JWT Token
   When 客户端进入大厅页面
   Then 自动通过 Socket.io-client 建立 WebSocket 连接，连接时 `auth` 参数携带 JWT Token

2. **AC-2: 服务端 socketAuth 中间件认证**
   Given 客户端携带有效 JWT 发起 Socket 连接
   When 服务端 socketAuth 中间件验证 Token
   Then 验证 JWT 签名 + 与 Redis `user:{id}:session` 中的 token 比对
   And 验证通过后调用 `updateSessionSocketId(userId, socketId)` 将当前 socketId 回填至 Redis
   And 连接成功，Socket 实例绑定 `userId` 和 `username` 到 `socket.data`

3. **AC-3: 无效 Token 拒绝连接**
   Given 客户端携带无效或过期 JWT 发起 Socket 连接
   When socketAuth 中间件验证失败
   Then 拒绝连接，客户端收到认证错误，触发重新登录流程

4. **AC-4: 重复登录触发互踢（Socket 推送路径）**
   Given 用户 A 已在设备 1 建立 Socket 连接（socketId1 已存入 Redis）
   When 用户 A 在设备 2 登录成功并建立新 Socket 连接
   Then 服务端向 socketId1 推送 `auth:force-logout` 事件（`{ message: '您的账号已在其他设备登录' }`）
   And 服务端主动断开 socketId1 的连接

5. **AC-5: 客户端处理 `auth:force-logout` 事件**
   Given 客户端收到 `auth:force-logout` 事件
   When 事件处理器执行
   Then 弹出不可关闭的提示框"您的账号已在其他设备登录"
   And 用户点击确定后清理 auth Store 和本地 Token，`router.replace` 退回登录页

6. **AC-6: 主动退出登录时断开 Socket**
   Given 用户主动退出登录
   When 触发登出操作
   Then 客户端断开 Socket 连接，清理 auth Store 和本地 Token

## Tasks / Subtasks

- [x] **Task 1: 创建服务端 socketAuth 中间件** (AC: #2, #3)
  - [x] 1.1 创建 `packages/server/src/socket/middleware/socketAuth.ts`
  - [x] 1.2 实现 `io.use()` 中间件：从 `socket.handshake.auth.token` 提取 JWT
  - [x] 1.3 使用 `jsonwebtoken.verify()` 验证签名（密钥从 `env.JWT_SECRET` 获取）
  - [x] 1.4 从 Redis `user:{id}:session` 读取 session，比对 token 是否匹配当前有效 token
  - [x] 1.5 验证通过：调用 `updateSessionSocketId(userId, socket.id)` 回填 socketId
  - [x] 1.6 验证通过：将 `userId` 和 `username` 绑定到 `socket.data`
  - [x] 1.7 验证失败：调用 `next(new Error('AUTH_FAILED'))` 拒绝连接

- [x] **Task 2: 注册 socketAuth 中间件到 Socket.io** (AC: #2)
  - [x] 2.1 修改 `packages/server/src/socket/index.ts`，导入 `socketAuth`
  - [x] 2.2 在 `initSocket(io)` 中 `io.use(socketAuth)` 注册中间件（在 connection 事件之前）

- [x] **Task 3: 增强 Socket connection/disconnect 事件处理** (AC: #2, #4)
  - [x] 3.1 在 connection handler 中记录已认证用户信息：`socket.data.userId`、`socket.data.username`
  - [x] 3.2 在 disconnect handler 中**安全清除** Redis session 中的 socketId：必须先读取 Redis 中当前 socketId，**仅当 `session.socketId === socket.id` 时才设为 null**（防止互踢竞态条件下误删新设备的 socketId，详见 Dev Notes 补丁 1）

- [x] **Task 4: 创建客户端 `useWebSocket` composable** (AC: #1, #5, #6)
  - [x] 4.1 创建 `packages/client/src/composables/useWebSocket.ts`
  - [x] 4.2 安装 `socket.io-client`（如未安装）：`pnpm add socket.io-client --filter @drug-tracker/client`
  - [x] 4.3 实现 Socket.io-client 连接逻辑：连接地址 `http://localhost:3000`，**使用动态 auth 回调** `auth: (cb) => cb({ token: authStore.token })` 确保每次重连都携带最新 JWT（详见 Dev Notes 补丁 4）
  - [x] 4.4 导出响应式状态：`isConnected`、`socket` 实例
  - [x] 4.5 监听 `connect`、`disconnect`、`connect_error` 事件，更新连接状态

- [x] **Task 5: 客户端 `auth:force-logout` 事件处理** (AC: #5)
  - [x] 5.1 在 `useWebSocket` 中监听 `SOCKET_EVENTS.AUTH_FORCE_LOGOUT`
  - [x] 5.2 收到事件后：使用全局 Toast（`useToast().show({ type: 'error', message })`）或自定义不可关闭 Modal 显示提示，**绝对禁止使用 `window.alert`**（会阻塞 Electron 渲染进程，详见 Dev Notes 补丁 2）
  - [x] 5.3 **立即先执行** `disconnect()` + `authStore.clearAuth()`（不等待用户交互）
  - [x] 5.4 执行 `router.replace('/login')` 退回登录页

- [x] **Task 6: 客户端大厅页面集成 Socket 连接** (AC: #1, #6)
  - [x] 6.1 在大厅页面（或 App.vue / 路由守卫）中调用 `useWebSocket` 建立连接
  - [x] 6.2 确保仅在已登录状态下才尝试连接
  - [x] 6.3 在用户主动登出时调用 `socket.disconnect()` 断开连接

- [x] **Task 7: 更新 shared 包常量（如需补充）** (AC: #2, #3)
  - [x] 7.1 检查 `SOCKET_EVENTS` 是否已包含所有本 Story 需要的事件常量
  - [x] 7.2 如需新增错误事件 `error:auth`，确认已在 socketEvents.ts 中定义

- [x] **Task 8: 服务端测试** (AC: #2, #3)
  - [x] 8.1 创建 `packages/server/src/socket/middleware/socketAuth.test.ts`
  - [x] 8.2 测试：有效 JWT + Redis session 匹配 → 连接成功，socket.data 含 userId/username
  - [x] 8.3 测试：无效 JWT → 拒绝连接
  - [x] 8.4 测试：JWT 有效但 Redis session 中 token 不匹配 → 拒绝连接
  - [x] 8.5 测试：Redis 中无 session → 拒绝连接

## Dev Notes

### Story 2.5 提供的关键基础设施（直接复用，禁止重复实现）

| 已有组件 | 位置 | 用途 |
|---------|------|------|
| `updateSessionSocketId(userId, socketId)` | `server/src/services/authService.ts` | Socket 认证成功后回填 socketId 到 Redis session，使用 `KEEPTTL` 保留原 TTL |
| `getIO()` / `setIO(io)` | `server/src/config/socketInstance.ts` | IO 实例持有器，避免循环依赖 |
| `SOCKET_EVENTS.AUTH_FORCE_LOGOUT` | `shared/src/constants/socketEvents.ts` | 值为 `'auth:force-logout'` |
| 互踢 Socket 推送逻辑 | `authService.ts` 的 `loginUser()` 内 | 已在登录时检测旧 session.socketId 并 emit force-logout + disconnectSockets |
| `clearAuth()` | `client/src/stores/auth.ts` | 清理内存 + Electron 本地存储的 token |
| 全局 401 拦截器 | `client/src/utils/` 或 axios 配置 | REST 请求 401 时自动 clearAuth + 跳登录页 |

### Redis Session 数据结构

```
Key: user:{id}:session
Value: { "token": "jwt...", "socketId": "abc123Z" | null }
TTL: 86400 (TOKEN_EXPIRY_SECONDS)
```

- `socketId` 为 null = 用户已登录但未建立 Socket 连接
- `socketId` 有值 = Socket 已连接，互踢时会发送 `auth:force-logout`
- **本 Story 是首次将 socketId 从 null 变为实际值的时刻**

### socketAuth 中间件实现要点

```typescript
// packages/server/src/socket/middleware/socketAuth.ts
import type { Socket } from 'socket.io'
import jwt from 'jsonwebtoken'
import { env } from '../../config/env.js'
import { redisClient } from '../../config/redis.js'
import { updateSessionSocketId } from '../../services/authService.js'
import { logger } from '../../config/logger.js'

interface JwtPayload {
  userId: number
  username: string
}

export async function socketAuth(socket: Socket, next: (err?: Error) => void): Promise<void> {
  const token = socket.handshake.auth?.token as string | undefined

  if (!token) {
    return next(new Error('AUTH_FAILED'))
  }

  try {
    // 1. 验证 JWT 签名
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload

    // 2. 比对 Redis session 中的 token
    const sessionStr = await redisClient.get(`user:${payload.userId}:session`)
    if (!sessionStr) {
      return next(new Error('AUTH_FAILED'))
    }

    const session = JSON.parse(sessionStr) as { token: string; socketId: string | null }
    if (session.token !== token) {
      return next(new Error('AUTH_FAILED'))
    }

    // 3. 回填 socketId
    await updateSessionSocketId(payload.userId, socket.id)

    // 4. 绑定用户信息到 socket.data
    socket.data.userId = payload.userId
    socket.data.username = payload.username

    next()
  } catch {
    return next(new Error('AUTH_FAILED'))
  }
}
```

### 客户端 useWebSocket composable 实现要点

```typescript
// packages/client/src/composables/useWebSocket.ts
import { ref, watch } from 'vue'
import { io, type Socket } from 'socket.io-client'
import { useAuthStore } from '../stores/auth'
import { useRouter } from 'vue-router'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

const socket = ref<Socket | null>(null)
const isConnected = ref(false)

export function useWebSocket() {
  const authStore = useAuthStore()
  const router = useRouter()

  function connect() {
    if (socket.value?.connected) return
    if (!authStore.token) return

    // 补丁 4：动态 auth 回调 — 每次重连握手都会调用此函数，
    // 确保拿到 CDK 激活后的最新 Token，而非连接时的旧快照
    socket.value = io('http://localhost:3000', {
      auth: (cb) => {
        cb({ token: authStore.token })
      },
    })

    socket.value.on('connect', () => {
      isConnected.value = true
    })

    socket.value.on('disconnect', () => {
      isConnected.value = false
    })

    socket.value.on('connect_error', (err) => {
      if (err.message === 'AUTH_FAILED') {
        // 补丁 3：必须先 disconnect 掐断自动重连，否则底层引擎会带错误 Token 疯狂重试
        disconnect()
        authStore.clearAuth()
        router.replace('/login')
      }
    })

    // 互踢处理
    socket.value.on(SOCKET_EVENTS.AUTH_FORCE_LOGOUT, (data: { message: string }) => {
      // 补丁 2：绝对禁止 window.alert（阻塞 Electron 渲染进程）
      // 先清理后通知，保证客户端不会停留在僵死状态
      disconnect()
      authStore.clearAuth()
      router.replace('/login')
      // Toast 提示放在路由跳转后，由登录页或全局组件展示
    })
  }

  function disconnect() {
    if (socket.value) {
      // 补丁 3：清除所有事件监听，防止页面切换时多次 connect() 导致内存泄漏
      socket.value.removeAllListeners()
      socket.value.disconnect()
      socket.value = null
    }
    isConnected.value = false
  }

  return { socket, isConnected, connect, disconnect }
}
```

### socket/index.ts 修改要点

```typescript
// 修改后的 socket/index.ts
import type { Server } from 'socket.io'
import { logger } from '../config/logger.js'
import { redisClient } from '../config/redis.js'
import { socketAuth } from './middleware/socketAuth.js'

export function initSocket(io: Server): void {
  // 注册认证中间件
  io.use(socketAuth)

  io.on('connection', (socket) => {
    logger.info('Socket connected', {
      socketId: socket.id,
      userId: socket.data.userId,
      username: socket.data.username,
    })

    socket.on('disconnect', async (reason) => {
      logger.info('Socket disconnected', {
        socketId: socket.id,
        userId: socket.data.userId,
        reason,
      })

      // 补丁 1：安全清除 socketId（防止互踢竞态条件）
      // 互踢时序：设备 B 登录 → Redis socketId 更新为 Socket_B → 设备 A 断开
      // 如果无脑设 null，会把设备 B 的 Socket_B 抹掉！
      const userId = socket.data.userId
      if (userId) {
        try {
          const sessionStr = await redisClient.get(`user:${userId}:session`)
          if (sessionStr) {
            const session = JSON.parse(sessionStr) as { token: string; socketId: string | null }
            if (session.socketId === socket.id) {
              // 只有 Redis 中记录的 socketId 还是当前断开的这个，才执行清空
              session.socketId = null
              await redisClient.set(`user:${userId}:session`, JSON.stringify(session), 'KEEPTTL')
            }
            // 否则说明已被新设备覆写，不做任何操作
          }
        } catch (err) {
          logger.error('Failed to clear socketId on disconnect', { userId, error: err })
        }
      }
    })
  })
}
```

### 项目路径

```
drug-tracker/packages/
├── server/src/
│   ├── app.ts                          # ✅ 已有，无需修改（setIO + initSocket 已就位）
│   ├── config/
│   │   ├── socketInstance.ts            # ✅ 已有（getIO/setIO）
│   │   ├── redis.ts                    # ✅ 已有（redisClient）
│   │   ├── env.ts                      # ✅ 已有（JWT_SECRET）
│   │   └── logger.ts                   # ✅ 已有
│   ├── services/
│   │   └── authService.ts              # ✅ 已有（updateSessionSocketId、loginUser 互踢逻辑）
│   └── socket/
│       ├── index.ts                    # 🔧 修改：注册 socketAuth 中间件、增强日志
│       ├── middleware/
│       │   ├── .gitkeep                # 删除
│       │   ├── socketAuth.ts           # 🆕 Socket 认证中间件
│       │   └── socketAuth.test.ts      # 🆕 测试
│       └── handlers/.gitkeep           # ✅ 保留（后续 Story 用）
├── shared/src/constants/
│   └── socketEvents.ts                 # ✅ 已有（AUTH_FORCE_LOGOUT 等常量）
└── client/src/
    ├── composables/
    │   └── useWebSocket.ts             # 🆕 WebSocket composable
    └── stores/
        └── auth.ts                     # ✅ 已有（clearAuth）
```

### 架构约束清单（必须遵守）

1. **Socket.io 事件名规范：** 使用 `SOCKET_EVENTS` 常量，禁止硬编码字符串
2. **JWT 验证：** 使用 `jsonwebtoken.verify()`，密钥从 `env.JWT_SECRET` 获取
3. **Redis session 比对：** 不仅验证 JWT 签名，还必须与 Redis session 中的 token 一致（防止旧 token 被覆写后继续使用）
4. **socketId 回填：** 必须使用已有的 `updateSessionSocketId()`，禁止自行操作 Redis
5. **import 路径：** 所有本地 import 必须带 `.js` 后缀（项目为 ESM `"type": "module"`）
6. **TypeScript 严格模式：** 禁止 `any`
7. **测试共置：** 测试文件与源文件同目录
8. **共享常量：** 从 `@drug-tracker/shared` 导入 `SOCKET_EVENTS`，禁止在 server/client 中重复定义

### 反模式（禁止）

- ❌ 在 socketAuth 中间件中直接操作 Redis session 的 socketId（必须用 `updateSessionSocketId`）
- ❌ 创建新的 Socket.io 实例（app.ts 中已创建，通过 `getIO()` 获取）
- ❌ 在客户端硬编码 `'auth:force-logout'` 字符串（必须用 `SOCKET_EVENTS.AUTH_FORCE_LOGOUT`）
- ❌ 在 socketAuth 中间件中吞掉错误不记录日志
- ❌ 使用 `socket.io-client` 的 `autoConnect: true` 默认行为且不在正确时机手动连接
- ❌ import 本地模块时漏掉 `.js` 后缀（ESM 必须）
- ❌ 在客户端直接 `new io()`，应使用工厂函数 `io()` 创建连接
- ❌ **在 disconnect handler 中无条件清空 Redis socketId**（互踢竞态条件会抹掉新设备的 socketId，详见补丁 1）
- ❌ **使用 `window.alert()` 弹窗**（阻塞 Electron 渲染进程，导致后续清理代码无法执行，详见补丁 2）
- ❌ **在 `connect_error` AUTH_FAILED 时不调用 `socket.disconnect()`**（会触发无限重连风暴，详见补丁 3）
- ❌ **使用静态 `auth: { token }` 对象初始化 Socket 连接**（Token 刷新后重连会携带旧 Token 导致认证失败，详见补丁 4）
- ❌ **多次调用 `connect()` 时不清理旧事件监听**（导致回调叠加和内存泄漏，详见补丁 3）

### SM 审查补丁（架构级防灾指南）

以下 4 个补丁修复了代码示例中的隐蔽并发漏洞和 UX 灾难，**Dev Agent 必须严格遵循**：

#### 补丁 1：disconnect 时的 SocketId 竞态条件（致命并发漏洞）

**场景**：设备 B 登录 → Redis socketId 更新为 Socket_B → 设备 A 被互踢断开 → 设备 A 的 disconnect handler 触发

**灾难**：如果 disconnect handler 无条件将 socketId 设为 null，会**抹掉设备 B 刚写入的 Socket_B**，导致设备 B 无法收到任何后续推送。

**强制方案**：disconnect handler 必须先读取 Redis 当前 socketId，**仅当 `session.socketId === socket.id`（还是自己）时才清空**。代码参考见 socket/index.ts 修改要点。

#### 补丁 2：绝对禁止 `window.alert`

**灾难**：`window.alert` 阻塞 Electron 渲染进程的 Main Thread。在用户点击"确定"之前，`disconnect()` 和 `clearAuth()` 根本不会执行，客户端停留在僵死状态，Socket.io 底层可能触发重连。

**强制方案**：使用全局 Toast 或自定义 Modal 显示提示。**先执行清理操作（disconnect + clearAuth + router.replace），再异步通知用户**。

#### 补丁 3：防止无限重连风暴与内存泄漏

**灾难 A**：Socket.io 默认在断开时自动重连。如果 `connect_error` 收到 AUTH_FAILED 后不显式 `disconnect()`，底层引擎会带着错误 Token 疯狂重试，造成服务端连接风暴。

**灾难 B**：`useWebSocket` 作为 Composable，如果页面切换时被多次调用 `connect()`，会重复绑定 `.on()` 事件监听器，导致单条消息触发多次回调 + 内存泄漏。

**强制方案**：
1. `connect_error` 中 AUTH_FAILED 时必须先调用 `disconnect()` 掐断重连
2. `disconnect()` 函数必须调用 `socket.removeAllListeners()` 清除所有事件监听

#### 补丁 4：动态 Auth 回调（JWT 刷新兼容）

**灾难**：用户激活 CDK 获得新 Token 后，如果 Socket 使用静态 `auth: { token }` 对象，底层保存的是连接时的旧 Token 快照。网络波动触发重连时，服务端校验新 Token 失败，直接把用户踢下线。

**强制方案**：使用 Socket.io 的动态 auth 回调 `auth: (cb) => cb({ token: authStore.token })`。每次重连握手都会调用此回调函数，确保携带 Store 中最新的 Token。

### 后续 Story 对本 Story 的依赖

| 后续 Story | 依赖内容 |
|-----------|---------|
| **3.2（大厅 UI）** | 使用 `useWebSocket` 的 `isConnected` 状态显示连接指示 |
| **3.3（创建房间）** | Socket 已连接 + 认证后才能 `socket.emit('room:join')` |
| **3.4（加入房间）** | 同上 |
| **3.5（网络状态）** | 扩展 `useWebSocket` 添加延迟测量和断线重连 |

### References

- [Source: epics.md#Story 3.1 — WebSocket 连接建立与认证]
- [Source: 2-5-single-session-force-logout-server.md — updateSessionSocketId、getIO/setIO、AUTH_FORCE_LOGOUT]
- [Source: 1-3-backend-service-framework-and-db-connectivity.md — socket/index.ts 结构、app.ts 入口]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- 服务端单元测试：15/15 文件通过，93/93 测试通过
- 客户端单元测试：6/6 文件通过，59/59 测试通过
- 集成测试 health check 因本地无 Redis 环境超时（基础设施问题，非回归）
- 集成测试 Socket 连接已更新为验证未认证拒绝（预期行为）

### Completion Notes List

- ✅ Task 1: 创建 socketAuth 中间件 — JWT 签名验证 + Redis session 比对 + socketId 回填 + socket.data 绑定
- ✅ Task 2: 注册 socketAuth 到 io.use() — 在 connection 事件之前注册
- ✅ Task 3: 增强 disconnect handler — 实现补丁 1 竞态安全清除 socketId
- ✅ Task 4: 创建 useWebSocket composable — 动态 auth 回调（补丁 4）、响应式 isConnected/socket
- ✅ Task 5: auth:force-logout 处理 — Toast 通知（禁用 window.alert，补丁 2）、先清理后通知、disconnect 掐断重连（补丁 3）
- ✅ Task 6: LobbyPage 集成 — onMounted 建立连接、onUnmounted 断开
- ✅ Task 7: shared 常量验证 — AUTH_FORCE_LOGOUT 和 ERROR_AUTH 已存在，无需新增
- ✅ Task 8: socketAuth.test.ts 6 个测试 + index.test.ts 7 个测试 + useWebSocket.test.ts 7 个测试
- 更新 integration.test.ts — Socket 连接测试改为验证未认证拒绝行为
- 安装 socket.io-client 依赖到 @drug-tracker/client
- 严格遵循所有 4 个 SM 审查补丁

### Change Log

- 2026-03-18: Story 3.1 完成实现 — WebSocket 连接建立与认证（8 个 Task 全部完成）

### File List

- `packages/server/src/socket/middleware/socketAuth.ts` — 🆕 Socket 认证中间件
- `packages/server/src/socket/middleware/socketAuth.test.ts` — 🆕 socketAuth 单元测试（6 个）
- `packages/server/src/socket/index.ts` — 🔧 注册 socketAuth + 增强 connection/disconnect 日志 + 安全清除 socketId
- `packages/server/src/socket/index.test.ts` — 🔧 重写测试覆盖中间件注册和竞态安全清除（7 个）
- `packages/server/src/routes/integration.test.ts` — 🔧 更新 Socket 连接测试为验证未认证拒绝
- `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` — 🆕 WebSocket composable
- `packages/client/src/renderer/src/shared/composables/useWebSocket.test.ts` — 🆕 useWebSocket 单元测试（7 个）
- `packages/client/src/renderer/src/features/room/LobbyPage.vue` — 🔧 集成 useWebSocket 连接/断开
- `packages/client/package.json` — 🔧 添加 socket.io-client 依赖
