# Story 7.5: 运营数据看板

Status: review

## Story

As a 管理员,
I want 在一个看板上看到实时运营数据和关键业务指标,
So that 我可以快速掌握平台运营状况并及时发现异常。

## Acceptance Criteria (AC)

### AC1: 实时监控模块
```
Given 管理员进入 DashboardView.vue
When 页面加载
Then 显示当前在线并发人数（通过 Socket.io 连接数统计）
And 显示当前进行中的房间数（Redis 中活跃 room:*:meta 数量）
And 实时监控模块数据每 10 秒自动刷新
```

### AC2: 转化与留存模块
```
Given 管理员进入 DashboardView.vue
When 页面加载
Then 显示日活跃用户数（DAU）— 通过 Redis HyperLogLog（Socket.io 连接层埋点）统计
And 显示本周新注册免费账号数
And 显示卡密核销率（已使用 / 总生成）
```

### AC3: 营收预警模块
```
Given 管理员进入 DashboardView.vue
When 页面加载
Then 显示即将到期（3 天内）的 VIP 账号列表（用户名 + 到期时间）
```

### AC4: 风控审计模块
```
Given 管理员进入 DashboardView.vue
When 页面加载
Then 显示异常高频登录日志（同一账号 10 分钟内多 IP 切换的记录）
And 每条记录显示：用户名、IP 数、IP 列表、最近登录时间
```

### AC5: 安全与鉴权
```
Given 所有看板 API 端点
When 请求不含有效 admin token
Then 返回 401
And 所有端点均需 adminAuthMiddleware 保护
```

## Tasks / Subtasks

