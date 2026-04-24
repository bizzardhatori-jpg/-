import type { Socket } from 'socket.io'
import jwt from 'jsonwebtoken'
import { env } from '../../config/env.js'
import { redisClient } from '../../config/redis.js'
import { updateSessionSocketId } from '../../services/authService.js'
import { logger } from '../../config/logger.js'
import { todayStrCST } from '../../utils/dateUtils.js'

interface JwtPayload {
  userId: number
  username: string
}

export async function socketAuth(socket: Socket, next: (err?: Error) => void): Promise<void> {
  const token = socket.handshake.auth?.token as string | undefined

  if (!token) {
    logger.warn('Socket auth failed: no token provided', { socketId: socket.id })
    return next(new Error('AUTH_FAILED'))
  }

  try {
    // 1. 验证 JWT 签名
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload

    // 2. 比对 Redis session 中的 token
    const sessionStr = await redisClient.get(`user:${payload.userId}:session`)
    if (!sessionStr) {
      logger.warn('Socket auth failed: no Redis session', { userId: payload.userId })
      return next(new Error('AUTH_FAILED'))
    }

    const session = JSON.parse(sessionStr) as { token: string; socketId: string | null }
    if (session.token !== token) {
      logger.warn('Socket auth failed: token mismatch', { userId: payload.userId })
      return next(new Error('AUTH_FAILED'))
    }

    // 3. 回填 socketId
    await updateSessionSocketId(payload.userId, socket.id)

    // 4. 绑定用户信息到 socket.data
    socket.data.userId = payload.userId
    socket.data.username = payload.username

    logger.info('Socket auth success', { userId: payload.userId, username: payload.username })
    next()

    // DAU HyperLogLog 埋点 — 解决跨夜长连接漏算问题
    const dauKey = `dau:${todayStrCST()}`
    await redisClient.pfadd(dauKey, String(payload.userId))
    await redisClient.expire(dauKey, 48 * 3600)
  } catch {
    logger.warn('Socket auth failed: JWT verification error', { socketId: socket.id })
    return next(new Error('AUTH_FAILED'))
  }
}
