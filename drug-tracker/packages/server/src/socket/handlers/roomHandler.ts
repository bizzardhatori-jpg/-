import type { Socket } from 'socket.io'
import { SOCKET_EVENTS, ErrorCode, ROOM_TTL_SECONDS } from '@drug-tracker/shared'
import { redisClient } from '../../config/redis.js'
import { getIO } from '../../config/socketInstance.js'
import { logger } from '../../config/logger.js'

interface RoomMemberEntry {
  userId: number
  username: string
  isHost: boolean
}

const MAX_LEAVE_RETRIES = 3
const MAX_KICK_RETRIES = 3
const DEFAULT_TARGET_NAMES = ['一速', '二速', '物理', '法系', '化生']

export function registerRoomHandler(socket: Socket): void {
  // === ROOM_JOIN: REST 验证通过后，客户端加入 Socket.io Room (Story 3-3 AC-2, Story 3-4 AC-2) ===
  socket.on(SOCKET_EVENTS.ROOM_JOIN, async (data: { roomId: string }) => {
    try {
      const { roomId } = data
      const userId = socket.data.userId as number
      const username = socket.data.username as string

      // 1. 验证房间存在（HGETALL 一次性读取）
      const metaKey = `room:${roomId}:meta`
      const gridKey = `room:${roomId}:grid`
      const meta = await redisClient.hgetall(metaKey)
      if (!meta || !meta.status || meta.status !== 'active') {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在或已解散' })
        return
      }

      // 2. 🚨 安全红线（补丁 1）：Socket 层二次权限校验
      // 防止恶意客户端跳过 REST 密码验证直接通过 Socket 穿透进入任何房间
      if (!meta.members) {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间数据异常' })
        return
      }
      const members: RoomMemberEntry[] = JSON.parse(meta.members)
      const isAuthorized = members.some(m => m.userId === userId)
      if (!isAuthorized) {
        logger.warn('Unauthorized room:join attempt blocked', { roomId, userId, username })
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '未授权：请先通过密码验证' })
        return
      }

      // 3. 加入 Socket.io Room
      await socket.join(roomId)

      // 4. 获取当前网格快照 + 刷新 meta TTL + grid TTL 联动（Story 3.4 AC-1）
      const gridData = await redisClient.hgetall(gridKey)
      const pipeline = redisClient.pipeline()
      pipeline.expire(metaKey, ROOM_TTL_SECONDS)
      pipeline.expire(gridKey, ROOM_TTL_SECONDS)
      await pipeline.exec()

      // 5. 将当前网格快照 + 目标名称下发给加入者（修复：中途加入者看不到已有数据）
      const targetNames = meta.targetNames ? JSON.parse(meta.targetNames) : []
      socket.emit(SOCKET_EVENTS.ROOM_REJOINED, {
        gridData: gridData || {},
        ...(targetNames.length > 0 ? { targetNames } : {}),
      })

      // 6. 广播新成员加入（排除自己）
      const member = members.find(m => m.userId === userId)
      socket.to(roomId).emit(SOCKET_EVENTS.MEMBER_JOINED, {
        userId,
        username,
        isHost: member?.isHost ?? false,
      })

      logger.info('User joined socket room', { roomId, userId, username })
    } catch (err) {
      logger.error('[roomHandler] room:join error:', err)
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '加入房间失败' })
    }
  })

  // === ROOM_REJOIN: 断线重连后重新加入房间并获取快照 (Story 5-5 AC-3, AC-6) ===
  socket.on(SOCKET_EVENTS.ROOM_REJOIN, async (data: { roomId: string }) => {
    try {
      const { roomId } = data
      const userId = socket.data.userId as number

      const metaKey = `room:${roomId}:meta`
      const gridKey = `room:${roomId}:grid`

      // 1. 校验房间存在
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

      // 4. HGETALL 获取快照 + pipeline 刷新 TTL
      const gridData = await redisClient.hgetall(gridKey)
      const pipeline = redisClient.pipeline()
      pipeline.expire(gridKey, ROOM_TTL_SECONDS)
      pipeline.expire(metaKey, ROOM_TTL_SECONDS)
      await pipeline.exec()

      // 5. 返回快照（含 targetNames，Story 5.6 契约修复）
      const targetNames = meta.targetNames ? JSON.parse(meta.targetNames) : []
      socket.emit(SOCKET_EVENTS.ROOM_REJOINED, {
        gridData: gridData || {},
        ...(targetNames.length > 0 ? { targetNames } : {}),
      })
    } catch (error) {
      logger.error('[roomHandler] room:rejoin error:', error)
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '重新加入房间失败' })
    }
  })

  // === MEMBER_KICK: 房主踢人 (Story 3-6 AC-3, AC-4) ===
  socket.on(SOCKET_EVENTS.MEMBER_KICK, async (data: { roomId: string; targetUserId: number }) => {
    const operatorUserId = socket.data.userId as number
    const { roomId, targetUserId } = data

    if (!roomId || !targetUserId) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '参数缺失' })
      return
    }

    // 补丁 3：防滥用 — 房主不能踢自己
    if (targetUserId === operatorUserId) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '不能踢出自己，请使用退出房间功能' })
      return
    }

    for (let attempt = 0; attempt < MAX_KICK_RETRIES; attempt++) {
      const metaKey = `room:${roomId}:meta`

      await redisClient.watch(metaKey)

      try {
        const meta = await redisClient.hgetall(metaKey)

        if (!meta || !meta.members) {
          await redisClient.unwatch()
          socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
          return
        }

        const members: RoomMemberEntry[] = JSON.parse(meta.members)
        const bannedUsers: number[] = JSON.parse(meta.bannedUsers || '[]')

        // AC-3: 零信任鉴权 — 通过 socket.data.userId 比对 Redis 中的 isHost
        const operator = members.find((m) => m.userId === operatorUserId)
        if (!operator?.isHost) {
          await redisClient.unwatch()
          socket.emit(SOCKET_EVENTS.ERROR_ROOM, {
            code: ErrorCode.NOT_HOST,
            message: '非房主无权踢人',
          })
          return
        }

        // 校验目标是否在房间中
        const targetMember = members.find((m) => m.userId === targetUserId)
        if (!targetMember) {
          await redisClient.unwatch()
          socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '目标用户不在房间中' })
          return
        }

        // 补丁 1：Redis WATCH 事务 — members 移除 + bannedUsers 压入 + 清理孤儿 Key
        const newMembers = members.filter((m) => m.userId !== targetUserId)
        if (!bannedUsers.includes(targetUserId)) bannedUsers.push(targetUserId)

        const multi = redisClient.multi()
        multi.hset(metaKey, 'members', JSON.stringify(newMembers))
        multi.hset(metaKey, 'bannedUsers', JSON.stringify(bannedUsers))
        multi.del(`user:${targetUserId}:activeRoom`)
        multi.expire(metaKey, ROOM_TTL_SECONDS)

        const results = await multi.exec()

        if (!results) {
          logger.warn('member:kick — 并发冲突，重试', { roomId, attempt: attempt + 1 })
          continue
        }

        // AC-4: 查出被踢者的 socketId 进行单播
        const io = getIO()
        const targetSessionStr = await redisClient.get(`user:${targetUserId}:session`)
        if (targetSessionStr) {
          const targetSession = JSON.parse(targetSessionStr) as { token: string; socketId: string | null }
          if (targetSession.socketId) {
            // 单播通知被踢者
            io.to(targetSession.socketId).emit(SOCKET_EVENTS.MEMBER_KICKED, {
              message: '您已被房主移出房间',
            })
            // 强制被踢者脱离 Socket Room 频道
            io.sockets.sockets.get(targetSession.socketId)?.leave(roomId)
          }
        }

        // 广播成员离开给房间其余成员
        io.to(roomId).emit(SOCKET_EVENTS.MEMBER_LEFT, {
          userId: targetUserId,
          username: targetMember.username,
        })

        logger.info('房主踢出成员', {
          roomId,
          operatorUserId,
          targetUserId,
          targetUsername: targetMember.username,
          remainingMembers: newMembers.length,
        })
        return
      } catch (err) {
        await redisClient.unwatch()
        logger.error('member:kick 异常', { roomId, operatorUserId, targetUserId, error: err })
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '踢人操作失败，请重试' })
        return
      }
    }

    // 重试耗尽
    logger.error('member:kick 重试耗尽', { roomId, operatorUserId, targetUserId })
    socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '服务器繁忙，请重试' })
  })

  // === ROOM_LEAVE: 原有退出逻辑 ===
  socket.on(SOCKET_EVENTS.ROOM_LEAVE, async (data: { roomId: string }) => {
    const userId = socket.data.userId as number
    const username = socket.data.username as string
    const { roomId } = data

    if (!roomId) {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '缺少 roomId' })
      return
    }

    for (let attempt = 0; attempt < MAX_LEAVE_RETRIES; attempt++) {
      const metaKey = `room:${roomId}:meta`
      const gridKey = `room:${roomId}:grid`

      await redisClient.watch(metaKey)

      try {
        const meta = await redisClient.hgetall(metaKey)

        if (!meta || !meta.members) {
          await redisClient.unwatch()
          logger.warn('room:leave — 房间不存在或无成员', { roomId, userId })
          socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
          return
        }

        const members: RoomMemberEntry[] = JSON.parse(meta.members)
        const currentUser = members.find((m) => m.userId === userId)

        if (!currentUser) {
          await redisClient.unwatch()
          logger.warn('room:leave — 用户不在房间中', { roomId, userId })
          return
        }

        const multi = redisClient.multi()

        if (currentUser.isHost) {
          // 🔥 房主退出 → 毁灭模式：删除房间所有数据
          multi.del(metaKey)
          multi.del(gridKey)
          // 清理所有成员的 activeRoom 反向映射，防止孤儿 Key 卡死成员
          members.forEach((m) => multi.del(`user:${m.userId}:activeRoom`))

          const results = await multi.exec()

          if (!results) {
            // WATCH 冲突，重试
            logger.warn('room:leave host — 并发冲突，重试', { roomId, attempt: attempt + 1 })
            continue
          }

          // 广播房间解散给其他成员
          socket.to(roomId).emit(SOCKET_EVENTS.ROOM_DISSOLVED, {
            message: '房间已被房主解散',
          })

          logger.info('房主解散房间', { roomId, userId, memberCount: members.length })
        } else {
          // 🚶 成员退出 → 移除模式：从 members 数组中过滤当前用户
          const newMembers = members.filter((m) => m.userId !== userId)
          multi.hset(metaKey, 'members', JSON.stringify(newMembers))
          multi.expire(metaKey, ROOM_TTL_SECONDS)
          multi.del(`user:${userId}:activeRoom`)

          const results = await multi.exec()

          if (!results) {
            // WATCH 冲突，重试
            logger.warn('room:leave member — 并发冲突，重试', { roomId, attempt: attempt + 1 })
            continue
          }

          // 广播成员离开给剩余成员
          socket.to(roomId).emit(SOCKET_EVENTS.MEMBER_LEFT, {
            userId,
            username,
          })

          logger.info('成员退出房间', { roomId, userId, username, remainingMembers: newMembers.length })
        }

        // 无论哪种情况，退出 Socket.io 房间
        socket.leave(roomId)
        return
      } catch (err) {
        await redisClient.unwatch()
        logger.error('room:leave 异常', { roomId, userId, error: err })
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '退出房间失败，请重试' })
        return
      }
    }

    // 重试耗尽
    logger.error('room:leave 重试耗尽', { roomId, userId })
    socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '服务器繁忙，请重试' })
  })

  // === ROUND_RESET: 房主开启新局，清零房间数据 (Story 6-1 AC-3, AC-6) ===
  socket.on(SOCKET_EVENTS.ROUND_RESET, async (data: { roomId: string }) => {
    const userId = socket.data.userId as number
    const { roomId } = data

    if (!roomId || typeof roomId !== 'string') {
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '参数缺失' })
      return
    }

    try {
      const metaKey = `room:${roomId}:meta`
      const gridKey = `room:${roomId}:grid`

      // 1. 读取房间 meta 并校验房主身份
      const meta = await redisClient.hgetall(metaKey)
      if (!meta || !meta.members) {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
        return
      }

      const members: RoomMemberEntry[] = JSON.parse(meta.members)
      const operator = members.find((m) => m.userId === userId)
      if (!operator?.isHost) {
        socket.emit(SOCKET_EVENTS.ERROR_ROOM, {
          code: ErrorCode.NOT_HOST,
          message: '非房主无权操作',
        })
        return
      }

      // 2. HGETALL 获取清零前快照（Story 6.2 归档用）
      const snapshot = await redisClient.hgetall(gridKey)

      // 3. 提取目标名称（归档时必须携带）
      const targetNames: string[] = meta.targetNames
        ? JSON.parse(meta.targetNames)
        : [...DEFAULT_TARGET_NAMES]

      // 4. 广播快照给所有成员（先于 DEL，确保客户端拿到数据）
      const io = getIO()
      io.to(roomId).emit(SOCKET_EVENTS.ROUND_SNAPSHOT, {
        gridData: snapshot || {},
        targetNames,
      })

      // 5. DEL 清空网格 + 刷新 meta TTL
      const pipeline = redisClient.pipeline()
      pipeline.del(gridKey)
      pipeline.expire(metaKey, ROOM_TTL_SECONDS)
      await pipeline.exec()

      // 6. 广播 drug:cleared 通知所有客户端重置 UI
      io.to(roomId).emit(SOCKET_EVENTS.DRUG_CLEARED, {})

      logger.info('房主开启新局', {
        roomId,
        userId,
        username: socket.data.username,
        snapshotFieldCount: Object.keys(snapshot || {}).length,
      })
    } catch (error) {
      logger.error('[roomHandler] round:reset error:', error)
      socket.emit(SOCKET_EVENTS.ERROR_ROOM, { message: '开启新局失败，请重试' })
    }
  })

  // === TARGET_UPDATE: 房主修改目标称呼 (Story 5-6 AC-2) ===
  socket.on(
    SOCKET_EVENTS.TARGET_UPDATE,
    async (data: { roomId: string; targetIndex: number; newName: string }) => {
      const userId = socket.data.userId as number
      const { roomId, targetIndex, newName } = data

      // 参数校验（在 WATCH 之前，避免无谓锁定）
      if (
        !roomId ||
        typeof targetIndex !== 'number' ||
        !Number.isInteger(targetIndex) ||
        targetIndex < 0 ||
        targetIndex > 4
      ) {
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
        const targetNames: string[] = meta.targetNames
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
          // WATCH 检测到并发修改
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
}
