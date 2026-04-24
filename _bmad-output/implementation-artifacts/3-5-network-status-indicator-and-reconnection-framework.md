# Story 3.5: 网络状态指示与断线重连框架

Status: review

## Story

As a 房间内的玩家,
I want 随时看到当前网络连接状态和延迟，并能在断线时自动重连或主动退出房间,
So that 我知道数据是否在实时同步，并在需要时安全离开。

## Acceptance Criteria

1. **AC-1: 心跳与延迟测算**
   Given 客户端处于连接状态
   When 客户端每 2 秒发送 `ping:latency` (带当前时间戳)
   Then 服务端立即回复 `pong:latency`
   And 客户端计算 RTT，平滑处理后在 StatusBar 渲染延迟数值（ms）

2. **AC-2: 断网与重连状态 (UX-DR6)**
   Given WebSocket 异常断开
   When 触发 disconnect 事件
   Then 客户端指示灯切换为红色闪烁（#f44336）+ 文字"网络断开，正在重连..."
   And 延迟数值显示 `--`
   And 底层启动指数退避重连（首次1s，最大30s，socket.io 默认行为即可，需确保 UI 正确响应）

3. **AC-3: 普通成员退出房间**
   Given 非房主成员点击"退出房间"并确认
   When 发送 `socket.emit('room:leave', { roomId })`
   Then 服务端将其从 Redis `meta.members` 数组中移除，删除其 `user:{userId}:activeRoom` 映射
   And 服务端向剩余成员广播 `room:member-left`
   And 客户端清空 roomStore，跳转回 `/lobby`

4. **AC-4: 房主退出与房间销毁**
   Given 房主点击"退出房间"并确认
   When 发送 `socket.emit('room:leave', { roomId })`
   Then 服务端删除 Redis 的 `meta` 和 `grid` 数据
   And 服务端清理**所有成员**的 `user:{id}:activeRoom` 映射
   And 向房间所有成员广播 `room:dissolved`（房间已解散）
   And 客户端清空 roomStore，跳转回 `/lobby`

5. **AC-5: StatusBar.vue 渲染 (UX-DR6)**
   Given 用户在战斗面板页面
   When StatusBar 渲染
   Then 标准模式 48px 高、紧凑模式（<800px）32px 高
   And 显示状态灯、延迟数值、房间号、"复制房间信息"按钮、"退出房间"按钮

## Tasks / Subtasks

