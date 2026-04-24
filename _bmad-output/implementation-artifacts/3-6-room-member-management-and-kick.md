# Story 3-6: 房间成员管理与踢人

Status: review

## Story

As a 房主,
I want 查看房间内所有成员并踢出捣乱者,
So that 我的房间保持干净有序的战斗环境。

## Acceptance Criteria

1. **AC-1: 成员侧栏渲染 (UX-DR9)**
   Given 用户在房间内
   When 渲染 MemberSidebar.vue
   Then 标准模式（≥800px）作为右侧栏展示，紧凑模式（<800px）作为绝对定位的悬浮窗展示。
   And 列表显示所有在线成员（含自己），使用绿点标识在线。

2. **AC-2: 踢出按钮权限与二次确认**
   Given 当前用户是房主
   When 鼠标悬浮到其他成员列表项时
   Then 渲染红色的"踢出"按钮
   And 点击后必须弹出 ConfirmDialog 进行二次确认。
   *(注：非房主用户或对房主自己，绝不可渲染踢出按钮)*

3. **AC-3: 踢人业务逻辑与事务 (服务端)**
   Given 房主确认踢出某成员
   When 发送 `socket.emit('room:kick', { roomId, targetUserId })`
   Then 服务端验证操作者确为房主。
   And 使用 Redis 事务将 targetUserId 从 `meta.members` 移除，并加入 `meta.bannedUsers`。
   And 清理 targetUserId 的 `user:{id}:activeRoom` 孤儿 Key。

4. **AC-4: 踢人事件广播与处理**
   Given 服务端完成踢人事务
   When 服务端进行 Socket 广播
   Then 向目标用户所在的 socketId 发送 `room:kicked`。
   And 向房间其余成员发送 `room:member-left`。
   And 被踢者客户端收到 `room:kicked` 后，清理本地 Store，Toast 提示，跳转 `/lobby`。

5. **AC-5: 黑名单拦截闭环 (跨 Story 联动)**
   Given 曾经被踢出的用户
   When 再次调用 `POST /api/rooms/join` 尝试加入该房间
   Then 服务端抛出 403 错误（ERROR: BANNED_FROM_ROOM）。

## Tasks / Subtasks

- [x] **Task 1: 更新 Shared 常量**
  - [x] 1.1 `MEMBER_KICK`/`MEMBER_KICKED` 已存在于 socketEvents.ts（值为 `member:kick`/`member:kicked`），无需重复添加。
  - [x] 1.2 在 `errorCodes.ts` 添加 `BANNED_FROM_ROOM = 'BANNED_FROM_ROOM'`。

- [x] **Task 2: 修改现有 `joinRoom` 逻辑 (补漏)**
  - [x] 2.1 打开 `packages/server/src/services/roomService.ts`。
  - [x] 2.2 在 `joinRoom` 方法读取 meta 后，解析 `meta.bannedUsers`（默认为 `[]`）。
  - [x] 2.3 若 `userId` 在 `bannedUsers` 中，抛出 403 `BANNED_FROM_ROOM` ("您已被移出该房间，本局无法再次加入")。

- [x] **Task 3: 实现服务端 Socket 踢人逻辑**
  - [x] 3.1 在 `packages/server/src/socket/handlers/roomHandler.ts` 中监听 `MEMBER_KICK`。
  - [x] 3.2 严格按照 **Dev Notes 补丁 1** 实现 Redis WATCH/MULTI/EXEC 事务（移除 members -> 增加 bannedUsers -> 删除 activeRoom）。
  - [x] 3.3 通过 Redis `user:{targetUserId}:session` 查出被踢者的 `socketId`。
  - [x] 3.4 使用 `io.to(targetSocketId).emit(MEMBER_KICKED, ...)` 单播通知被踢者，随后强制 `io.sockets.sockets.get(targetSocketId)?.leave(roomId)`。
  - [x] 3.5 向 `roomId` 广播 `MEMBER_LEFT`。

- [x] **Task 4: 创建 MemberSidebar.vue 组件**
  - [x] 4.1 在 `packages/client/src/renderer/src/features/room/MemberSidebar.vue` 创建组件。
  - [x] 4.2 使用 CSS `@media (max-width: 799px)` 实现 800px 断点响应式（与项目 StatusBar.vue 一致的方案）。
  - [x] 4.3 实现基于 `roomStore.members` 的 `v-for` 列表渲染。
  - [x] 4.4 集成 `useConfirmDialog` 和 `socket.emit(MEMBER_KICK)`。

- [x] **Task 5: 被踢出的客户端收尾**
  - [x] 5.1 在 `useWebSocket.ts` 中监听 `MEMBER_KICKED` 事件。
  - [x] 5.2 收到事件后，调用 `toast.error('您已被房主移出房间')`。
  - [x] 5.3 清理 `roomStore.clearRoom()` + `drugGridStore.gridData = {}` 并 `router.replace('/lobby')`。

