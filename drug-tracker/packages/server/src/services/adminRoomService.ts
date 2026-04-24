import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, SOCKET_EVENTS } from '@drug-tracker/shared'
import { getIO } from '../config/socketInstance.js'
import { logger } from '../config/logger.js'
import { writeAuditLog, AuditAction, AuditTargetType } from './adminAuditLogService.js'
import type { AuditOperator } from './adminAuditLogService.js'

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

  let cursor = '0'
  do {
    const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', 'room:*:meta', 'COUNT', 100)
    cursor = nextCursor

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

export async function forceDissolveRoom(roomId: string, operator: AuditOperator): Promise<DissolveResult> {
  if (!roomId || typeof roomId !== 'string') {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '房间号不能为空')
  }

  const metaKey = `room:${roomId}:meta`
  const gridKey = `room:${roomId}:grid`

  const meta = await redisClient.hgetall(metaKey)
  if (!meta || !meta.members) {
    throw new AppError(400, ErrorCode.ROOM_NOT_FOUND, '房间不存在')
  }

  const members: RoomMemberEntry[] = JSON.parse(meta.members)
  const memberCount = members.length

  const pipeline = redisClient.pipeline()
  pipeline.del(metaKey)
  pipeline.del(gridKey)
  members.forEach(m => pipeline.del(`user:${m.userId}:activeRoom`))
  await pipeline.exec()

  const io = getIO()
  io.to(roomId).emit(SOCKET_EVENTS.ROOM_DISSOLVED, {
    message: '房间已被管理员解散',
  })

  const sockets = await io.in(roomId).fetchSockets()
  for (const s of sockets) {
    s.leave(roomId)
  }

  logger.info(`Admin force dissolve room: roomId=${roomId}, memberCount=${memberCount}`)

  await writeAuditLog({
    operatorId: operator.id,
    operatorName: operator.username,
    action: AuditAction.DISSOLVE_ROOM,
    targetType: AuditTargetType.ROOM,
    targetId: String(roomId),
    detail: { memberCount },
  })

  return { roomId, memberCount }
}