- [x] **Task 1: 更新 shared 常量** (AC: #1, #3, #4)
  - [x] 1.1 在 `socketEvents.ts` 添加 `PING_LATENCY: 'ping:latency'`、`PONG_LATENCY: 'pong:latency'`。
  - [x] 1.2 添加 `ROOM_LEAVE: 'room:leave'`、`MEMBER_LEFT: 'room:member-left'`、`ROOM_DISSOLVED: 'room:dissolved'`。

- [x] **Task 2: 服务端心跳响应** (AC: #1)
  - [x] 2.1 在 `server/src/socket/handlers/systemHandler.ts` (新建) 或 `roomHandler.ts` 中监听 `PING_LATENCY`。
  - [x] 2.2 接收 `{ timestamp }`，直接原样 `socket.emit(PONG_LATENCY, { timestamp })` 回去。

- [x] **Task 3: 服务端退出房间逻辑 (核心挑战)** (AC: #3, #4)
  - [x] 3.1 在 `roomHandler.ts` 添加 `ROOM_LEAVE` 监听。
  - [x] 3.2 **(🚨 关键)** 使用 `redisClient.watch` 锁定 `room:{roomId}:meta`（详见 Dev Notes 补丁 1）。
  - [x] 3.3 判断身份：若为**房主** -> Pipeline 执行 `DEL meta`, `DEL grid`, 以及循环删除所有 members 的 `user:{id}:activeRoom` -> `exec()` -> 广播 `ROOM_DISSOLVED`。
  - [x] 3.4 若为**成员** -> 过滤 members 数组 -> Pipeline 执行 `HSET meta`, 删除该成员的 `user:{userId}:activeRoom` -> `exec()` -> 广播 `MEMBER_LEFT`。
  - [x] 3.5 无论哪种情况，完成后执行 `socket.leave(roomId)`。

- [x] **Task 4: 客户端 useWebSocket 增强** (AC: #1, #2)
  - [x] 4.1 引入 `latency` 和 `connectionStatus` 响应式变量。
  - [x] 4.2 在 `connect` 成功后启动 `setInterval` 发送 `PING_LATENCY`。
  - [x] 4.3 监听 `PONG_LATENCY`，计算 `Date.now() - timestamp`，使用 EMA 平滑算法更新 `latency`（详见补丁 4）。
  - [x] 4.4 **(🚨 关键)** 必须在 `disconnect` 或重连失败时调用 `clearInterval`（详见补丁 2）。

- [x] **Task 5: 客户端创建 StatusBar.vue 组件** (AC: #5)
  - [x] 5.1 在 `features/room/` 创建 `StatusBar.vue`。
  - [x] 5.2 接入 `useWebSocket` 的延迟和状态，根据状态切换绿灯/红灯及文字。
  - [x] 5.3 实现"复制房间信息"逻辑（调用 `navigator.clipboard.writeText`，用 Toast 提示成功）。
  - [x] 5.4 实现"退出房间"逻辑，点击后调用 `useConfirmDialog`，确认后 emit `ROOM_LEAVE`。

- [x] **Task 6: 客户端解散事件处理** (AC: #4)
  - [x] 6.1 在 `useWebSocket.ts` (或专门的 room store listener) 监听 `ROOM_DISSOLVED` 和 `MEMBER_LEFT`。
  - [x] 6.2 收到 `ROOM_DISSOLVED` 或自己被 `MEMBER_LEFT` 时，清理 roomStore，Toast 提示，跳转 `/lobby`。

- [x] **Task 7: 测试编写**
  - [x] 7.1 服务端：测试房主退出的销毁流程、成员退出的更新流程（Mock Redis 事务）。
  - [x] 7.2 客户端：测试 `useWebSocket` 的 interval 清理机制和 EMA 算法。

## Dev Notes

### 🚨 SM 强制执行补丁（防灾指南）

**补丁 1：Redis 退出房间与反向映射清理（复杂事务）**
退出房间并不是简单地从 Socket.io 房间离开，而是牵扯到严格的 Redis 数据一致性。
**强制实现方案（在 roomHandler 的 ROOM_LEAVE 中）：**
```typescript
await redisClient.watch(`room:${roomId}:meta`);
try {
  const meta = await redisClient.hgetall(`room:${roomId}:meta`);
  if (!meta || !meta.members) {
    await redisClient.unwatch();
    return;
  }
  const members = JSON.parse(meta.members);
  const currentUser = members.find((m: any) => m.userId === userId);

  const multi = redisClient.multi();

  if (currentUser?.isHost) {
    // 房主退出 -> 毁灭模式
    multi.del(`room:${roomId}:meta`);
    multi.del(`room:${roomId}:grid`); // 主动清理网格
    // 必须清理所有成员的 activeRoom 孤儿 Key，防止他们卡死
    members.forEach((m: any) => multi.del(`user:${m.userId}:activeRoom`));

    await multi.exec();
    // Socket 广播解散
    socket.to(roomId).emit(SOCKET_EVENTS.ROOM_DISSOLVED, { message: '房间已被房主解散' });
  } else {
    // 成员退出 -> 移除模式
    const newMembers = members.filter((m: any) => m.userId !== userId);
    multi.hset(`room:${roomId}:meta`, 'members', JSON.stringify(newMembers));
    multi.del(`user:${userId}:activeRoom`); // 清理自己的 activeRoom

    await multi.exec();
    // Socket 广播成员离开
    socket.to(roomId).emit(SOCKET_EVENTS.MEMBER_LEFT, { userId, username });
  }
  await socket.leave(roomId);
} finally {
  await redisClient.unwatch();
}
```

**补丁 2：心跳定时器内存泄漏防御**
在 `useWebSocket.ts` 中，绝对不能放任 `setInterval` 不管。
```typescript
let pingInterval: NodeJS.Timeout | null = null;

// 在 connect() 的 on('connect') 回调中：
if (pingInterval) clearInterval(pingInterval);
pingInterval = setInterval(() => {
  if (socket.value?.connected) socket.value.emit(SOCKET_EVENTS.PING_LATENCY, { timestamp: Date.now() });
}, 2000);

// 在 disconnect() 函数 和 on('disconnect') 回调中：
if (pingInterval) {
  clearInterval(pingInterval);
  pingInterval = null;
}
latency.value = 0; // 重置延迟显示
```

**补丁 3：响应式连接状态**
`socket.io-client` 自带退避重连。你需要监听 `disconnect` 事件，检查 `reason`。
如果 `reason === 'io server disconnect'` (服务端主动断开，比如鉴权失败/被踢)，Socket.io **不会**自动重连，必须手动清理状态。如果 `reason === 'transport close' || 'ping timeout'`，Socket.io 会自动重连，UI 需显示"正在重连..."。

**补丁 4：延迟数值的 EMA 平滑计算**
UI 上显示的延迟如果每 2 秒跳变（例如 30 -> 150 -> 40），视觉体验极差。
**必须在计算时引入平滑因子（Alpha = 0.3）：**
```typescript
socket.value.on(SOCKET_EVENTS.PONG_LATENCY, (data) => {
  const currentRtt = Date.now() - data.timestamp;
  if (latency.value === 0) {
    latency.value = currentRtt; // 首次直接赋值
  } else {
    // 指数移动平均 (EMA) 消除抖动
    latency.value = Math.round(latency.value * 0.7 + currentRtt * 0.3);
  }
});
```

### 遗留基础库复用对照表：
- `ConfirmDialog` / `useConfirmDialog`: 导入自 `@/shared/components` & `@/shared/composables` (用于退出房间前的二次确认)
- `BaseButton`: 导入自 `@/shared/components`

## Dev Agent Record

### Agent Model Used
Claude Opus 4.6 (1M context)

### Completion Notes List
- Task 1: `PING_LATENCY`、`PONG_LATENCY` 添加到心跳分区，`MEMBER_LEFT` 添加到通知分区。`ROOM_LEAVE` 和 `ROOM_DISSOLVED` 已在 Story 3.3/3.4 中预定义。
- Task 2: 新建 `systemHandler.ts`，极简实现：监听 `PING_LATENCY` → 原样 emit `PONG_LATENCY`。已注册到 `socket/index.ts` 的 connection handler。
- Task 3: 新建 `roomHandler.ts`，完整实现 WATCH 乐观锁 + 重试循环（MAX_LEAVE_RETRIES=3）。房主退出触发毁灭模式：DEL meta + DEL grid + 循环 DEL 所有成员 activeRoom + 广播 ROOM_DISSOLVED。成员退出触发移除模式：过滤 members + HSET + 刷新 TTL + DEL 自身 activeRoom + 广播 MEMBER_LEFT。
- Task 4: `useWebSocket.ts` 增强 — 新增 `latency`/`connectionStatus` ref。心跳定时器在 connect 启动、disconnect/手动断开时双重清理。EMA 平滑算法（alpha=0.3）消除延迟跳动。disconnect reason 区分 `io server disconnect`（不自动重连）vs 其他（reconnecting 状态）。
- Task 5: 新建 `StatusBar.vue`，标准模式 48px / 紧凑模式（<800px）32px。绿灯/红灯闪烁 + monospace 延迟显示 + 房间号 + 复制按钮 + 退出按钮。退出需 ConfirmDialog 二次确认。
- Task 6: `useWebSocket.ts` 新增 ROOM_DISSOLVED 监听（clearRoom + /lobby + toast），MEMBER_LEFT 监听（removeMember 更新本地列表）。roomStore 新增 `removeMember` action。StatusBar 退出后立即清理本地状态。
- Task 7: 服务端 systemHandler 3 tests 全通过，roomHandler 8 tests 全通过（含房主毁灭、成员移除、WATCH 重试、重试耗尽）。客户端 useWebSocket 18 tests 全通过（含定时器清理、EMA 算法验证、连接状态三态、ROOM_DISSOLVED/MEMBER_LEFT 事件）。
- 回归：服务端 116 passed / 1 failed（integration.test.ts 为既有 Redis 未启动环境问题，非本次变更）。客户端 108 passed / 0 failed。

### File List
- `packages/shared/src/constants/socketEvents.ts` (modified)
- `packages/server/src/socket/handlers/systemHandler.ts` (new)
- `packages/server/src/socket/handlers/systemHandler.test.ts` (new)
- `packages/server/src/socket/handlers/roomHandler.ts` (new)
- `packages/server/src/socket/handlers/roomHandler.test.ts` (new)
- `packages/server/src/socket/index.ts` (modified)
- `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` (modified)
- `packages/client/src/renderer/src/shared/composables/useWebSocket.test.ts` (modified)
- `packages/client/src/renderer/src/stores/room.ts` (modified)
- `packages/client/src/renderer/src/features/room/StatusBar.vue` (new)