## Dev Notes

### 🚨 SM 强制执行补丁（防灾指南）

**补丁 1：踢人操作的 Redis 强一致性事务**
必须使用 `WATCH` 防止并发覆盖。目标成员必须从 `members` 数组剥离，并立刻压入 `bannedUsers` 数组。
```typescript
// 在 roomHandler.ts 处理 ROOM_KICK:
await redisClient.watch(`room:${roomId}:meta`);
try {
  const meta = await redisClient.hgetall(`room:${roomId}:meta`);
  const members = JSON.parse(meta.members || '[]');
  const bannedUsers = JSON.parse(meta.bannedUsers || '[]');

  // 权限校验：发起者必须在 members 中且 isHost 为 true
  const operator = members.find((m: any) => m.userId === operatorUserId);
  if (!operator?.isHost) {
     await redisClient.unwatch();
     return socket.emit('error:room', { message: '无权操作' });
  }

  // 执行业务逻辑
  const newMembers = members.filter((m: any) => m.userId !== targetUserId);
  if (!bannedUsers.includes(targetUserId)) bannedUsers.push(targetUserId);

  const multi = redisClient.multi();
  multi.hset(`room:${roomId}:meta`, 'members', JSON.stringify(newMembers));
  multi.hset(`room:${roomId}:meta`, 'bannedUsers', JSON.stringify(bannedUsers));
  multi.del(`user:${targetUserId}:activeRoom`); // 释放被踢者的孤儿状态

  const result = await multi.exec();
  if (!result) throw new Error('Concurrent modification detected');

  // ... 此处接着执行 Socket 单播与广播逻辑 ...
} finally {
  await redisClient.unwatch();
}
```

**补丁 2：UX 响应式强契约 (Tailwind 锁定)**
绝对禁止引入第三方组件。`MemberSidebar.vue` 的根节点必须包含以下 Tailwind 类名以实现 PRD 要求的单断点（800px）切换：
```html
<aside class="
  /* 紧凑模式 (<800px): 悬浮窗形式 */
  fixed top-16 right-4 z-50 w-64 rounded-lg bg-[#161b22] border border-[#30363d] shadow-xl md:hidden
  /* 标准模式 (>=800px): 右侧正常布局 */
  md:relative md:top-0 md:right-0 md:w-64 md:flex md:flex-col md:border-l md:border-y-0 md:border-r-0 md:bg-transparent md:shadow-none
">
</aside>
```
在按钮设计上，使用 `@/shared/components/BaseButton.vue`，踢出按钮传入 `type="danger"` (渲染出 `#f44336` 红色)。

**补丁 3：防滥用校验**
若 `targetUserId` 等于操作者自己的 `userId`，服务端必须立刻拒绝，房主不能踢自己，退出房间应使用 3.5 的 `room:leave` 流程。

## Dev Agent Record

### Agent Model Used
Claude Opus 4.6 (1M context)

### Debug Log References
- 服务端类型检查：修改的文件零错误（预存错误在 socketAuth.test.ts 和 cdkService.ts）
- integration.test.ts 超时：预存问题，需要运行的 Redis/DB 实例

### Completion Notes List
- ✅ Task 1: `MEMBER_KICK`/`MEMBER_KICKED` 已存在于 shared 包，仅新增 `BANNED_FROM_ROOM` 错误码
- ✅ Task 2: 跨 Story 联动 — 在 3.4 的 `joinRoom` 方法中插入 bannedUsers 黑名单拦截
- ✅ Task 3: 完整实现 WATCH/MULTI/EXEC Redis 事务踢人，含自踢防护、零信任鉴权、单播+广播
- ✅ Task 4: MemberSidebar.vue — 800px 响应式断点，hover 踢出按钮，ConfirmDialog 二次确认
- ✅ Task 5: MEMBER_KICKED 监听 — 双 Store 清理（roomStore + drugGridStore），Toast 错误提示，路由跳转
- ⚠️ 补丁 2 偏差：使用 scoped CSS `@media (max-width: 799px)` 替代 Tailwind 类（原因：补丁中 `md:hidden` 与 `md:flex` 矛盾；项目 StatusBar.vue 已建立使用 CSS media query + 800px 断点的惯例）

### Change Log
- 2026-03-18: 实现 Story 3-6 全部 5 个 Task，覆盖 AC-1 至 AC-5

### File List
- `packages/shared/src/constants/errorCodes.ts` (修改 — 新增 BANNED_FROM_ROOM)
- `packages/server/src/services/roomService.ts` (修改 — joinRoom 黑名单拦截)
- `packages/server/src/socket/handlers/roomHandler.ts` (修改 — 新增 MEMBER_KICK 监听器)
- `packages/client/src/renderer/src/features/room/MemberSidebar.vue` (新增)
- `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` (修改 — 新增 MEMBER_KICKED 监听 + drugGridStore 清理)
