import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { authMiddleware } from '../middleware/authMiddleware.js'
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

const router = Router()

const PREFS_TTL = 7 * 24 * 3600 // 7 天

// GET /drug-template — 拉取云端模板（Cache-Aside 模式）
router.get('/drug-template', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user!.isVip) {
      throw new AppError(403, ErrorCode.VIP_REQUIRED, '仅 VIP 用户可使用云端模板同步')
    }

    const userId = req.user!.userId
    const cacheKey = `user:${userId}:prefs`

    // 1. 尝试读 Redis 缓存
    const cached = await redisClient.get(cacheKey)
    if (cached) {
      return res.json({ code: 200, data: { template: JSON.parse(cached) } })
    }

    // 2. 缓存未命中 → 穿透查 MySQL
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { drugTemplate: true },
    })

    // 3. 回写 Redis（仅当有数据时缓存）
    if (user?.drugTemplate) {
      await redisClient.set(cacheKey, JSON.stringify(user.drugTemplate), 'EX', PREFS_TTL)
    }

    // drugTemplate 为 null 表示用户从未自定义
    res.json({ code: 200, data: { template: user?.drugTemplate ?? null } })
  } catch (err) {
    next(err)
  }
})

// PUT /drug-template — 保存模板到云端（双写 MySQL + Redis）
router.put('/drug-template', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user!.isVip) {
      throw new AppError(403, ErrorCode.VIP_REQUIRED, '仅 VIP 用户可使用云端模板同步')
    }

    const { drugs, targets } = req.body

    // 基础校验：防止注入垃圾 JSON
    if (!Array.isArray(drugs) || !Array.isArray(targets)) {
      throw new AppError(400, ErrorCode.VALIDATION_ERROR, '模板格式无效')
    }
    if (drugs.length > 20 || targets.length > 10) {
      throw new AppError(400, ErrorCode.VALIDATION_ERROR, '模板数据超出合理范围')
    }
    if (!drugs.every((d: unknown) => typeof d === 'string') ||
        !targets.every((t: unknown) => typeof t === 'string')) {
      throw new AppError(400, ErrorCode.VALIDATION_ERROR, '模板字段必须为字符串数组')
    }

    const templateData = { drugs, targets }

    // 双写：MySQL + Redis
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { drugTemplate: templateData },
    })
    // 强制同步刷新 Redis 缓存
    await redisClient.set(`user:${req.user!.userId}:prefs`, JSON.stringify(templateData), 'EX', PREFS_TTL)

    logger.info('Drug template saved', { userId: req.user!.userId })
    res.json({ code: 200, data: { message: '模板已保存' } })
  } catch (err) {
    next(err)
  }
})

export default router
