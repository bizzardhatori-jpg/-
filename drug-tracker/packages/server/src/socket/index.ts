import type { Server } from 'socket.io'
import { logger } from '../config/logger.js'
import { redisClient } from '../config/redis.js'
import { socketAuth } from './middleware/socketAuth.js'
import { registerSystemHandler } from './handlers/systemHandler.js'
import { registerRoomHandler } from './handlers/roomHandler.js'
import { registerDrugHandler } from './handlers/drugHandler.js'

export function initSocket(io: Server): void {
  // 注册认证中间件
  io.use(socketAuth)

  io.on('connection', (socket) => {
    logger.info('Socket connected', {
      socketId: socket.id,
      userId: socket.data.userId,
      username: socket.data.username,
    })

    // 注册事件处理器
    registerSystemHandler(socket)
    registerRoomHandler(socket)
    registerDrugHandler(socket, io)

    socket.on('disconnect', async (reason) => {
      logger.info('Socket disconnected', {
        socketId: socket.id,
        userId: socket.data.userId,
        reason,
      })

      // 补丁 1：安全清除 socketId（防止互踢竞态条件）
      // 互踢时序：设备 B 登录 → Redis socketId 更新为 Socket_B → 设备 A 断开
      // 如果无脑设 null，会把设备 B 的 Socket_B 抹掉！
      const userId = socket.data.userId as number | undefined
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
