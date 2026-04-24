import type { Server, Socket } from 'socket.io'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'
import type { DrugIncrementPayload } from '@drug-tracker/shared'
import { redisClient } from '../../config/redis.js'
import { logger } from '../../config/logger.js'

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

export function registerDrugHandler(socket: Socket, io: Server): void {
  socket.on(
    SOCKET_EVENTS.DRUG_INCREMENT,
    async (data: DrugIncrementPayload & { roomId: string }) => {
      try {
        const { roomId, targetIndex, drugKey, delta } = data
        const operatorUsername = socket.data.username as string

        // 1. Payload 类型净化（弱类型 Socket.io 必须运行时校验）
        if (typeof roomId !== 'string' || roomId.length > 20) return
        if (
          typeof targetIndex !== 'number' ||
          !Number.isInteger(targetIndex) ||
          targetIndex < 0 ||
          targetIndex > 4
        ) return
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

        const newValue = (await redisClient.eval(
          DRUG_INCREMENT_LUA,
          1,
          gridKey,
          field,
          delta,
        )) as number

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
