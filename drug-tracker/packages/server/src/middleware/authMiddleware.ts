import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { redisClient } from '../config/redis.js'
import { AppError } from './errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: number
        username: string
        isVip: boolean
      }
    }
  }
}

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. 提取 Token
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }
    const token = authHeader.slice(7)

    // 2. 验证 JWT 签名和有效期
    let decoded: { userId: number; username: string; isVip: boolean }
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as typeof decoded
    } catch {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }

    // 3. 比对 Redis session 中的 token（防止被覆写的旧 token 继续使用）
    const sessionStr = await redisClient.get(`user:${decoded.userId}:session`)
    if (!sessionStr) {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }
    const session = JSON.parse(sessionStr) as { token: string; socketId: string | null }
    if (session.token !== token) {
      throw new AppError(401, ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录')
    }

    // 4. 挂载用户信息
    req.user = {
      userId: decoded.userId,
      username: decoded.username,
      isVip: decoded.isVip,
    }

    next()
  } catch (err) {
    next(err)
  }
}