- [x] Task 1: 安装 dayjs 时区依赖 (AC: #2, #3)
  - [x] 1.1 在 `packages/server` 安装 `dayjs`：`pnpm add dayjs`
  - [x] 1.2 新建 `packages/server/src/utils/dateUtils.ts` — 封装时区安全的日期边界函数

- [x] Task 2: Prisma Schema 新增 LoginLog 模型 + 迁移 (AC: #4)
  - [x] 2.1 在 `schema.prisma` 新增 `LoginLog` 模型（id, userId, ip, createdAt）
  - [x] 2.2 在 `User` 模型新增 `loginLogs LoginLog[]` 关系
  - [x] 2.3 执行 `npx prisma migrate dev --name add-login-log`

- [x] Task 3: 用户登录 IP 记录 + 风控实时判定 (AC: #4)
  - [x] 3.1 修改 `authService.ts` login 函数签名，新增 `ip: string` 参数
  - [x] 3.2 登录成功后插入 `LoginLog` 记录（持久化审计底表）
  - [x] 3.3 登录成功后执行 Redis ZSET IP 追踪 + 风控告警队列推送
  - [x] 3.4 修改用户登录路由 handler，传递 `req.ip` 给 authService.login

- [x] Task 4: Socket.io 心跳层 DAU HyperLogLog 埋点 (AC: #2)
  - [x] 4.1 修改 `socketAuth.ts` 或 socket connection handler，连接成功时执行 `PFADD dau:{YYYY-MM-DD} userId`
  - [x] 4.2 设置 DAU key 的 TTL（48 小时自动过期）

- [x] Task 5: 服务端看板数据服务 (AC: #1~#4)
  - [x] 5.1 新建 `packages/server/src/services/adminDashboardService.ts`
  - [x] 5.2 实现 `getRealtimeStats()` — 在线人数 + 活跃房间数 + **8 秒 Redis 短缓存**
  - [x] 5.3 实现 `getDashboardStats()` — DAU(PFCOUNT) + 本周新注册(dayjs 时区安全) + 卡密核销率 + 到期 VIP + 异常登录(LRANGE 告警队列)

- [x] Task 6: 服务端路由 (AC: #1~#5)
  - [x] 6.1 新建 `packages/server/src/routes/admin/dashboard.ts`
  - [x] 6.2 实现 `GET /realtime` — 实时监控数据
  - [x] 6.3 实现 `GET /stats` — 全量统计数据
  - [x] 6.4 在 `app.ts` 注册路由

- [x] Task 7: 前端 API 封装 (AC: #1~#4)
  - [x] 7.1 新建 `packages/admin/src/api/dashboard.ts`

- [x] Task 8: DashboardView.vue 完整实现 (AC: #1~#4)
  - [x] 8.1 实时监控模块（在线人数 + 房间数 + 自动刷新）
  - [x] 8.2 转化与留存模块（DAU + 新注册 + 核销率）
  - [x] 8.3 营收预警模块（即将到期 VIP 表格）
  - [x] 8.4 风控审计模块（异常登录表格）

## Dev Notes

### 关键架构决策

#### 1. 新增 LoginLog 模型（Prisma 迁移）

AC4 要求显示"同一账号 10 分钟内多 IP 切换的记录"。当前系统**没有**结构化的登录 IP 记录，只有 Winston 非结构化日志。需要新增 `LoginLog` 表：

```prisma
// packages/server/prisma/schema.prisma

model LoginLog {
  id        Int      @id @default(autoincrement())
  userId    Int
  ip        String   @db.VarChar(45)
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id])

  @@index([userId, createdAt])
  @@index([createdAt])
  @@map("login_logs")
}
```

同时在 User 模型追加关系字段：

```prisma
model User {
  // ... 已有字段
  loginLogs   LoginLog[]     // ← 本 Story 新增
}
```

**设计要点：**
- `ip` 用 VarChar(45) 兼容 IPv6（最长 45 字符）
- 双索引：`[userId, createdAt]` 加速异常检测查询，`[createdAt]` 加速清理
- 关系字段 `user` 用于 Prisma include 查询获取 username

#### 2. 修改 authService.ts — 登录 IP 记录 + 风控实时判定

在 `authService.ts` 的 `login` 函数中追加三层逻辑：持久化 LoginLog → ZSET IP 追踪 → 风控告警队列推送。

```typescript
// packages/server/src/services/authService.ts — login 函数签名变更
export async function login(username: string, password: string, ip: string): Promise<LoginResult> {
  // ... 已有登录逻辑 ...

  // ====== 本 Story 新增：登录 IP 记录 + 风控判定 ======

  // 1. 持久化审计底表（LoginLog）
  await prisma.loginLog.create({
    data: { userId: user.id, ip: ip || 'unknown' },
  })

  // 2. Redis ZSET 追踪近 10 分钟 IP（score = timestamp, member = IP）
  const ipSetKey = `user:${user.id}:recent_ips`
  const tenMinsAgo = Date.now() - 10 * 60 * 1000
  await redisClient.zadd(ipSetKey, Date.now(), ip)
  await redisClient.zremrangebyscore(ipSetKey, 0, tenMinsAgo)
  await redisClient.expire(ipSetKey, 600) // 10 分钟 TTL 兜底

  // 3. 风控判定：同账号 10 分钟内 >= 3 个不同 IP → 推入告警队列
  const distinctIps = await redisClient.zcard(ipSetKey)
  if (distinctIps >= 3) {
    const alertKey = 'dashboard:risk_alerts'
    const allIps = await redisClient.zrange(ipSetKey, 0, -1)
    const alertData = JSON.stringify({
      userId: user.id,
      username: user.username,
      ipCount: distinctIps,
      ips: allIps,
      latestAt: new Date().toISOString(),
    })
    await redisClient.lpush(alertKey, alertData)
    await redisClient.ltrim(alertKey, 0, 49) // 只保留最近 50 条告警
    logger.warn(`Risk alert: userId=${user.id} has ${distinctIps} IPs in 10min`, { ips: allIps })
  }

  // ... 返回 token 等 ...
}
```

**注意：** 需要同步修改用户登录路由 handler，传递 `req.ip`：

```typescript
// packages/server/src/routes/auth.ts（或实际的用户登录路由文件）
const result = await authService.login(username, password, req.ip || 'unknown')
```

**设计要点：**
- **三层架构**：LoginLog（持久审计）+ ZSET（滑动窗口 IP 追踪）+ List（告警队列）
- `ZSET` 自动按 score 排序，`ZREMRANGEBYSCORE` 清理过期 IP，`EXPIRE` 兜底防止孤儿 key
- 告警队列 `LTRIM 0 49` 确保最多 50 条，不撑爆 Redis
- Dashboard 只需 `LRANGE dashboard:risk_alerts 0 -1` 即可获取全部告警，O(N) 但 N <= 50
- `ZCARD` 返回去重后的 IP 数量（ZSET member 天然去重）

#### 2b. Socket.io 心跳层 DAU HyperLogLog 埋点

**解决跨夜长连接 DAU 漏算问题：** 玩家 23:00 登录、02:00 仍在对战，`lastLoginAt` 停留在昨天，导致今日 DAU 漏算。必须在 Socket.io 连接层用 HyperLogLog 补充记录。

```typescript
// packages/server/src/socket/middleware/socketAuth.ts — 连接成功后追加
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
dayjs.extend(utc)
dayjs.extend(timezone)

// 在 socket 连接认证成功后（next() 之前或之后均可）
const todayStr = dayjs().tz('Asia/Shanghai').format('YYYY-MM-DD')
const dauKey = `dau:${todayStr}`
await redisClient.pfadd(dauKey, String(socket.data.userId))
// 设置 48 小时过期（跨夜 + 一天缓冲）
await redisClient.expire(dauKey, 48 * 3600)
```

**设计要点：**
- `PFADD` 是 O(1) 操作，对每次连接/重连零性能影响
- HyperLogLog 标准误差 0.81%，对千级用户量误差 < 10 人，完全可接受
- 每个 DAU key 仅占 ~12KB 内存
- 使用 `dayjs.tz('Asia/Shanghai')` 确保按北京时间划分日期
- 48 小时 TTL 保证自动清理

#### 3. dateUtils.ts — 时区安全的日期边界工具

```typescript
// packages/server/src/utils/dateUtils.ts

import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'

dayjs.extend(utc)
dayjs.extend(timezone)

const BIZ_TZ = 'Asia/Shanghai' // 业务时区，固定北京时间

/** 今日 00:00（北京时间），返回 UTC Date 用于 Prisma/Redis */
export function startOfTodayCST(): Date {
  return dayjs().tz(BIZ_TZ).startOf('day').toDate()
}

/** 本周一 00:00（北京时间） */
export function startOfWeekCST(): Date {
  return dayjs().tz(BIZ_TZ).startOf('week').add(1, 'day').toDate()
  // dayjs startOf('week') 返回周日，+1 day = 周一
}

/** 今日日期字符串 YYYY-MM-DD（北京时间），用于 Redis DAU key */
export function todayStrCST(): string {
  return dayjs().tz(BIZ_TZ).format('YYYY-MM-DD')
}
```

**严禁使用 `new Date().setHours(0,0,0,0)` 计算零点！** 服务器部署在 UTC 环境下，裸 `Date` 零点 = 北京时间 08:00，会导致 DAU/新注册等指标每天 08:00 才重置。

#### 4. adminDashboardService.ts — 看板数据服务

```typescript
// packages/server/src/services/adminDashboardService.ts

import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { getIO } from '../config/socketInstance.js'
import { logger } from '../config/logger.js'
import { startOfTodayCST, startOfWeekCST, todayStrCST } from '../utils/dateUtils.js'

// ========== 实时监控（带 8 秒短缓存） ==========

interface RealtimeStats {
  onlineUsers: number
  activeRooms: number
}

export async function getRealtimeStats(): Promise<RealtimeStats> {
  // 🚨 致命防御：接口级短缓存，拦截多管理员并发轮询导致的 SCAN 风暴
  const cacheKey = 'dashboard:realtime_stats'
  const cached = await redisClient.get(cacheKey)
  if (cached) {
    return JSON.parse(cached) as RealtimeStats
  }

  // 1. 在线并发人数 — Socket.io Engine 层连接计数
  const io = getIO()
  const onlineUsers = io.engine.clientsCount

  // 2. 活跃房间数 — SCAN 计数（不加载数据）
  let activeRooms = 0
  let cursor = '0'
  do {
    const [nextCursor, keys] = await redisClient.scan(
      cursor, 'MATCH', 'room:*:meta', 'COUNT', 200
    )
    cursor = nextCursor
    activeRooms += keys.length
  } while (cursor !== '0')

  const result: RealtimeStats = { onlineUsers, activeRooms }

  // 写入短缓存：8 秒过期（略短于前端 10 秒轮询间隔）
  // 5 个管理员同时打开 Dashboard → 10 秒内只有第一个请求触发 SCAN，其余命中缓存
  await redisClient.set(cacheKey, JSON.stringify(result), 'EX', 8)

  return result
}

// ========== 全量统计 ==========

interface ExpiringVip {
  userId: number
  username: string
  vipExpireAt: string
}

interface AnomalousLogin {
  userId: number
  username: string
  ipCount: number
  ips: string[]
  latestAt: string
}

interface DashboardStats {
  dau: number
  weeklyNewUsers: number
  cdkRedemptionRate: number
  cdkTotalGenerated: number
  cdkTotalUsed: number
  expiringVips: ExpiringVip[]
  anomalousLogins: AnomalousLogin[]
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const now = new Date()

  // 🚨 时区安全：使用 dayjs 计算北京时间边界，严禁裸 Date.setHours
  const todayStart = startOfTodayCST()
  const weekStart = startOfWeekCST()
  const threeDaysLater = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)

  // DAU key（北京时间日期）
  const dauKey = `dau:${todayStrCST()}`

  // 并行查询全部指标
  const [
    dau,
    weeklyNewUsers,
    cdkTotalGenerated,
    cdkTotalUsed,
    expiringVips,
    riskAlertsRaw,
  ] = await Promise.all([
    // 🚨 DAU — HyperLogLog 计数（解决跨夜长连接漏算问题）
    // 不再用 prisma.user.count({ where: { lastLoginAt: { gte: todayStart } } })
    // 而是读取 Socket.io 连接层写入的 HyperLogLog
    redisClient.pfcount(dauKey),

    // 本周新注册（时区安全）
    prisma.user.count({
      where: { createdAt: { gte: weekStart } },
    }),

    // 卡密总生成量
    prisma.cdkCode.count(),

    // 卡密已使用量
    prisma.cdkCode.count({
      where: { status: 'used' },
    }),

    // 3 天内到期 VIP
    prisma.user.findMany({
      where: {
        isVip: true,
        vipExpireAt: { gte: now, lte: threeDaysLater },
      },
      select: { id: true, username: true, vipExpireAt: true },
      orderBy: { vipExpireAt: 'asc' },
    }),

    // 🚨 风控告警：直接从告警队列 LRANGE，O(1) 无需遍历全部用户
    // 告警在 authService.login 时已实时推入队列
    redisClient.lrange('dashboard:risk_alerts', 0, -1),
  ])

  // 计算卡密核销率
  const cdkRedemptionRate = cdkTotalGenerated > 0
    ? Math.round((cdkTotalUsed / cdkTotalGenerated) * 10000) / 100
    : 0

  // 格式化到期 VIP
  const formattedExpiringVips: ExpiringVip[] = expiringVips.map(v => ({
    userId: v.id,
    username: v.username,
    vipExpireAt: v.vipExpireAt!.toISOString(),
  }))

  // 解析风控告警队列
  const anomalousLogins: AnomalousLogin[] = riskAlertsRaw.map(raw => {
    const parsed = JSON.parse(raw) as AnomalousLogin
    return parsed
  })

  return {
    dau,
    weeklyNewUsers,
    cdkRedemptionRate,
    cdkTotalGenerated,
    cdkTotalUsed,
    expiringVips: formattedExpiringVips,
    anomalousLogins,
  }
}
```

**设计要点：**
- **实时监控 8 秒 Redis 短缓存**：拦截多管理员并发轮询导致的 SCAN 风暴。5 个管理员同时在线 → 10 秒内最多触发 1 次 SCAN
- **DAU 使用 PFCOUNT**：读取 Socket.io 连接层写入的 HyperLogLog，解决跨夜长连接漏算问题。O(1) 操作，零 DB 压力
- **风控告警使用 LRANGE**：直接读取登录时推入的告警队列，O(N) 但 N <= 50，无需遍历全部用户的 ZSET
- **时区安全**：所有日期边界使用 `dateUtils.ts` 中的 dayjs 函数，固定 `Asia/Shanghai` 时区
- `Promise.all` 并行 6 个查询（3 个 Redis + 3 个 Prisma），最大化吞吐
- 核销率保留两位小数（百分比）

#### 5. 路由实现

```typescript
// packages/server/src/routes/admin/dashboard.ts

import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminDashboardService from '../../services/adminDashboardService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET /realtime — 实时监控数据（前端高频轮询）
router.get('/realtime', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await adminDashboardService.getRealtimeStats()
    res.json({ code: 200, data: stats })
  } catch (err) {
    next(err)
  }
})

// GET /stats — 全量统计数据（页面加载时调用一次）
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await adminDashboardService.getDashboardStats()
    res.json({ code: 200, data: stats })
  } catch (err) {
    next(err)
  }
})

export default router
```

**注册路由（app.ts 追加）：**

```typescript
// 在 import 区域追加
import adminDashboardRouter from './routes/admin/dashboard.js'

// 在路由注册区域追加（放在已有 admin 路由之后）
app.use('/api/admin/dashboard', adminDashboardRouter)
```

#### 6. 前端 API 封装

```typescript
// packages/admin/src/api/dashboard.ts

import request from './index'

export interface RealtimeStats {
  onlineUsers: number
  activeRooms: number
}

export interface ExpiringVip {
  userId: number
  username: string
  vipExpireAt: string
}

export interface AnomalousLogin {
  userId: number
  username: string
  ipCount: number
  ips: string[]
  latestAt: string
}

export interface DashboardStats {
  dau: number
  weeklyNewUsers: number
  cdkRedemptionRate: number
  cdkTotalGenerated: number
  cdkTotalUsed: number
  expiringVips: ExpiringVip[]
  anomalousLogins: AnomalousLogin[]
}

// 实时监控数据（高频轮询）
export function getRealtimeStats() {
  return request.get<{ code: number; data: RealtimeStats }>('/admin/dashboard/realtime')
}

// 全量统计数据（页面加载时调用一次）
export function getDashboardStats() {
  return request.get<{ code: number; data: DashboardStats }>('/admin/dashboard/stats')
}
```

#### 7. DashboardView.vue 实现

```vue
<!-- packages/admin/src/views/dashboard/DashboardView.vue -->
<template>
  <div class="view-container">
    <!-- 模块 1: 实时监控 -->
    <el-card style="margin-bottom: 16px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>实时监控</span>
          <el-tag type="success" effect="light">
            每 10 秒自动刷新
          </el-tag>
        </div>
      </template>
      <el-row :gutter="24">
        <el-col :span="12">
          <el-statistic title="当前在线人数" :value="realtime.onlineUsers" />
        </el-col>
        <el-col :span="12">
          <el-statistic title="进行中房间数" :value="realtime.activeRooms" />
        </el-col>
      </el-row>
    </el-card>

    <!-- 模块 2: 转化与留存 -->
    <el-card style="margin-bottom: 16px">
      <template #header><span>转化与留存</span></template>
      <el-row :gutter="24">
        <el-col :span="8">
          <el-statistic title="今日活跃用户 (DAU)" :value="stats.dau" />
        </el-col>
        <el-col :span="8">
          <el-statistic title="本周新注册" :value="stats.weeklyNewUsers" />
        </el-col>
        <el-col :span="8">
          <el-statistic title="卡密核销率">
            <template #default>
              <span>{{ stats.cdkRedemptionRate }}%</span>
              <span style="font-size: 12px; color: #999; margin-left: 8px">
                ({{ stats.cdkTotalUsed }} / {{ stats.cdkTotalGenerated }})
              </span>
            </template>
          </el-statistic>
        </el-col>
      </el-row>
    </el-card>

    <!-- 模块 3: 营收预警 -->
    <el-card style="margin-bottom: 16px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>营收预警 — 3 天内到期 VIP</span>
          <el-tag v-if="stats.expiringVips.length > 0" type="warning">
            {{ stats.expiringVips.length }} 个即将到期
          </el-tag>
        </div>
      </template>
      <el-table :data="stats.expiringVips" border stripe v-if="stats.expiringVips.length > 0">
        <el-table-column label="用户名" prop="username" width="160" />
        <el-table-column label="VIP 到期时间">
          <template #default="{ row }">{{ formatTime(row.vipExpireAt) }}</template>
        </el-table-column>
      </el-table>
      <div v-else style="text-align: center; padding: 20px; color: #999">
        暂无即将到期的 VIP 账号
      </div>
    </el-card>

    <!-- 模块 4: 风控审计 -->
    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>风控审计 — 异常高频登录</span>
          <el-tag v-if="stats.anomalousLogins.length > 0" type="danger">
            {{ stats.anomalousLogins.length }} 条异常
          </el-tag>
        </div>
      </template>
      <el-table :data="stats.anomalousLogins" border stripe v-if="stats.anomalousLogins.length > 0">
        <el-table-column label="用户名" prop="username" width="140" />
        <el-table-column label="IP 数" prop="ipCount" width="80" align="center" />
        <el-table-column label="IP 列表">
          <template #default="{ row }">
            <el-tag v-for="ip in row.ips" :key="ip" style="margin: 2px" size="small">{{ ip }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最近登录" width="180">
          <template #default="{ row }">{{ formatTime(row.latestAt) }}</template>
        </el-table-column>
      </el-table>
      <div v-else style="text-align: center; padding: 20px; color: #999">
        最近 10 分钟无异常登录
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { getRealtimeStats, getDashboardStats } from '@/api/dashboard'
import type { DashboardStats as DashboardStatsType } from '@/api/dashboard'

const realtime = reactive({ onlineUsers: 0, activeRooms: 0 })

const stats = reactive<DashboardStatsType>({
  dau: 0,
  weeklyNewUsers: 0,
  cdkRedemptionRate: 0,
  cdkTotalGenerated: 0,
  cdkTotalUsed: 0,
  expiringVips: [],
  anomalousLogins: [],
})

let realtimeTimer: ReturnType<typeof setInterval> | null = null

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

async function fetchRealtime() {
  try {
    const res = await getRealtimeStats()
    realtime.onlineUsers = res.data.data.onlineUsers
    realtime.activeRooms = res.data.data.activeRooms
  } catch {
    // 静默失败，下次轮询重试
  }
}

async function fetchStats() {
  try {
    const res = await getDashboardStats()
    Object.assign(stats, res.data.data)
  } catch {
    // axios 拦截器已处理
  }
}

onMounted(() => {
  fetchRealtime()
  fetchStats()
  // 实时监控每 10 秒自动刷新
  realtimeTimer = setInterval(fetchRealtime, 10000)
})

onUnmounted(() => {
  if (realtimeTimer) clearInterval(realtimeTimer)
})
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
```

**UI 约束：**
- 使用 Element Plus 组件：ElCard、ElRow、ElCol、ElStatistic、ElTable、ElTag
- el-statistic 用于显示数字指标
- el-table 用于到期 VIP 列表和异常登录列表
- 实时监控模块绿色标签提示自动刷新状态
- 营收预警模块橙色标签显示到期数量
- 风控审计模块红色标签显示异常数量
- 所有时间使用 `toLocaleString('zh-CN')` 格式化
- 空数据时显示提示文字（不使用 el-empty，保持简洁）

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `schema.prisma` User 模型 | 已有 id/username/isVip/vipExpireAt/lastLoginAt/createdAt | **修改** — 新增 `loginLogs LoginLog[]` 关系 |
| `LoginLog` 模型 | **不存在** | **新建** — id/userId/ip/createdAt |
| `authService.ts` | 已有 login 函数 | **修改** — 新增 ip 参数 + 插入 LoginLog + ZSET IP 追踪 + 风控告警队列 |
| 用户登录路由（routes/auth.ts 或类似） | 已有登录 handler | **修改** — 传递 req.ip 给 authService.login |
| `socketAuth.ts` 或 socket connection handler | 已有连接认证 | **修改** — 追加 PFADD DAU HyperLogLog 埋点 |
| `dateUtils.ts` | **不存在** | **新建** — 时区安全日期边界工具（dayjs + Asia/Shanghai） |
| `adminDashboardService.ts` | **不存在** | **新建** — getRealtimeStats(带缓存) + getDashboardStats(HLL DAU + LRANGE 告警) |
| `routes/admin/dashboard.ts` | **不存在** | **新建** — GET /realtime + GET /stats |
| `app.ts` | 已有 admin 路由注册 | **修改** — 追加 adminDashboardRouter |
| `admin/src/api/dashboard.ts` | **不存在** | **新建** — getRealtimeStats + getDashboardStats |
| `admin/DashboardView.vue` | el-empty 占位 | **修改** — 完整实现看板页面 |
| `adminAuthMiddleware.ts` | Story 7.1 创建 | **不修改** — 路由声明 `router.use(adminAuthMiddleware)` |
| `config/socketInstance.ts` | 已有 getIO() | **不修改** — 获取 io.engine.clientsCount |
| `config/redis.ts` | 已有 redisClient | **不修改** — SCAN/PFCOUNT/LRANGE/缓存操作 |
| `config/database.ts` | 已有 prisma | **不修改** — 查询 User/CdkCode/LoginLog |
| `config/logger.ts` | 已有 logger | **不修改** |
| `shared/types/api.ts` | 已有 ApiResponse | **不修改** |
| `admin/api/index.ts` | axios 实例 + 拦截器 | **不修改** |
| `admin/router/index.ts` | 已有 /dashboard 路由 | **不修改** — 路由已配置 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **依赖** | `packages/server/package.json` | `pnpm add dayjs`（时区安全日期计算） |
| **修改** | `packages/server/prisma/schema.prisma` | 新增 LoginLog 模型 + User 关系字段 |
| **新建** | `packages/server/prisma/migrations/*_add_login_log/` | Prisma 迁移文件 |
| **新建** | `packages/server/src/utils/dateUtils.ts` | 时区安全日期边界工具 |
| **修改** | `packages/server/src/services/authService.ts` | login 新增 ip 参数 + LoginLog + ZSET + 告警队列 |
| **修改** | 用户登录路由文件 | 传递 req.ip 给 authService.login |
| **修改** | `packages/server/src/socket/middleware/socketAuth.ts` | PFADD DAU HyperLogLog 埋点 |
| **新建** | `packages/server/src/services/adminDashboardService.ts` | getRealtimeStats(缓存) + getDashboardStats |
| **新建** | `packages/server/src/routes/admin/dashboard.ts` | GET /realtime + GET /stats |
| **修改** | `packages/server/src/app.ts` | 追加 adminDashboardRouter |
| **新建** | `packages/admin/src/api/dashboard.ts` | getRealtimeStats + getDashboardStats |
| **修改** | `packages/admin/src/views/dashboard/DashboardView.vue` | 完整实现看板页面 |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）：**
```typescript
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { getIO } from '../config/socketInstance.js'
import { logger } from '../config/logger.js'
import { AppError } from '../middleware/errorHandler.js'
```

**2. AppError 错误模式：**
```typescript
throw new AppError(400, ErrorCode.VALIDATION_ERROR, '参数无效')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try { ... } catch (err) { next(err) }
})
```

**4. API 响应格式：**
```typescript
// 正常响应
{ code: 200, data: { ... } }
// 错误响应
{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }
```

**5. 服务层导出命名函数（非 class）：**
```typescript
export async function getRealtimeStats(): Promise<RealtimeStats> { ... }
```

**6. 前端 API 封装模式：**
```typescript
export function getRealtimeStats() {
  return request.get('/admin/dashboard/realtime')
}
```

**7. Vue 组件模式：**
```typescript
const loading = ref(false)
async function fetchData() {
  loading.value = true
  try { ... } finally { loading.value = false }
}
onMounted(fetchData)
```

**8. 禁止 any 类型 — 使用 unknown + 类型守卫**

**9. Node.js 内置模块导入：** `import crypto from 'node:crypto'`

**10. co-located 测试**

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| **SCAN 风暴（多管理员并发轮询）** | **致命** — 5 个管理员 × 10 秒轮询 = 持续 SCAN 冲击。`getRealtimeStats()` **必须**使用 `dashboard:realtime_stats` 8 秒 Redis 短缓存拦截，做到"一处查询，多端复用" |
| Redis KEYS 阻塞 | **致命** — 房间计数**必须**使用 `SCAN`，**禁止**使用 `KEYS room:*:meta` |
| **跨夜长连接 DAU 漏算** | **致命** — 玩家 23:00 登录、02:00 仍在对战，`lastLoginAt` 停留在昨天。**必须**在 Socket.io 连接层用 `PFADD dau:{date} userId` 记录 DAU，Dashboard 用 `PFCOUNT` 读取 |
| **时区漂移（UTC 服务器零点 ≠ 北京零点）** | **致命** — UTC 环境下 `setHours(0,0,0,0)` = 北京 08:00，导致 DAU/新注册每天 08:00 才重置。**必须**使用 `dayjs().tz('Asia/Shanghai').startOf('day')` 计算日期边界，严禁裸 `Date` |
| **风控查询"大海捞针"** | **致命** — 不能在 Dashboard 加载时遍历全部用户的 ZSET 检测异常。**必须**在 `authService.login` 时实时判定，触发风控时 `LPUSH dashboard:risk_alerts`，Dashboard 只做 `LRANGE` |
| io.engine 未初始化 | 使用 `getIO()` 获取实例（内部有 null 检查和抛错），不直接访问全局变量 |
| 实时监控轮询内存泄漏 | `onUnmounted` 清理 `setInterval`，避免组件卸载后继续请求 |
| 实时轮询错误累积 | `fetchRealtime` 捕获异常静默处理，不弹 toast，下次轮询自动重试 |
| 卡密核销率除零 | `cdkTotalGenerated > 0` 检查，0 时返回 0 |
| 到期 VIP 查询范围 | `gte: now, lte: threeDaysLater` — 只查未来 3 天到期的，不包含已过期的 |
| LoginLog 表膨胀 | 每次登录插入一条记录，长期运行需要定期清理（可在 Story 7.6 审计日志系统中补充清理策略），当前阶段数据量可控 |
| authService.login 签名变更 | 所有调用 `authService.login` 的地方都需要传递 ip 参数。**检查是否有其他地方调用了 login 函数** |
| req.ip 返回 undefined | 使用 `req.ip \|\| 'unknown'` 作为 fallback |
| CdkCode status 值 | 查询已使用卡密用 `{ status: 'used' }`，需确认实际枚举值（检查 adminCdkService.ts 中的状态值） |
| 并发请求风暴 | 实时轮询间隔 10 秒 + 8 秒缓存双重保护。stats 端点仅页面加载时调用一次 |
| LoginLog 外键约束 | userId 关联 User.id，用户被删除时 LoginLog 会级联报错。当前系统不删除用户，无风险 |
| 风控告警队列撑爆 | `LTRIM 0 49` 每次推入时裁剪，最多保留 50 条。LRANGE 全量读取 O(50) 可忽略 |
| ZSET 孤儿 key | `EXPIRE ipSetKey 600` 每次写入时刷新 TTL，10 分钟无新登录自动清除 |
| HyperLogLog DAU key 累积 | 每个 key 设 48 小时 TTL，自动过期清理 |
| dayjs 插件未加载 | `dateUtils.ts` 统一加载 `utc` + `timezone` 插件，所有文件从 `dateUtils.ts` 导入，不单独 import dayjs |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）
**测试执行目录：** `packages/server`

**adminDashboardService.test.ts：**
1. getRealtimeStats — 缓存未命中时返回 onlineUsers + activeRooms，并写入缓存
2. getRealtimeStats — 缓存命中时直接返回缓存数据，不触发 SCAN
3. getRealtimeStats — 无活跃房间返回 activeRooms=0
4. getDashboardStats — 返回 dau（PFCOUNT 值）
5. getDashboardStats — DAU key 不存在时返回 0
6. getDashboardStats — 返回 weeklyNewUsers（本周注册数）
7. getDashboardStats — 返回 cdkRedemptionRate（核销率计算正确）
8. getDashboardStats — cdkTotalGenerated 为 0 时核销率返回 0
9. getDashboardStats — 返回 expiringVips（3 天内到期 VIP 列表）
10. getDashboardStats — 无到期 VIP 返回空数组
11. getDashboardStats — 解析风控告警队列中的异常登录
12. getDashboardStats — 告警队列为空返回空数组

**authService 风控判定测试（追加到已有 authService.test.ts）：**
1. login — 成功后写入 LoginLog 记录
2. login — 成功后 ZADD 到 user:{id}:recent_ips
3. login — 10 分钟内 >= 3 个不同 IP 时推入 dashboard:risk_alerts
4. login — 10 分钟内 < 3 个 IP 时不推入告警

**routes/admin/dashboard.test.ts：**
1. GET /api/admin/dashboard/realtime — 200 + 实时数据
2. GET /api/admin/dashboard/stats — 200 + 统计数据
3. 所有端点无 Token → 401

**Mock 策略：**
```typescript
// adminDashboardService.test.ts
vi.mock('../config/database.js', () => ({
  prisma: {
    user: { count: vi.fn(), findMany: vi.fn() },
    cdkCode: { count: vi.fn() },
  }
}))
vi.mock('../config/redis.js', () => ({
  redisClient: {
    get: vi.fn(),       // 缓存读取
    set: vi.fn(),       // 缓存写入
    scan: vi.fn(),      // 房间计数
    pfcount: vi.fn(),   // DAU HyperLogLog
    lrange: vi.fn(),    // 风控告警队列
  }
}))
vi.mock('../config/socketInstance.js', () => ({
  getIO: vi.fn(() => ({ engine: { clientsCount: 42 } }))
}))
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))
vi.mock('../utils/dateUtils.js', () => ({
  startOfTodayCST: vi.fn(() => new Date('2026-03-23T00:00:00+08:00')),
  startOfWeekCST: vi.fn(() => new Date('2026-03-23T00:00:00+08:00')),
  todayStrCST: vi.fn(() => '2026-03-23'),
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **7.1** 管理员登录认证 | **前置依赖** | adminAuthMiddleware 由 7.1 创建 |
| **7.2** 卡密批量生成 | **数据依赖** | CdkCode 数据由 7.2 创建，本 Story 统计核销率 |
| **7.3** 卡密管理查询 | **参考模式** | 路由/服务层模式参考 |
| **7.4** 用户管控 | **数据依赖** | lastLoginAt 字段由 7.4 创建；复用 SCAN 模式 |
| **7.6** 审计日志系统 | **后续 Story** | LoginLog 清理策略可在 7.6 中补充 |
| **2.3** 用户登录 | **需修改** | authService.login 签名变更需同步修改登录路由 |

### 上一故事关键经验（来自 Story 7.4）

- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **AppError 模式**：`throw new AppError(code, ErrorCode.XXX, message)`
- **路由 try/catch + next**：统一错误处理
- **adminAuthMiddleware**：`router.use(adminAuthMiddleware)` 全局保护
- **Redis SCAN 而非 KEYS**：避免阻塞
- **Pipeline 批量操作**：减少网络往返（本 Story 不需要 pipeline，仅计数）
- **getIO() 获取 Socket.io 实例**：从 `config/socketInstance.js` 导入
- **前端 API**：`request.get/put/post` 走 axios 实例（baseURL 已含 `/api`）
- **Element Plus 组件**：ElCard + ElTable + ElTag
- **禁止 any 类型**
- **co-located 测试**

### Project Structure Notes

- `LoginLog` 新增于 `schema.prisma`（与 User 同文件）
- `dateUtils.ts` 新建于 `packages/server/src/utils/`（时区安全日期工具）
- `adminDashboardService.ts` 新建于 `packages/server/src/services/`（与 adminCdkService.ts 同级）
- `routes/admin/dashboard.ts` 新建于 `packages/server/src/routes/admin/`（与 cdkCodes.ts 同级）
- `admin/src/api/dashboard.ts` 新建于管理后台 `src/api/`（与 cdk.ts 同级）
- `admin/DashboardView.vue` 已存在（占位页面）— 本 Story 完整重写
- `app.ts` 追加一行路由注册
- `authService.ts` 修改 login 函数签名 + LoginLog + ZSET + 风控告警队列
- `socketAuth.ts` 追加 PFADD DAU 埋点
- 用户登录路由追加 req.ip 参数
- **新增 npm 依赖：`dayjs`**（在 `packages/server` 中安装）

### Redis Key 设计总览

| Key 模式 | 类型 | 用途 | TTL |
|----------|------|------|-----|
| `dashboard:realtime_stats` | String (JSON) | 实时监控缓存 | 8 秒 |
| `dashboard:risk_alerts` | List (JSON[]) | 风控告警队列 | 无 TTL，LTRIM 保持 <= 50 条 |
| `user:{id}:recent_ips` | Sorted Set | 近 10 分钟登录 IP | 600 秒 |
| `dau:{YYYY-MM-DD}` | HyperLogLog | 每日活跃用户 | 48 小时 |

### 关于用户登录路由文件

**需要确认**：用户登录路由可能在以下位置之一：
- `packages/server/src/routes/auth.ts`
- `packages/server/src/routes/user/auth.ts`

Dev agent 需要定位该文件并修改 `authService.login()` 调用，追加 `req.ip` 参数。搜索方法：`grep -r "authService.login" packages/server/src/routes/`

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 7.5: 运营数据看板]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-707 运营看板 4 模块]
- [Source: packages/server/prisma/schema.prisma # User 模型 + CdkCode 模型]
- [Source: packages/server/src/config/socketInstance.ts # getIO() + io.engine.clientsCount]
- [Source: packages/server/src/config/redis.ts # redisClient SCAN/PFADD/PFCOUNT/LRANGE 操作]
- [Source: packages/server/src/config/database.ts # prisma 实例]
- [Source: packages/server/src/services/authService.ts # login 函数（需修改签名 + 追加 IP 追踪）]
- [Source: packages/server/src/services/adminCdkService.ts # 服务层模式参考]
- [Source: packages/server/src/socket/middleware/socketAuth.ts # Socket 连接认证（需追加 PFADD DAU）]
- [Source: packages/server/src/middleware/adminAuthMiddleware.ts # Admin JWT 验证]
- [Source: packages/server/src/middleware/errorHandler.ts # AppError 类]
- [Source: packages/server/src/routes/admin/cdkCodes.ts # admin 路由模式参考]
- [Source: packages/server/src/app.ts # 路由注册模式]
- [Source: packages/shared/src/types/api.ts # ApiResponse 类型]
- [Source: packages/admin/src/api/index.ts # axios 实例 baseURL='/api' + admin_token 注入]
- [Source: packages/admin/src/views/dashboard/DashboardView.vue # 当前占位页面]
- [Source: packages/admin/src/router/index.ts # /dashboard 路由已配置]
- [Source: _bmad-output/implementation-artifacts/7-4-user-control-and-room-force-dissolve.md # 前置 Story 参考]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无异常，全部 314 个测试通过。

### Completion Notes List

- Task 1: 安装 dayjs + 创建 `dateUtils.ts`（startOfTodayCST, startOfWeekCST, todayStrCST），3 个单元测试通过
- Task 2: Prisma schema 新增 `LoginLog` 模型（双索引），迁移文件 `20260323024336_add_login_log`，Prisma client 已重新生成
- Task 3: `authService.ts` loginUser 新增 ip 参数 → 持久化 LoginLog → ZSET IP 追踪 → 风控告警队列（>=3 IP/10min → LPUSH）。路由 `auth.ts` 传递 req.ip。5 个新增测试通过
- Task 4: `socketAuth.ts` 连接成功后 PFADD DAU HyperLogLog + 48h TTL。1 个新增测试通过
- Task 5: `adminDashboardService.ts` — getRealtimeStats（8s Redis 短缓存 + SCAN 房间数 + io.engine.clientsCount）+ getDashboardStats（PFCOUNT DAU + 本周新注册 + 核销率 + 到期 VIP + LRANGE 风控告警）。12 个单元测试通过
- Task 6: `routes/admin/dashboard.ts` — GET /realtime + GET /stats，adminAuthMiddleware 保护。`app.ts` 路由注册。4 个路由测试通过
- Task 7: `admin/src/api/dashboard.ts` — getRealtimeStats + getDashboardStats 前端 API 封装
- Task 8: `DashboardView.vue` — 实时监控（10s 轮询）+ 转化留存（DAU/新注册/核销率）+ 营收预警（到期 VIP 表格）+ 风控审计（异常登录表格），onUnmounted 清理定时器

### File List

- `packages/server/package.json` — 新增 dayjs 依赖
- `packages/server/prisma/schema.prisma` — 新增 LoginLog 模型 + User.loginLogs 关系
- `packages/server/prisma/migrations/20260323024336_add_login_log/migration.sql` — 迁移文件
- `packages/server/src/utils/dateUtils.ts` — 新建：时区安全日期边界工具
- `packages/server/src/utils/dateUtils.test.ts` — 新建：3 个测试
- `packages/server/src/services/authService.ts` — 修改：loginUser 新增 ip 参数 + LoginLog + ZSET + 风控告警
- `packages/server/src/services/authService.test.ts` — 修改：新增 5 个 IP 追踪 + 风控测试
- `packages/server/src/routes/auth.ts` — 修改：loginUser 调用传递 req.ip
- `packages/server/src/socket/middleware/socketAuth.ts` — 修改：新增 PFADD DAU 埋点
- `packages/server/src/socket/middleware/socketAuth.test.ts` — 修改：新增 DAU 测试
- `packages/server/src/services/adminDashboardService.ts` — 新建：看板数据服务
- `packages/server/src/services/adminDashboardService.test.ts` — 新建：12 个测试
- `packages/server/src/routes/admin/dashboard.ts` — 新建：GET /realtime + GET /stats
- `packages/server/src/routes/admin/dashboard.test.ts` — 新建：4 个路由测试
- `packages/server/src/app.ts` — 修改：注册 adminDashboardRouter
- `packages/admin/src/api/dashboard.ts` — 新建：前端 API 封装
- `packages/admin/src/views/dashboard/DashboardView.vue` — 修改：完整实现看板页面
