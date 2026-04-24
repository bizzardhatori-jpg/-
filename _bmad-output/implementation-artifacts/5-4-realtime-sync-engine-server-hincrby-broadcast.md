# Story 5.4: 实时同步引擎（服务端 HINCRBY + 广播）

Status: review

## Story

As a 房间内的玩家,
I want 我的每次记药操作在 200ms 内同步到全房间所有人的屏幕上,
So that 团队所有人看到的数据始终一致，指挥决策零信息差。

## Acceptance Criteria (AC)

### AC1: 服务端 drug:increment 处理与 Redis 原子操作
```
Given 客户端发送 drug:increment 事件（含 roomId, targetIndex, drugKey, delta）
When 服务端 drugHandler 接收事件
Then 从 socket.data 提取 userId 和 username（零信任，不取客户端自报值）
And 验证 socket 已加入该 roomId 的 Socket.io Room
And 执行 HINCRBY room:{roomId}:grid {targetIndex}:{drugKey} {delta}（Redis 原子递增）
And 若 HINCRBY 结果 < 0，执行 HSET 将该字段重置为 0（保证值不低于 0）
And 刷新 EXPIRE room:{roomId}:grid 7200 和 EXPIRE room:{roomId}:meta 7200（双 TTL 联动保活）
```

### AC2: drug:updated 全房间广播
```
Given Redis HINCRBY 执行成功
When 服务端准备广播
Then 向房间内所有成员（含操作者自己）广播 drug:updated
And payload 包含 { targetIndex, drugKey, newValue, operatorUsername, timestamp }
And 端到端延迟（客户端发出 → 全房间收到广播）< 200ms（NFR-01 P95）
```

### AC3: 输入校验与错误处理
```
Given 客户端发送非法 delta 值（非 1 或 -1）
When 服务端接收事件
Then 拒绝操作，向操作者 emit error:drug 错误事件

Given 客户端发送不属于自己房间的 roomId 或 roomId 等于 socket.id（隐式房间绕过）
When 服务端校验 socket.rooms
Then 拒绝操作，向操作者 emit error:drug 错误事件

Given Redis 操作抛出异常
When 服务端 catch 错误
Then 记录错误日志，向操作者 emit error:drug 错误事件
```

### AC5: Payload 参数净化与边界校验
```
Given 客户端发送的 targetIndex 不是 0-4 范围内的整数
When 服务端校验输入
Then 静默丢弃，不执行任何 Redis 操作

Given 客户端发送的 drugKey 不是字符串或长度超过 50 字符
When 服务端校验输入
Then 静默丢弃，不执行任何 Redis 操作

Given 客户端发送的 roomId 不是字符串或长度超过 20 字符
When 服务端校验输入
Then 静默丢弃，不执行任何 Redis 操作
```

### AC4: DrugUpdatedPayload 共享类型
```
Given 新增 DrugUpdatedPayload 类型定义在 @drug-tracker/shared
When 服务端或客户端导入使用
Then 可获得完整类型：{ targetIndex: number, drugKey: string, newValue: number, operatorUsername: string, timestamp: number }
```

## Tasks / Subtasks

