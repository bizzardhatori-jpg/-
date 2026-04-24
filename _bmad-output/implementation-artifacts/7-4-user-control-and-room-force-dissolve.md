# Story 7.4: 用户管控与房间强制解散

Status: review

## Story

As a 管理员,
I want 封停违规用户的 VIP 权限并强制解散其房间,
So that 我可以及时处理违规行为，维护平台秩序。

## Acceptance Criteria (AC)

### AC1: 用户分页列表与搜索
```
Given 管理员在 UserListView.vue 页面
When 页面加载
Then 显示用户分页列表，列包含：用户名、VIP 状态、VIP 到期时间、注册时间、最后登录时间
And 支持按用户名搜索（模糊匹配）
And 默认按注册时间倒序排列，每页 20 条
```

### AC2: 封停 VIP（含强制下线）
```
Given 管理员点击某用户的"封停 VIP"按钮
When 确认弹窗确认后
Then 调用 PUT /api/admin/users/{userId}/ban-vip
And 服务端将该用户 isVip 设为 false、vipExpireAt 设为 null
And 销毁该用户的 Redis Session（user:{userId}:session）使其 JWT 立即失效
And 清除该用户的偏好缓存（user:{userId}:prefs）
And 若用户有在线 Socket 连接，发送 FORCE_LOGOUT 并断开连接
And 返回 { code: 200, data: { userId, username } }
And 页面刷新列表
```

### AC3: 在线房间列表
```
Given 管理员在 RoomListView.vue 页面
When 页面加载
Then 显示所有活跃房间列表（从 Redis SCAN），列包含：房间号、房主用户名、当前人数、创建时间
And 支持按房间号搜索
```

### AC4: 强制解散房间
```
Given 管理员点击某房间的"强制解散"按钮
When 确认弹窗确认后
Then 调用 POST /api/admin/rooms/{roomId}/dissolve
And 服务端删除 Redis room:{id}:meta 和 room:{id}:grid
And 清理所有成员的 user:{userId}:activeRoom 映射
And 通过 Socket.io 向房间所有成员推送 room:dissolved（{ message: '房间已被管理员解散' }）
And 返回 { code: 200, data: { roomId, memberCount } }
And 页面刷新列表
```

### AC5: 输入校验与安全
```
Given 管理员操作用户管控
When userId 不存在时执行封停
Then 服务端返回 400 VALIDATION_ERROR
And 所有端点均需 adminAuthMiddleware 保护
```

## Tasks / Subtasks

