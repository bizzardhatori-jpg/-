import type { Request, Response, NextFunction } from 'express'
import { redisClient } from '../config/redis.js'
import { AppError } from './errorHandler.js'
import { ErrorCode, REGISTER_RATE_LIMIT_PER_DAY } from '@drug-tracker/shared'

function getSecondsTillEndOfDay(): number {
  const now = new Date()
  const endOfDay = new Date(now)
  endOfDay.setHours(23, 59, 59, 999)
  return Math.ceil((endOfDay.getTime() - now.getTime()) / 1000)
}

export async function registerRateLimiter(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const ip = req.ip || (req.headers['x-forwarded-for'] as string) || 'unknown'
    const key = `ratelimit:register:${ip}`

    const count = await redisClient.incr(key)

    if (count === 1) {
      await redisClient.expire(key, getSecondsTillEndOfDay())
    }

    if (count > REGISTER_RATE_LIMIT_PER_DAY) {
      next(new AppError(429, ErrorCode.REGISTER_RATE_LIMIT, '今日注册次数已达上限，请明天再试'))
      return
    }

    next()
  } catch (err) {
    next(err)
  }
}
