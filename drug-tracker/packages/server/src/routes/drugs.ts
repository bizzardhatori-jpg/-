import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { redisClient } from '../config/redis.js'
import * as drugService from '../services/drugService.js'

const router = Router()

const CACHE_KEY = 'cache:drug_dictionary'
const CACHE_TTL = 86400 // 24 小时

router.get('/dictionary', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    // 1. 尝试读缓存
    const cached = await redisClient.get(CACHE_KEY)
    if (cached) {
      return res.json({ code: 200, data: { drugs: JSON.parse(cached) } })
    }

    // 2. Cache Miss → 穿透查库
    const drugs = await drugService.getDictionary()

    // 3. 回写缓存
    await redisClient.setex(CACHE_KEY, CACHE_TTL, JSON.stringify(drugs))

    // 4. 响应
    return res.json({ code: 200, data: { drugs } })
  } catch (err) {
    next(err)
  }
})

export default router