- [x] Task 1: Prisma Schema 新增 lastLoginAt 字段 (AC: #1)
  - [x] 1.1 在 `schema.prisma` 的 User 模型新增 `lastLoginAt DateTime?`
  - [x] 1.2 执行 `npx prisma migrate dev --name add-user-last-login-at`
  - [x] 1.3 在 `authService.ts` 登录成功后更新 `lastLoginAt` 字段

- [x] Task 2: 服务端用户管理逻辑 (AC: #1, #2, #5)
  - [x] 2.1 新建 `packages/server/src/services/adminUserService.ts`
  - [x] 2.2 实现 `listUsers(params)` 分页查询函数
  - [x] 2.3 实现 `banVip(userId)` 封停 VIP 函数（含 Redis Session 销毁 + Socket.io FORCE_LOGOUT 强制下线）

- [x] Task 3: 服务端房间管理逻辑 (AC: #3, #4)
  - [x] 3.1 新建 `packages/server/src/services/adminRoomService.ts`
  - [x] 3.2 实现 `listActiveRooms()` Redis SCAN 遍历函数
  - [x] 3.3 实现 `forceDissolveRoom(roomId)` 强制解散函数（含 Socket.io 广播）

- [x] Task 4: 服务端路由 (AC: #1~#5)
  - [x] 4.1 新建 `packages/server/src/routes/admin/users.ts`（GET / + PUT /:userId/ban-vip）
  - [x] 4.2 新建 `packages/server/src/routes/admin/rooms.ts`（GET / + POST /:roomId/dissolve）
  - [x] 4.3 在 `app.ts` 注册新路由

- [x] Task 5: 前端 API 封装 (AC: #1~#4)
  - [x] 5.1 新建 `packages/admin/src/api/users.ts`
  - [x] 5.2 新建 `packages/admin/src/api/rooms.ts`

- [x] Task 6: UserListView.vue 完整实现 (AC: #1, #2)
  - [x] 6.1 用户名搜索栏 + 查询/重置按钮
  - [x] 6.2 el-table 数据表格（用户名、VIP 状态标签、到期时间、注册时间、最后登录时间、操作列）
  - [x] 6.3 封停 VIP 确认弹窗 + 操作
  - [x] 6.4 el-pagination 分页组件

- [x] Task 7: RoomListView.vue 完整实现 (AC: #3, #4)
  - [x] 7.1 房间号搜索栏 + 查询/重置按钮
  - [x] 7.2 el-table 数据表格（房间号、房主、人数、创建时间、操作列）
  - [x] 7.3 强制解散确认弹窗 + 操作
  - [x] 7.4 自动刷新机制（轮询 30 秒）

## Dev Notes

### 关键架构决策

#### 1. 新增 lastLoginAt 字段（Prisma 迁移）

User 模型**当前没有** `lastLoginAt` 字段，但 AC1 要求显示最后登录时间。需要：

```prisma
// packages/server/prisma/schema.prisma
model User {
  id            Int       @id @default(autoincrement())
  username      String    @unique @db.VarChar(20)
  passwordHash  String    @db.VarChar(72)
  isVip         Boolean   @default(false)
  vipExpireAt   DateTime?
  drugTemplate  Json?
  lastLoginAt   DateTime?                    // ← 本 Story 新增
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  activatedCdks CdkCode[]

  @@map("users")
}
```

同时需要更新 `authService.ts` 的登录函数，在签发 Token 后追加：

```typescript
// packages/server/src/services/authService.ts — login 函数末尾追加
await prisma.user.update({
  where: { id: user.id },
  data: { lastLoginAt: new Date() },
})
```

**注意：** 仅在登录成功后更新，不要在 Token 验证/刷新时重复更新。

#### 2. adminUserService.ts — 用户查询与封停

```typescript
// packages/server/src/services/adminUserService.ts

import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, SOCKET_EVENTS } from '@drug-tracker/shared'
import { getIO } from '../config/socketInstance.js'
import { logger } from '../config/logger.js'

interface ListUsersParams {
  page: number
  pageSize: number
  username?: string   // 模糊匹配
}

interface UserListItem {
  id: number
  username: string
  isVip: boolean
  vipExpireAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

interface ListUsersResult {
  items: UserListItem[]
  total: number
  page: number
  pageSize: number
}

export async function listUsers(params: ListUsersParams): Promise<ListUsersResult> {
  const { page, pageSize, username } = params

  const where: Record<string, unknown> = {}
  if (username) where.username = { contains: username }

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        isVip: true,
        vipExpireAt: true,
        lastLoginAt: true,
        createdAt: true,
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ])

  return {
    items: items.map(item => ({
      id: item.id,
      username: item.username,
      isVip: item.isVip,
      vipExpireAt: item.vipExpireAt?.toISOString() ?? null,
      lastLoginAt: item.lastLoginAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  }
}

interface BanVipResult {
  userId: number
  username: string
}

export async function banVip(userId: number): Promise<BanVipResult> {
  if (!userId || !Number.isInteger(userId)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '用户 ID 无效')
  }

  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '用户不存在')
  }

  // 1. 更新数据库：撤销 VIP
  await prisma.user.update({
    where: { id: userId },
    data: { isVip: false, vipExpireAt: null },
  })

  // 2. 🚨 致命：必须销毁 Redis Session 使 JWT 立即失效
  //    原因：authMiddleware 从 JWT payload 读取 isVip（非 DB），
  //    旧 JWT 仍含 isVip:true，不删 Session 用户可继续享受 VIP 长达 24 小时
  const sessionKey = `user:${userId}:session`
  const prefsKey = `user:${userId}:prefs`

  // 读取旧 session 获取 socketId（用于强制踢出 Socket 连接）
  const oldSessionStr = await redisClient.get(sessionKey)
  if (oldSessionStr) {
    const oldSession = JSON.parse(oldSessionStr) as { token: string; socketId: string | null }
    if (oldSession.socketId) {
      // 3. Socket.io 强制下线（复用 authService.ts 互踢模式）
      const io = getIO()
      io.to(oldSession.socketId).emit(SOCKET_EVENTS.AUTH_FORCE_LOGOUT, {
        message: '您的 VIP 已被管理员封停，请重新登录',
      })
      io.in(oldSession.socketId).disconnectSockets(true)
    }
  }

  // 4. 物理删除 Session + 偏好缓存
  await redisClient.del(sessionKey, prefsKey)

  logger.info(`Admin ban VIP: userId=${userId}, username=${user.username}`)

  return { userId: user.id, username: user.username }
}
```

**设计要点：**
- `Promise.all` 并行查询 items + count
- `select` 仅选取需要的字段，不返回 passwordHash
- 模糊搜索使用 Prisma `contains`（自动参数化，无 SQL 注入风险）
- 封停前先 `findUnique` 检查用户存在性
- 审计日志将在 Story 7.6 实现，本 Story 仅用 `logger.info` 记录

#### 3. adminRoomService.ts — 房间列表与强制解散

```typescript
// packages/server/src/services/adminRoomService.ts

import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, SOCKET_EVENTS } from '@drug-tracker/shared'
import { getIO } from '../config/socketInstance.js'
import { logger } from '../config/logger.js'

interface RoomMemberEntry {
  userId: number
  username: string
  isHost: boolean
}

interface ActiveRoomItem {
  roomId: string
  hostUsername: string
  memberCount: number
  createdAt: string | null
}

export async function listActiveRooms(): Promise<ActiveRoomItem[]> {
  const rooms: ActiveRoomItem[] = []

  // SCAN 遍历所有 room:*:meta key（不用 KEYS，防阻塞）
  let cursor = '0'
  do {
    const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', 'room:*:meta', 'COUNT', 100)
    cursor = nextCursor

    // 🚨 Pipeline 批量 HGETALL，避免 N+1 串行查询风暴
    // 500 房间串行 HGETALL ≈ 250ms，Pipeline 批处理 ≈ 5ms
    if (keys.length > 0) {
      const pipeline = redisClient.pipeline()
      keys.forEach(key => pipeline.hgetall(key))
      const results = await pipeline.exec()

      results?.forEach(([err, meta], index) => {
        if (err || !meta || typeof meta !== 'object') return
        const metaObj = meta as Record<string, string>
        if (!metaObj.members || metaObj.status !== 'active') return

        const members: RoomMemberEntry[] = JSON.parse(metaObj.members)
        const host = members.find(m => m.isHost)
        const roomId = keys[index].replace('room:', '').replace(':meta', '')

        rooms.push({
          roomId,
          hostUsername: host?.username ?? '未知',
          memberCount: members.length,
          createdAt: metaObj.createdAt ?? null,
        })
      })
    }
  } while (cursor !== '0')

  return rooms
}

interface DissolveResult {
  roomId: string
  memberCount: number
}

export async function forceDissolveRoom(roomId: string): Promise<DissolveResult> {
  if (!roomId || typeof roomId !== 'string') {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '房间号不能为空')
  }

  const metaKey = `room:${roomId}:meta`
  const gridKey = `room:${roomId}:grid`

  // 1. 读取房间 meta
  const meta = await redisClient.hgetall(metaKey)
  if (!meta || !meta.members) {
    throw new AppError(400, ErrorCode.ROOM_NOT_FOUND, '房间不存在')
  }

  const members: RoomMemberEntry[] = JSON.parse(meta.members)
  const memberCount = members.length

  // 2. Pipeline 删除房间数据 + 清理所有成员的 activeRoom
  const pipeline = redisClient.pipeline()
  pipeline.del(metaKey)
  pipeline.del(gridKey)
  members.forEach(m => pipeline.del(`user:${m.userId}:activeRoom`))
  await pipeline.exec()

  // 3. Socket.io 广播 room:dissolved 给所有成员
  const io = getIO()
  io.to(roomId).emit(SOCKET_EVENTS.ROOM_DISSOLVED, {
    message: '房间已被管理员解散',
  })

  // 4. 强制所有 socket 离开该房间
  const sockets = await io.in(roomId).fetchSockets()
  for (const s of sockets) {
    s.leave(roomId)
  }

  logger.info(`Admin force dissolve room: roomId=${roomId}, memberCount=${memberCount}`)

  return { roomId, memberCount }
}
```

**设计要点：**

- **SCAN 而非 KEYS**：`KEYS room:*:meta` 会阻塞 Redis（O(N)），`SCAN` 游标迭代不阻塞
- **pipeline 批量删除**：一次网络往返完成 metaKey + gridKey + N 个 activeRoom 的清理
- **Socket.io 广播复用已有事件**：`ROOM_DISSOLVED` 事件已存在于 `socketEvents.ts`，客户端已有处理逻辑（清除 roomStore、跳转 lobby）。消息改为"房间已被管理员解散"以区分房主解散
- **fetchSockets() 强制离开**：`io.in(roomId).fetchSockets()` 获取所有在该房间的 socket 实例，逐一 `leave(roomId)` 确保 Socket.io Room 清空
- **无需 WATCH 事务**：管理员解散是管理端特权操作，不存在并发竞争，直接 pipeline 执行

#### 4. 路由实现

```typescript
// packages/server/src/routes/admin/users.ts

import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminUserService from '../../services/adminUserService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET / — 用户分页列表
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const username = req.query.username as string | undefined

    const result = await adminUserService.listUsers({ page, pageSize, username })
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// PUT /:userId/ban-vip — 封停 VIP
router.put('/:userId/ban-vip', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = Number(req.params.userId)
    const result = await adminUserService.banVip(userId)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
```

```typescript
// packages/server/src/routes/admin/rooms.ts

import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminRoomService from '../../services/adminRoomService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET / — 在线房间列表
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rooms = await adminRoomService.listActiveRooms()
    // 客户端筛选（房间数量有限，无需服务端分页）
    const search = (req.query.roomId as string | undefined)?.trim()
    const filtered = search ? rooms.filter(r => r.roomId.includes(search)) : rooms
    res.json({ code: 200, data: filtered })
  } catch (err) {
    next(err)
  }
})

// POST /:roomId/dissolve — 强制解散
router.post('/:roomId/dissolve', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await adminRoomService.forceDissolveRoom(req.params.roomId)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
```

**注册路由（app.ts 追加）：**

```typescript
// 在 import 区域追加
import adminUsersRouter from './routes/admin/users.js'
import adminRoomsRouter from './routes/admin/rooms.js'

// 在路由注册区域追加（放在 adminCdkCodesRouter 之后）
app.use('/api/admin/users', adminUsersRouter)
app.use('/api/admin/rooms', adminRoomsRouter)
```

#### 5. 前端 API 封装

```typescript
// packages/admin/src/api/users.ts

import request from './index'

export interface UserListItem {
  id: number
  username: string
  isVip: boolean
  vipExpireAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

export interface ListUsersParams {
  page: number
  pageSize: number
  username?: string
}

// 用户分页列表
export function listUsers(params: ListUsersParams) {
  return request.get('/admin/users', { params })
}

// 封停 VIP
export function banVip(userId: number) {
  return request.put(`/admin/users/${userId}/ban-vip`)
}
```

```typescript
// packages/admin/src/api/rooms.ts

import request from './index'

export interface ActiveRoomItem {
  roomId: string
  hostUsername: string
  memberCount: number
  createdAt: string | null
}

// 在线房间列表
export function listActiveRooms(roomId?: string) {
  const params: Record<string, string> = {}
  if (roomId) params.roomId = roomId
  return request.get('/admin/rooms', { params })
}

// 强制解散房间
export function forceDissolveRoom(roomId: string) {
  return request.post(`/admin/rooms/${roomId}/dissolve`)
}
```

#### 6. UserListView.vue 实现

```vue
<!-- packages/admin/src/views/users/UserListView.vue -->
<template>
  <div class="view-container">
    <!-- 搜索栏 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true" :model="filters">
        <el-form-item label="用户名">
          <el-input v-model="filters.username" placeholder="输入用户名搜索" clearable style="width: 200px" @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据表格 -->
    <el-card>
      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="用户名" prop="username" width="140" />
        <el-table-column label="VIP 状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.isVip ? 'success' : 'info'">{{ row.isVip ? 'VIP' : '普通' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="VIP 到期时间" width="180">
          <template #default="{ row }">{{ formatTime(row.vipExpireAt) }}</template>
        </el-table-column>
        <el-table-column label="注册时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="最后登录" width="180">
          <template #default="{ row }">{{ formatTime(row.lastLoginAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.isVip"
              type="danger"
              link
              @click="handleBanVip(row)"
            >封停 VIP</el-button>
            <span v-else style="color: #999">-</span>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top: 16px; display: flex; justify-content: flex-end">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="fetchList"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listUsers, banVip } from '@/api/users'
import type { UserListItem } from '@/api/users'

const loading = ref(false)
const tableData = ref<UserListItem[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

const filters = reactive({ username: '' })

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: currentPage.value, pageSize }
    if (filters.username) params.username = filters.username
    const res = await listUsers(params as Parameters<typeof listUsers>[0])
    tableData.value = res.data.items
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  currentPage.value = 1
  fetchList()
}

function handleReset() {
  filters.username = ''
  currentPage.value = 1
  fetchList()
}

async function handleBanVip(row: UserListItem) {
  try {
    await ElMessageBox.confirm(
      `确定封停用户「${row.username}」的 VIP 权限？此操作将立即生效且不可撤销。`,
      '封停 VIP 确认',
      { confirmButtonText: '确认封停', cancelButtonText: '取消', type: 'warning' }
    )
    await banVip(row.id)
    ElMessage.success(`已封停用户「${row.username}」的 VIP`)
    fetchList()
  } catch {
    // 用户取消或 axios 拦截器已处理
  }
}

onMounted(fetchList)
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
```

#### 7. RoomListView.vue 实现

```vue
<!-- packages/admin/src/views/rooms/RoomListView.vue -->
<template>
  <div class="view-container">
    <!-- 搜索栏 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true" :model="filters">
        <el-form-item label="房间号">
          <el-input v-model="filters.roomId" placeholder="输入房间号搜索" clearable style="width: 200px" @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据表格 -->
    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>在线房间（{{ tableData.length }} 个）</span>
          <el-button @click="fetchList" :loading="loading">刷新</el-button>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="房间号" prop="roomId" width="140">
          <template #default="{ row }">
            <span style="font-family: monospace; font-weight: bold">{{ row.roomId }}</span>
          </template>
        </el-table-column>
        <el-table-column label="房主" prop="hostUsername" width="140" />
        <el-table-column label="当前人数" width="100" align="center">
          <template #default="{ row }">
            <el-tag>{{ row.memberCount }} / 8</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button type="danger" link @click="handleDissolve(row)">强制解散</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="tableData.length === 0 && !loading" style="text-align: center; padding: 40px; color: #999">
        当前没有在线房间
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listActiveRooms, forceDissolveRoom } from '@/api/rooms'
import type { ActiveRoomItem } from '@/api/rooms'

const loading = ref(false)
const tableData = ref<ActiveRoomItem[]>([])
const filters = reactive({ roomId: '' })
let refreshTimer: ReturnType<typeof setInterval> | null = null

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

async function fetchList() {
  loading.value = true
  try {
    const search = filters.roomId.trim() || undefined
    const res = await listActiveRooms(search)
    tableData.value = res.data
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  fetchList()
}

function handleReset() {
  filters.roomId = ''
  fetchList()
}

async function handleDissolve(room: ActiveRoomItem) {
  try {
    await ElMessageBox.confirm(
      `确定强制解散房间「${room.roomId}」？该房间当前有 ${room.memberCount} 人，所有成员将被踢出。`,
      '强制解散确认',
      { confirmButtonText: '确认解散', cancelButtonText: '取消', type: 'warning' }
    )
    const res = await forceDissolveRoom(room.roomId)
    ElMessage.success(`已解散房间「${room.roomId}」，${res.data.memberCount} 名成员已被踢出`)
    fetchList()
  } catch {
    // 用户取消或 axios 拦截器已处理
  }
}

onMounted(() => {
  fetchList()
  // 自动刷新：每 30 秒轮询（房间是实时数据）
  refreshTimer = setInterval(fetchList, 30000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
```

**UI 约束：**
- 使用 Element Plus 组件：ElCard、ElForm（inline）、ElTable、ElPagination、ElTag、ElMessageBox
- VIP 状态标签：success=VIP、info=普通
- 房间号使用 monospace 等宽字体
- 所有时间使用 `toLocaleString('zh-CN')` 格式化
- 房间列表无分页（房间数量有限，通常不超过几百个），使用全量返回 + 客户端筛选
- 房间列表 30 秒自动刷新（实时性要求）

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `schema.prisma` User 模型 | 已有 id/username/isVip/vipExpireAt/createdAt | **修改** — 新增 `lastLoginAt DateTime?` 字段 |
| `authService.ts` | 已有登录逻辑 | **修改** — 登录成功后追加 `lastLoginAt` 更新 |
| `adminUserService.ts` | **不存在** | **新建** — listUsers + banVip |
| `adminRoomService.ts` | **不存在** | **新建** — listActiveRooms + forceDissolveRoom |
| `routes/admin/users.ts` | **不存在** | **新建** — GET / + PUT /:userId/ban-vip |
| `routes/admin/rooms.ts` | **不存在** | **新建** — GET / + POST /:roomId/dissolve |
| `app.ts` | 已有 3 组 admin 路由 | **修改** — 追加 adminUsersRouter + adminRoomsRouter |
| `admin/src/api/users.ts` | **不存在** | **新建** — listUsers + banVip |
| `admin/src/api/rooms.ts` | **不存在** | **新建** — listActiveRooms + forceDissolveRoom |
| `admin/UserListView.vue` | el-empty 占位 | **修改** — 完整实现 |
| `admin/RoomListView.vue` | el-empty 占位 | **修改** — 完整实现 |
| `adminAuthMiddleware.ts` | Story 7.1 创建 | **不修改** — 路由声明 `router.use(adminAuthMiddleware)` |
| `socketEvents.ts` | 已有 ROOM_DISSOLVED | **不修改** — 直接使用 |
| `errorCodes.ts` | 已有 ROOM_NOT_FOUND/VALIDATION_ERROR | **不修改** — 直接使用 |
| `config/socketInstance.ts` | 已有 getIO() | **不修改** — 房间解散时获取 io 实例 |
| `config/redis.ts` | 已有 redisClient | **不修改** — SCAN + pipeline 操作 |
| `roomHandler.ts` | 已有房主解散逻辑 | **不修改** — 管理端解散使用独立的 adminRoomService |
| `shared/types/api.ts` | 已有 PaginatedResponse | **不修改** — 用户列表复用 |
| `admin/api/index.ts` | axios 实例 + 拦截器 | **不修改** — 所有 API 都走 axios |
| `admin/router/index.ts` | 已有 /users 和 /rooms 路由 | **不修改** — 路由已配置 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/server/prisma/schema.prisma` | User 模型新增 `lastLoginAt DateTime?` |
| **新建** | `packages/server/prisma/migrations/*_add_user_last_login_at/` | Prisma 迁移文件 |
| **修改** | `packages/server/src/services/authService.ts` | 登录成功后更新 lastLoginAt |
| **新建** | `packages/server/src/services/adminUserService.ts` | listUsers + banVip（含 Redis Session 销毁 + Socket.io 强制下线） |
| **新建** | `packages/server/src/services/adminRoomService.ts` | listActiveRooms + forceDissolveRoom |
| **新建** | `packages/server/src/routes/admin/users.ts` | GET / + PUT /:userId/ban-vip |
| **新建** | `packages/server/src/routes/admin/rooms.ts` | GET / + POST /:roomId/dissolve |
| **修改** | `packages/server/src/app.ts` | 追加 adminUsersRouter + adminRoomsRouter |
| **新建** | `packages/admin/src/api/users.ts` | listUsers + banVip API |
| **新建** | `packages/admin/src/api/rooms.ts` | listActiveRooms + forceDissolveRoom API |
| **修改** | `packages/admin/src/views/users/UserListView.vue` | 完整实现用户管控页面 |
| **修改** | `packages/admin/src/views/rooms/RoomListView.vue` | 完整实现房间管理页面 |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）：**
```typescript
// ✅ 正确（服务端内部导入必须带 .js）
import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { logger } from '../config/logger.js'
import { redisClient } from '../config/redis.js'
import { getIO } from '../config/socketInstance.js'
```

**2. AppError 错误模式：**
```typescript
throw new AppError(400, ErrorCode.VALIDATION_ERROR, '用户 ID 无效')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try { ... } catch (err) { next(err) }
})
```

**4. 分页查询参数标准化（参考 admin/drugs.ts）：**
```typescript
const page = Math.max(1, Number(req.query.page) || 1)
const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
```

**5. 服务层导出命名函数（非 class）：**
```typescript
export async function listUsers(params: ListUsersParams): Promise<ListUsersResult> { ... }
```

**6. API 响应格式：**
```typescript
// 分页列表
{ code: 200, data: { items: [...], total: number, page: number, pageSize: number } }
// 操作成功
{ code: 200, data: { userId: 1, username: "xxx" } }
// 房间列表（非分页，全量）
{ code: 200, data: [{ roomId, hostUsername, memberCount, createdAt }] }
// 错误
{ code: 4xx, error: "VALIDATION_ERROR", message: "中文提示" }
```

**7. 前端 API 封装模式：**
```typescript
export function listUsers(params: ListUsersParams) {
  return request.get('/admin/users', { params })
}
```

**8. Vue 组件模式（参考 DrugDictView.vue）：**
```typescript
const loading = ref(false)
const tableData = ref<SomeType[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

async function fetchList() {
  loading.value = true
  try {
    const res = await someApi({ page: currentPage.value, pageSize })
    tableData.value = res.data.items
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

onMounted(fetchList)
```

**9. ElMessageBox 确认弹窗模式：**
```typescript
await ElMessageBox.confirm('提示文本', '标题', {
  confirmButtonText: '确认', cancelButtonText: '取消', type: 'warning'
})
```

**10. 禁止 any 类型 — 使用 unknown + 类型守卫**

**11. Node.js 内置模块导入：**
```typescript
import crypto from 'node:crypto'  // node: 前缀
```

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| "僵尸 VIP"—封停后用户仍享 VIP 24 小时 | **致命** — `authMiddleware` 从 JWT payload 读取 `isVip`（非 DB），旧 JWT 仍含 `isVip:true`。**必须**在封停时同步执行：(1) `DEL user:{userId}:session` 销毁 Session 使 JWT 校验失败 (2) `DEL user:{userId}:prefs` 清除 VIP 偏好缓存 (3) 通过 `getIO().to(socketId).emit(FORCE_LOGOUT)` 踢出在线连接 |
| Redis KEYS 阻塞 | **致命** — 遍历房间**必须**使用 `SCAN` 游标迭代，**禁止**使用 `KEYS room:*:meta`（O(N) 阻塞整个 Redis 实例） |
| N+1 HGETALL 查询风暴 | **已处理** — SCAN 返回的 keys 使用 `pipeline().hgetall()` 批量查询，500 房间从 ~250ms 降至 ~5ms |
| 封停已封停用户 | **已处理** — 只有 `isVip=true` 的用户行才显示"封停 VIP"按钮，`isVip=false` 显示"-" |
| 解散不存在的房间 | **已处理** — `forceDissolveRoom` 先 `hgetall` 检查房间存在性，不存在返回 400 |
| Socket.io 广播到空房间 | **无影响** — `io.to(roomId).emit()` 对不存在的 Room 是 no-op |
| 解散后客户端状态不清 | **已处理** — 客户端已有 `ROOM_DISSOLVED` 事件监听器（useWebSocket.ts），自动清除 roomStore + 跳转 lobby |
| fetchSockets 返回空 | **无影响** — `fetchSockets()` 返回空数组时 for 循环不执行 |
| 管理员封停自己的账号 | **无影响** — 管理员和用户是独立的认证体系（Admin 模型 vs User 模型），管理员封停的是 User 的 VIP |
| Prisma 迁移失败 | **低风险** — `lastLoginAt` 是可选字段（DateTime?），默认 null，不影响现有数据 |
| 并发解散同一房间 | **已处理** — 第二个请求 `hgetall` 返回空对象，抛出 ROOM_NOT_FOUND |
| lastLoginAt 时区问题 | **已处理** — Prisma DateTime 存储 UTC，前端 `toLocaleString('zh-CN')` 自动转换为本地时区 |
| user:*:activeRoom 孤儿 Key | **已处理** — `forceDissolveRoom` 遍历 members 清理所有成员的 activeRoom Key |
| 分页参数注入 | **已处理** — `Math.max(1, ...)` 和 `Math.min(100, ...)` 确保合法范围 |
| username 模糊搜索 SQL 注入 | **无风险** — Prisma `contains` 自动参数化 |
| 未鉴权访问 | **已处理** — `router.use(adminAuthMiddleware)` 全局保护所有路由 |
| 房间列表数据量过大 | **低风险** — 系统设计为 500 并发房间上限，全量返回可接受；如未来扩展可加分页 |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）
**测试执行目录：** `packages/server`

**adminUserService.test.ts：**
1. listUsers — 默认分页返回 items + total
2. listUsers — username 模糊匹配
3. listUsers — 不返回 passwordHash
4. banVip — 成功：isVip 设为 false、vipExpireAt 设为 null
5. banVip — 成功：删除 Redis Session（user:{userId}:session）
6. banVip — 成功：删除 Redis 偏好缓存（user:{userId}:prefs）
7. banVip — 成功：在线用户收到 FORCE_LOGOUT 并被断开连接
8. banVip — 成功：用户无在线 Socket 时仅删 Session 不报错
9. banVip — 失败：userId 不存在返回 400
10. banVip — 失败：userId 无效返回 400

**adminRoomService.test.ts：**
1. listActiveRooms — 返回所有活跃房间（使用 pipeline 批量 HGETALL）
2. listActiveRooms — 跳过非 active 状态房间
3. listActiveRooms — 跳过 pipeline 返回错误的 key
4. listActiveRooms — 无房间返回空数组
4. forceDissolveRoom — 成功：删除 meta + grid + activeRoom、广播 ROOM_DISSOLVED
5. forceDissolveRoom — 失败：roomId 为空返回 400
6. forceDissolveRoom — 失败：房间不存在返回 400

**routes/admin/users.test.ts：**
1. GET /api/admin/users — 200 + 分页结果
2. GET /api/admin/users?username=test — 搜索返回
3. PUT /api/admin/users/1/ban-vip — 200 + 封停成功
4. PUT /api/admin/users/999/ban-vip — 400（用户不存在）
5. 所有端点无 Token → 401

**routes/admin/rooms.test.ts：**
1. GET /api/admin/rooms — 200 + 房间列表
2. GET /api/admin/rooms?roomId=1234 — 搜索返回
3. POST /api/admin/rooms/1234/dissolve — 200 + 解散成功
4. POST /api/admin/rooms/9999/dissolve — 400（房间不存在）
5. 所有端点无 Token → 401

**Mock 策略：**
```typescript
// adminUserService.test.ts
vi.mock('../config/database.js', () => ({
  prisma: {
    user: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    }
  }
}))
vi.mock('../config/redis.js', () => ({
  redisClient: {
    get: vi.fn(),
    del: vi.fn(),
  }
}))
vi.mock('../config/socketInstance.js', () => ({
  getIO: vi.fn(() => ({
    to: vi.fn(() => ({ emit: vi.fn() })),
    in: vi.fn(() => ({ disconnectSockets: vi.fn() })),
  }))
}))
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))

// adminRoomService.test.ts
vi.mock('../config/redis.js', () => ({
  redisClient: {
    scan: vi.fn(),
    hgetall: vi.fn(),
    pipeline: vi.fn(() => ({
      del: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    })),
  }
}))
vi.mock('../config/socketInstance.js', () => ({
  getIO: vi.fn(() => ({
    to: vi.fn(() => ({
      emit: vi.fn(),
    })),
    in: vi.fn(() => ({
      fetchSockets: vi.fn().mockResolvedValue([]),
    })),
  }))
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **7.1** 管理员登录认证 | **前置依赖** | adminAuthMiddleware 由 7.1 创建，本 Story 直接使用 |
| **7.2** 卡密批量生成 | **参考模式** | admin 路由注册模式、service 文件组织模式的参考 |
| **7.3** 卡密管理查询导出 | **参考模式** | 分页查询、ElTable、ElPagination 的参考实现 |
| **7.5** 运营数据看板 | **无依赖** | 独立功能域 |
| **7.6** 审计日志系统 | **后续 Story** | 封停 VIP 和解散房间操作将在 7.6 补充审计日志记录，本 Story 仅用 logger.info 记录 |
| **3.x** 房间系列 | **数据依赖** | 本 Story 的房间解散逻辑读取 3.x 创建的 Redis 房间数据结构 |

### 上一故事关键经验（来自 Story 7.3）

- **扩展已有 service 文件**：管理端操作按领域组织，CDK 操作在 adminCdkService.ts、用户操作在 adminUserService.ts
- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **AppError 模式**：`throw new AppError(code, ErrorCode.XXX, message)`
- **路由 try/catch + next**：统一错误处理
- **adminAuthMiddleware**：`router.use(adminAuthMiddleware)` 全局保护
- **前端 API**：`request.get/put/post` 走 axios 实例（baseURL 已含 `/api`）
- **Element Plus**：ElTable + ElPagination + ElMessageBox.confirm
- **禁止 any 类型**
- **co-located 测试**
- **从 `packages/server` 执行测试**

### Project Structure Notes

- `adminUserService.ts` 新建于 `packages/server/src/services/`（与 adminCdkService.ts 同级）
- `adminRoomService.ts` 新建于 `packages/server/src/services/`
- `routes/admin/users.ts` 新建于 `packages/server/src/routes/admin/`（与 cdkCodes.ts 同级）
- `routes/admin/rooms.ts` 新建于 `packages/server/src/routes/admin/`
- `admin/src/api/users.ts` 新建于管理后台 `src/api/`（与 cdk.ts 同级）
- `admin/src/api/rooms.ts` 新建于管理后台 `src/api/`
- `admin/UserListView.vue` 已存在（占位页面）— 本 Story 完整重写
- `admin/RoomListView.vue` 已存在（占位页面）— 本 Story 完整重写
- `app.ts` 追加两行路由注册
- `schema.prisma` User 模型追加一个字段 + Prisma 迁移
- `authService.ts` 追加一行 lastLoginAt 更新
- 无需安装任何额外 npm 依赖

### 关于房间 createdAt 字段

当前 Redis `room:*:meta` hash 中**没有** `createdAt` 字段。AC3 要求显示"创建时间"。处理方式：

- `listActiveRooms()` 读取 `meta.createdAt`，如果不存在返回 `null`
- 前端显示 `-` 表示未知
- 房间 createdAt 字段的补充（在创建房间时写入 Redis）属于**跨 Story 改动**，如需精确显示应在后续维护中补充

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 7.4: 用户管控与房间强制解散]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-706 封停账号 + 强制解散房间]
- [Source: _bmad-output/planning-artifacts/architecture.md # API Boundaries /api/admin/*]
- [Source: _bmad-output/planning-artifacts/architecture.md # Redis 数据结构 room:{id}:meta + room:{id}:grid]
- [Source: _bmad-output/planning-artifacts/architecture.md # Socket.io 事件命名规范]
- [Source: packages/server/prisma/schema.prisma # User 模型（id/username/isVip/vipExpireAt/createdAt）]
- [Source: packages/server/src/socket/handlers/roomHandler.ts # 房主解散房间逻辑（ROOM_LEAVE host 分支）]
- [Source: packages/server/src/config/socketInstance.ts # getIO() Socket.io 实例获取]
- [Source: packages/server/src/config/redis.ts # redisClient ioredis 实例]
- [Source: packages/server/src/middleware/adminAuthMiddleware.ts # Admin JWT 验证 + req.admin 注入]
- [Source: packages/server/src/middleware/errorHandler.ts # AppError 类定义]
- [Source: packages/server/src/routes/admin/drugs.ts # admin 路由模式参考（GET / 分页 + router.use(adminAuthMiddleware)）]
- [Source: packages/server/src/app.ts # 路由注册模式（app.use('/api/admin/xxx', xxxRouter)）]
- [Source: packages/shared/src/constants/socketEvents.ts # ROOM_DISSOLVED = 'room:dissolved']
- [Source: packages/shared/src/constants/errorCodes.ts # ROOM_NOT_FOUND / VALIDATION_ERROR / USER_BLOCKED]
- [Source: packages/shared/src/types/api.ts # PaginatedResponse 分页响应类型]
- [Source: packages/admin/src/api/index.ts # axios 实例 baseURL='/api' + admin_token 注入 + 响应拦截器]
- [Source: packages/admin/src/views/drugs/DrugDictView.vue # 表格+分页 UI 模式参考]
- [Source: packages/admin/src/views/users/UserListView.vue # 当前占位页面（"功能开发中..."）]
- [Source: packages/admin/src/views/rooms/RoomListView.vue # 当前占位页面（"功能开发中..."）]
- [Source: packages/admin/src/router/index.ts # /users 和 /rooms 路由已配置]
- [Source: _bmad-output/implementation-artifacts/7-3-cdk-management-query-export-and-batch-revoke.md # 前置 Story 参考]
- [Source: _bmad-output/implementation-artifacts/7-1-admin-login-authentication.md # adminAuthMiddleware 创建]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无异常，所有测试一次通过。

### Completion Notes List

- Task 1: schema.prisma 新增 lastLoginAt DateTime? 字段，Prisma 迁移成功，authService.ts 登录后更新 lastLoginAt。authService.test.ts 新增 update mock 和 lastLoginAt 测试，22/22 通过。
- Task 2: 新建 adminUserService.ts，实现 listUsers（分页+模糊搜索）和 banVip（VIP 撤销 + Redis Session 销毁 + Socket.io FORCE_LOGOUT）。12/12 测试通过。
- Task 3: 新建 adminRoomService.ts，实现 listActiveRooms（SCAN + pipeline 批量 HGETALL）和 forceDissolveRoom（删除 Redis 数据 + Socket.io 广播 + 成员 leave）。8/8 测试通过。
- Task 4: 新建 routes/admin/users.ts 和 rooms.ts，app.ts 注册路由。12/12 路由集成测试通过。
- Task 5: 新建 admin/src/api/users.ts 和 rooms.ts，遵循现有 axios 封装模式。
- Task 6: UserListView.vue 从占位页面重写为完整用户管控页面（搜索 + 表格 + 封停弹窗 + 分页）。
- Task 7: RoomListView.vue 从占位页面重写为完整房间管理页面（搜索 + 表格 + 解散弹窗 + 30秒自动刷新）。
- 全量回归测试：290/290 通过，0 回归。

### Change Log

- 2026-03-23: Story 7.4 完整实现 — 用户管控（分页列表、封停 VIP、强制下线）+ 房间管理（在线房间列表、强制解散）

### File List

- `packages/server/prisma/schema.prisma` — 修改：User 模型新增 lastLoginAt DateTime?
- `packages/server/prisma/migrations/20260323020929_add_user_last_login_at/migration.sql` — 新建：Prisma 迁移
- `packages/server/src/services/authService.ts` — 修改：登录成功后更新 lastLoginAt
- `packages/server/src/services/authService.test.ts` — 修改：新增 update mock 和 lastLoginAt 测试
- `packages/server/src/services/adminUserService.ts` — 新建：listUsers + banVip
- `packages/server/src/services/adminUserService.test.ts` — 新建：12 个单元测试
- `packages/server/src/services/adminRoomService.ts` — 新建：listActiveRooms + forceDissolveRoom
- `packages/server/src/services/adminRoomService.test.ts` — 新建：8 个单元测试
- `packages/server/src/routes/admin/users.ts` — 新建：GET / + PUT /:userId/ban-vip
- `packages/server/src/routes/admin/users.test.ts` — 新建：6 个路由集成测试
- `packages/server/src/routes/admin/rooms.ts` — 新建：GET / + POST /:roomId/dissolve
- `packages/server/src/routes/admin/rooms.test.ts` — 新建：6 个路由集成测试
- `packages/server/src/app.ts` — 修改：注册 adminUsersRouter + adminRoomsRouter
- `packages/admin/src/api/users.ts` — 新建：listUsers + banVip API
- `packages/admin/src/api/rooms.ts` — 新建：listActiveRooms + forceDissolveRoom API
- `packages/admin/src/views/users/UserListView.vue` — 修改：完整实现用户管控页面
- `packages/admin/src/views/rooms/RoomListView.vue` — 修改：完整实现房间管理页面
