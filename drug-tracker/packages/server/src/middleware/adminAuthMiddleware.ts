import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { redisClient } from '../config/redis.js'
import { AppError } from './errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'

// Express Request 类型扩展
declare global {
  namespace Express {
    interface Request {
      admin?: {
        adminId: number
        username: string
      }
    }
  }
}

export async function adminAuthMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. 提取 Token
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '请先登录管理后台')
    }
    const token = authHeader.slice(7)

    // 2. 验证 JWT 签名和有效期
    let decoded: { adminId: number; username: string; role: string }
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as typeof decoded
    } catch {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '登录已过期，请重新登录')
    }

    // 3. 验证 role 为 admin（防止普通用户 Token 访问管理接口）
    if (decoded.role !== 'admin') {
      throw new AppError(403, ErrorCode.NOT_ADMIN, '非管理员，无权访问')
    }

    // 4. 比对 Redis session（防止旧 Token 继续使用）
    const sessionStr = await redisClient.get(`admin:${decoded.adminId}:session`)
    if (!sessionStr) {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '登录已过期，请重新登录')
    }
    const session = JSON.parse(sessionStr) as { token: string }
    if (session.token !== token) {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '登录已过期，请重新登录')
    }

    // 5. 挂载管理员信息
    req.admin = {
      adminId: decoded.adminId,
      username: decoded.username,
    }

    next()
  } catch (err) {
    next(err)
  }
}