- [x] Task 1: 新增 DrugUpdatedPayload 共享类型 (AC: #4)
  - [x] 1.1 在 `packages/shared/src/types/drug.ts` 新增 `DrugUpdatedPayload` 接口
  - [x] 1.2 在 `packages/shared/src/index.ts` 导出新类型
  - [x] 1.3 检查 `socketEvents.ts` 是否已有 `ERROR_DRUG`，如无则补充 `ERROR_DRUG: 'error:drug'`

- [x] Task 2: 创建 drugHandler socket 处理器 (AC: #1, #2, #3, #5)
  - [x] 2.1 新建 `packages/server/src/socket/handlers/drugHandler.ts`
  - [x] 2.2 实现 `registerDrugHandler(socket: Socket, io: Server)` 导出函数
  - [x] 2.3 监听 `SOCKET_EVENTS.DRUG_INCREMENT` 事件
  - [x] 2.4 实现多层输入校验：delta 仅限 1 | -1；roomId !== socket.id 且 socket.rooms.has(roomId)；targetIndex 为 0-4 整数；drugKey 为字符串且 ≤50 字符；roomId 为字符串且 ≤20 字符
  - [x] 2.5 实现 Redis Lua 脚本原子操作：HINCRBY + 零值下限保护在同一 Lua 脚本中完成（消除 TOCTOU 竞态），返回修正后的 newValue
  - [x] 2.6 实现 pipeline 双 TTL 刷新（与 Lua 脚本分离，不影响核心原子性）
  - [x] 2.7 实现 `io.to(roomId).emit(SOCKET_EVENTS.DRUG_UPDATED, payload)` 广播
  - [x] 2.8 实现 try/catch 错误处理 + logger.error + ERROR_DRUG emit

- [x] Task 3: 注册 drugHandler 到 socket 初始化 (AC: #1)
  - [x] 3.1 在 `packages/server/src/socket/index.ts` 的 connection 回调中添加 `registerDrugHandler(socket, io)`

- [x] Task 4: 编写服务端测试 (AC: #1, #2, #3, #5)
  - [x] 4.1 正常 +1 操作 → 验证 Lua eval 调用参数 + 广播 payload 结构
  - [x] 4.2 正常 -1 操作 → 验证 Lua eval delta: -1
  - [x] 4.3 零值保护 → Lua 脚本返回 0（内部 HINCRBY 结果 < 0 已被修正）→ 验证广播 newValue=0
  - [x] 4.4 TTL 刷新 → 验证 grid + meta 双 EXPIRE 7200
  - [x] 4.5 非法 delta → 验证 emit ERROR_DRUG + Lua eval 未被调用
  - [x] 4.6 不在房间 → 验证 emit ERROR_DRUG + Lua eval 未被调用
  - [x] 4.7 roomId === socket.id 隐式房间绕过 → 验证 emit ERROR_DRUG + 拒绝
  - [x] 4.8 targetIndex 越界（如 -1 或 5 或非数字）→ 验证静默丢弃
  - [x] 4.9 drugKey 超长（>50 字符）或非字符串 → 验证静默丢弃
  - [x] 4.10 Redis 异常 → 验证 catch + emit ERROR_DRUG + logger.error
  - [x] 4.11 Lua 脚本原子性验证 → 验证 eval 调用包含完整 Lua 脚本字符串

## Dev Notes

### 前置依赖

本故事为**纯服务端实现**，不依赖 Story 5.3 的客户端代码。但端到端验证需要 5.3 客户端交互完成后才能进行。

已实现并可复用：
- **Epic 1-2**: Socket.io 基础设施、socketAuth 中间件（socket.data.userId / username 已绑定）
- **Epic 3**: roomHandler / systemHandler 模式（handler 注册、io.to().emit() 广播、socket.rooms 校验）
- **共享包**: `SOCKET_EVENTS.DRUG_INCREMENT` / `DRUG_UPDATED` 已定义、`DrugIncrementPayload` 已定义
- **Redis**: `redisClient` 已初始化（`packages/server/src/config/redis.ts`）
- **常量**: `ROOM_TTL_SECONDS = 7200` 已在 `@drug-tracker/shared` 的 `limits.ts` 中定义

### 关键架构决策

#### 1. 服务端权威模式 — 完整数据流

```
客户端 GridCell.vue 点击
  → socket.emit(DRUG_INCREMENT, { roomId, targetIndex, drugKey, delta })
  → 服务端 drugHandler 接收
  → 多层校验：delta ∈ {1,-1}、roomId !== socket.id、socket.rooms.has(roomId)、targetIndex ∈ [0,4]、drugKey 长度 ≤ 50
  → Redis Lua 脚本（原子）: HINCRBY + 零值下限保护 → 返回 newValue
  → Pipeline: EXPIRE grid + meta 双 TTL 7200s
  → io.to(roomId).emit(DRUG_UPDATED, { targetIndex, drugKey, newValue, operatorUsername, timestamp })
  → 客户端 useWebSocket 监听 → drugGridStore.applyServerUpdate() → UI 更新
```

**客户端绝不做乐观更新。** 数字变更严格由服务端 drug:updated 广播驱动。

#### 2. Redis 字段格式

- gridKey: `room:${roomId}:grid`
- metaKey: `room:${roomId}:meta`
- field: `${targetIndex}:${drugKey}`（如 `0:dajin`、`2:jiuzhuan`）

**重要说明**: 架构文档描述 Redis field 格式为 `target{index}:{drugKey}`（含 `target` 前缀），但客户端 drugGrid Store 实际使用 `${targetIndex}:${drugKey}`（无前缀）。为简化 Story 5.5 快照恢复（HGETALL 结果直接映射到客户端 Store），服务端 Redis field **不加 `target` 前缀**，与客户端 Store 键格式一致。

#### 3. HINCRBY + 零值保护 — Lua 脚本实现真正原子性

单纯 HINCRBY 后再 HSET 存在 **TOCTOU 竞态条件**：HINCRBY 返回 -1 后、HSET 0 执行前，其他玩家的 +1 操作可能已经将值递增为正数，此时 HSET 0 会将合法增量抹杀。

**必须使用 Lua 脚本将 HINCRBY + 零值保护合并为单个原子操作：**

```lua
local current = redis.call('HINCRBY', KEYS[1], ARGV[1], tonumber(ARGV[2]))
if current < 0 then
  redis.call('HSET', KEYS[1], ARGV[1], 0)
  return 0
else
  return current
end
```

Redis 单线程保证 Lua 脚本执行期间无其他命令插入，彻底消灭竞态。

**绝对禁止** 将 HINCRBY 和 HSET 拆成两个独立的 await 调用！

#### 4. TTL 刷新 — Pipeline（与 Lua 脚本分离）

TTL 刷新是幂等操作，不需要包含在 Lua 脚本内。使用 pipeline 合并双 EXPIRE 减少网络往返：

```typescript
const pipeline = redisClient.pipeline()
pipeline.expire(gridKey, ROOM_TTL_SECONDS)
pipeline.expire(metaKey, ROOM_TTL_SECONDS)
await pipeline.exec()
```

#### 5. 零信任安全 + Payload 净化

- **operatorUsername** 必须从 `socket.data.username` 获取，**绝对禁止**从客户端 payload 取值
- **delta** 必须服务端校验为 `1` 或 `-1`，拒绝恶意大数
- **roomId** 校验两层：① `roomId !== socket.id`（防 Socket.io 隐式房间绕过）② `socket.rooms.has(roomId)`（验证归属）
- **targetIndex** 必须是 `0-4` 范围内的整数（5v5 固定 5 个目标）
- **drugKey** 必须是字符串且长度 ≤ 50（防止恶意超长字符串注入 Redis Hash 导致 OOM）
- **roomId** 必须是字符串且长度 ≤ 20（房号为 4-6 位数字）

**Socket.io 隐式房间陷阱**：每个 socket 连接后自动加入以 `socket.id` 命名的房间，`socket.rooms.has(socket.id)` 恒为 true。若不额外排除，恶意客户端可将 `roomId` 设为自己的 `socket.id`，绕过房间归属校验，在 Redis 中注入 `room:<socketId>:grid` 脏数据。

### 实现参考代码

#### drugHandler.ts

```typescript
import type { Server, Socket } from 'socket.io'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'
import type { DrugIncrementPayload } from '@drug-tracker/shared'
import { redisClient } from '../../config/redis'
import { logger } from '../../config/logger'

/**
 * Lua 脚本：HINCRBY + 零值下限保护（原子操作）
 * KEYS[1] = gridKey, ARGV[1] = field, ARGV[2] = delta
 * 返回修正后的 newValue（≥ 0）
 */
const DRUG_INCREMENT_LUA = `
local current = redis.call('HINCRBY', KEYS[1], ARGV[1], tonumber(ARGV[2]))
if current < 0 then
  redis.call('HSET', KEYS[1], ARGV[1], 0)
  return 0
else
  return current
end
`

export function registerDrugHandler(socket: Socket, io: Server) {
  socket.on(
    SOCKET_EVENTS.DRUG_INCREMENT,
    async (data: DrugIncrementPayload & { roomId: string }) => {
      try {
        const { roomId, targetIndex, drugKey, delta } = data
        const operatorUsername = socket.data.username

        // 1. Payload 类型净化（弱类型 Socket.io 必须运行时校验）
        if (typeof roomId !== 'string' || roomId.length > 20) return
        if (typeof targetIndex !== 'number' || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > 4) return
        if (typeof drugKey !== 'string' || drugKey.length === 0 || drugKey.length > 50) return
        if (delta !== 1 && delta !== -1) {
          socket.emit(SOCKET_EVENTS.ERROR_DRUG, { message: '非法操作' })
          return
        }

        // 2. 房间归属校验（排除 socket.id 隐式房间绕过）
        if (roomId === socket.id || !socket.rooms.has(roomId)) {
          socket.emit(SOCKET_EVENTS.ERROR_DRUG, { message: '非法房间访问' })
          return
        }

        // 3. Redis Lua 原子操作：HINCRBY + 零值下限保护
        const gridKey = `room:${roomId}:grid`
        const metaKey = `room:${roomId}:meta`
        const field = `${targetIndex}:${drugKey}`

        const newValue = await redisClient.eval(
          DRUG_INCREMENT_LUA, 1, gridKey, field, delta
        ) as number

        // 4. TTL 刷新（pipeline 合并，与核心原子操作分离）
        const pipeline = redisClient.pipeline()
        pipeline.expire(gridKey, ROOM_TTL_SECONDS)
        pipeline.expire(metaKey, ROOM_TTL_SECONDS)
        await pipeline.exec()

        // 5. 全房间广播
        io.to(roomId).emit(SOCKET_EVENTS.DRUG_UPDATED, {
          targetIndex,
          drugKey,
          newValue,
          operatorUsername,
          timestamp: Date.now(),
        })
      } catch (error) {
        logger.error('[drugHandler] drug:increment error:', error)
        socket.emit(SOCKET_EVENTS.ERROR_DRUG, { message: '操作失败，请重试' })
      }
    },
  )
}
```

#### DrugUpdatedPayload 类型（packages/shared/src/types/drug.ts 新增）

```typescript
/** 服务端 → 客户端：drug:updated 广播载荷 */
export interface DrugUpdatedPayload {
  targetIndex: number
  drugKey: string
  newValue: number
  operatorUsername: string
  timestamp: number
}
```

#### socket/index.ts 注册（在 connection 回调中追加）

```typescript
import { registerDrugHandler } from './handlers/drugHandler'

// io.on('connection', (socket) => {
//   ...现有 handler...
    registerSystemHandler(socket)
    registerRoomHandler(socket, io)
    registerDrugHandler(socket, io)  // ← 新增
// })
```

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `SOCKET_EVENTS` | DRUG_INCREMENT / DRUG_UPDATED 已定义 | 直接使用；检查并补充 ERROR_DRUG |
| `DrugIncrementPayload` | `{ targetIndex, drugKey, delta: 1\|-1 }` 已定义 | 直接使用（roomId 通过交叉类型追加） |
| `ROOM_TTL_SECONDS` | `= 7200` 在 shared/limits.ts 已定义 | 直接导入使用 |
| `redisClient` | IORedis 实例，已初始化 | 直接使用 eval（Lua 脚本）/ pipeline / expire |
| `socketAuth.ts` | socket.data.userId / username 已绑定 | 直接使用，信任中间件数据 |
| `socket/index.ts` | 已注册 system + room handler | **修改**：追加 registerDrugHandler |
| `systemHandler.ts` | PING_LATENCY 简单 handler | 参考函数签名和注册模式 |
| `roomHandler.ts` | MEMBER_KICK / ROOM_LEAVE 复杂 handler | 参考 io.to().emit() 广播模式 |
| `logger` | winston 日志实例 | 直接使用 logger.error / logger.info |
| `drugService.ts` | 仅 Prisma 字典查询 | **不修改**（Redis 操作在 handler 中完成） |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **新建** | `packages/server/src/socket/handlers/drugHandler.ts` | drug:increment 事件处理器（核心文件） |
| **新建** | `packages/server/src/socket/handlers/drugHandler.test.ts` | 处理器完整测试 |
| **修改** | `packages/server/src/socket/index.ts` | connection 回调中注册 registerDrugHandler |
| **修改** | `packages/shared/src/types/drug.ts` | 新增 DrugUpdatedPayload 接口 |
| **修改** | `packages/shared/src/index.ts` | 导出 DrugUpdatedPayload |
| **修改** | `packages/shared/src/constants/socketEvents.ts` | 补充 ERROR_DRUG（如不存在） |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| HINCRBY + HSET 拆成两个 await（TOCTOU 竞态） | **绝对禁止** — 必须用 Lua 脚本合并为原子操作，防止并发 +1 被 HSET 0 抹杀 |
| 从客户端 payload 取 operatorUsername | **绝对禁止** — 从 `socket.data.username` 获取 |
| delta 不校验直接传给 Redis | **必须校验** — 限制 `1 \| -1`，防止恶意大数 |
| 仅用 socket.rooms.has(roomId) 校验房间归属 | **不够** — 必须额外排除 `roomId === socket.id`（Socket.io 隐式房间绕过漏洞） |
| targetIndex / drugKey / roomId 不做类型和长度校验 | **必须净化** — targetIndex ∈ [0,4] 整数；drugKey 字符串 ≤50；roomId 字符串 ≤20。防止 Redis Hash OOM |
| 使用 WATCH/MULTI/EXEC 事务模式 | **不需要** — Lua 脚本已保证原子性 |
| Redis field 加 `target` 前缀（如 `target0:dajin`） | **不加** — 与客户端 Store 键格式一致（`0:dajin`），简化 5.5 快照 |
| 在 drugService.ts 中添加 Redis 逻辑 | **不推荐** — drugService 负责 Prisma，Redis 操作在 handler 中 |
| 忘记刷新 meta TTL（只刷 grid） | **必须双 TTL** — grid + meta 联动保活（FR-403） |
| 广播遗漏 operatorUsername 字段 | **必须包含** — 客户端需区分 self-flash / sync-pulse 动效 |
| 广播遗漏 timestamp 字段 | **必须包含** — 操作日志排序（Story 5.7）+ 客户端时序判断 |
| 创建新的 Redis 连接实例 | **禁止** — 复用 `config/redis.ts` 的 `redisClient` |
| 引入新依赖 | **禁止** — 使用现有 ioredis + socket.io |
| 修改现有 roomHandler / systemHandler | **禁止** — 本故事只新建 drugHandler |
| 修改 DrugIncrementPayload 现有类型 | **禁止** — 通过交叉类型 `& { roomId: string }` 扩展 |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**drugHandler.test.ts 新建**（跟随 roomHandler.test.ts 的 Mock 模式）：

1. **正常 +1 操作**：
   - Mock `redisClient.eval` 返回 1
   - 验证 eval 调用包含 Lua 脚本 + 正确参数 `(script, 1, gridKey, field, 1)`
   - 验证 pipeline.expire 对 gridKey 和 metaKey 各调用一次
   - 验证 `io.to(roomId).emit(DRUG_UPDATED, ...)` 的 payload 包含正确的 targetIndex、drugKey、newValue=1、operatorUsername、timestamp

2. **正常 -1 操作**：
   - Mock eval 返回 2（如从 3 减到 2）
   - 验证 delta: -1 传递正确
   - 验证广播 newValue=2

3. **零值保护（Lua 脚本内处理）**：
   - Mock eval 返回 0（Lua 脚本内部已将 -1 修正为 0）
   - 验证广播 newValue=0
   - 注意：不再需要验证 HSET 调用（已在 Lua 脚本内部完成）

4. **TTL 刷新**：
   - 验证 pipeline.expire(gridKey, 7200) 和 pipeline.expire(metaKey, 7200)

5. **非法 delta 拒绝**：
   - 传入 delta=5 → 验证 socket.emit(ERROR_DRUG) + eval 未被调用

6. **不在房间拒绝**：
   - socket.rooms 不含 roomId → 验证 socket.emit(ERROR_DRUG) + eval 未被调用

7. **socket.id 隐式房间绕过拒绝**：
   - roomId 设为 socket.id 的值 → 验证 socket.emit(ERROR_DRUG) + eval 未被调用

8. **targetIndex 越界**：
   - 传入 targetIndex = -1 或 5 或 "abc" → 验证 eval 未被调用、无广播、无 emit

9. **drugKey 超长或非法类型**：
   - 传入 drugKey = "a".repeat(51) 或 123 → 验证 eval 未被调用

10. **Redis 异常处理**：
    - Mock eval 抛出 Error → 验证 socket.emit(ERROR_DRUG) + logger.error

**Mock 策略**：
```typescript
// Mock redisClient
const mockEval = vi.fn()
const mockPipelineExpire = vi.fn()
const mockPipelineExec = vi.fn().mockResolvedValue([])
vi.mock('../../config/redis', () => ({
  redisClient: {
    eval: mockEval,
    pipeline: () => ({
      expire: mockPipelineExpire,
      exec: mockPipelineExec,
    }),
  },
}))

// Mock socket
const MOCK_SOCKET_ID = 'abc123-socket-id'
const mockSocket = {
  id: MOCK_SOCKET_ID,
  data: { userId: 'user-1', username: 'testUser' },
  rooms: new Set([MOCK_SOCKET_ID, 'room-123']),
  on: vi.fn(),
  emit: vi.fn(),
}

// Mock io
const mockEmit = vi.fn()
const mockIo = {
  to: vi.fn().mockReturnValue({ emit: mockEmit }),
}
```

**测试文件位置**：`packages/server/src/socket/handlers/drugHandler.test.ts`
**测试执行目录**：`packages/server`（vitest.config.ts 路径）

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **5.3** 网格交互与动效 | **互补** | 5.3 实现客户端 socket.emit + drug:updated 监听 + 动效；本故事实现服务端处理 + 广播。可并行开发 |
| **5.5** 断线遮罩与快照恢复 | **后续依赖** | 5.5 实现 room:rejoin + HGETALL 快照；本故事的 Redis field 格式必须兼容 HGETALL 直接映射 |
| **5.6** 称呼修改与同步 | **独立并行** | 5.6 的 target:update 是独立 handler，不影响本故事 |
| **5.7** 操作日志 | **数据源** | 5.7 的日志组件消费 drug:updated 广播数据，本故事输出是 5.7 的输入 |

### 上一故事关键经验（来自 5.3 Dev Notes）

- **测试需从对应 package 目录执行**（vitest.config.ts 路径定位），本故事测试从 `packages/server` 执行
- 当前全局 **188 测试通过**（截至 5.2 完成时），本故事不能引入回归
- `socket.data.userId` 和 `socket.data.username` 由 socketAuth 中间件绑定，已在 roomHandler 中验证可信赖
- roomHandler 的 WATCH/MULTI/EXEC + retry 模式是为了成员列表的乐观并发控制；本故事使用 Lua 脚本实现原子 HINCRBY + 零值保护，比 WATCH 更轻量且无重试开销

### Project Structure Notes

- 所有服务端修改在 `packages/server/src/` 下
- Socket handler 在 `socket/handlers/` 目录
- Socket 初始化在 `socket/index.ts`
- Redis 配置在 `config/redis.ts`
- 日志在 `config/logger.ts`
- 共享类型在 `packages/shared/src/types/` 目录
- 共享常量在 `packages/shared/src/constants/` 目录
- 遵循 camelCase.ts 文件命名
- 测试文件与源文件同目录（co-located）
- Handler 导出函数命名：`registerXxxHandler(socket, io)`

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Epic 5 Story 5.4 — 完整 AC 定义]
- [Source: _bmad-output/planning-artifacts/architecture.md # Redis Hash per Room HINCRBY 原子操作]
- [Source: _bmad-output/planning-artifacts/architecture.md # Socket.io 事件命名规范 动词:名词 / 名词:动词过去式]
- [Source: _bmad-output/planning-artifacts/architecture.md # 通信职责边界 REST vs Socket.io]
- [Source: _bmad-output/planning-artifacts/prd.md # FR-401 WebSocket 实时广播 < 200ms]
- [Source: _bmad-output/planning-artifacts/prd.md # FR-403 Redis 2h TTL 保活]
- [Source: _bmad-output/planning-artifacts/prd.md # FR-404 Redis 持久化跨进程崩溃]
- [Source: _bmad-output/implementation-artifacts/5-3-grid-cell-interaction-and-animation-system.md # 客户端交互 + drug:updated 监听]
- [Source: packages/server/src/socket/index.ts # initSocket handler 注册方式]
- [Source: packages/server/src/socket/handlers/roomHandler.ts # io.to().emit() 广播模式]
- [Source: packages/server/src/socket/handlers/systemHandler.ts # 简单 handler 模式]
- [Source: packages/server/src/socket/middleware/socketAuth.ts # socket.data 绑定]
- [Source: packages/server/src/config/redis.ts # redisClient IORedis 实例]
- [Source: packages/shared/src/constants/socketEvents.ts # DRUG_INCREMENT / DRUG_UPDATED]
- [Source: packages/shared/src/types/drug.ts # DrugIncrementPayload]
- [Source: packages/shared/src/constants/limits.ts # ROOM_TTL_SECONDS = 7200]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无异常。所有 21 个单元测试一次性通过。

### Completion Notes List

- ✅ Task 1: DrugUpdatedPayload 接口已添加到 shared/types/drug.ts，自动通过 index.ts 导出。ERROR_DRUG 已存在于 socketEvents.ts，无需修改。
- ✅ Task 2: drugHandler.ts 完整实现 — Lua 脚本原子 HINCRBY + 零值保护、多层 payload 净化（roomId/targetIndex/drugKey/delta）、socket.id 隐式房间绕过防护、pipeline 双 TTL 刷新、全房间广播、错误处理。operatorUsername 严格从 socket.data.username 获取。
- ✅ Task 3: socket/index.ts 已注册 registerDrugHandler(socket, io)。drugHandler 采用参数传递 io 的模式（不同于 roomHandler 的 getIO() 方式），更显式。
- ✅ Task 4: 21 个测试覆盖全部 AC — 正常 +1/-1、零值保护、TTL 刷新、非法 delta、不在房间、socket.id 绕过、targetIndex 越界（-1/5/1.5/字符串）、drugKey 超长/空/非字符串、roomId 超长/非字符串、Redis 异常、Lua 脚本完整性、operatorUsername 来源验证。
- 回归测试：161/162 通过。唯一失败的 integration.test.ts 是预先存在的 Redis 连接超时问题（本地无 Redis），非本次修改引起。

### File List

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | `packages/server/src/socket/handlers/drugHandler.ts` | drug:increment 核心处理器 |
| 新建 | `packages/server/src/socket/handlers/drugHandler.test.ts` | 21 个单元测试 |
| 修改 | `packages/server/src/socket/index.ts` | 注册 registerDrugHandler |
| 修改 | `packages/shared/src/types/drug.ts` | 新增 DrugUpdatedPayload 接口 |

### Change Log

- 2026-03-20: 实现 Story 5.4 — 服务端实时同步引擎（Lua 原子 HINCRBY + 零值保护 + 全房间广播），21 个测试全部通过
