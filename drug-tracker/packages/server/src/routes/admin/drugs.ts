import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import { redisClient } from '../../config/redis.js'
import * as drugService from '../../services/drugService.js'

const router = Router()

const CACHE_KEY = 'cache:drug_dictionary'

// 所有管理端点需要鉴权
router.use(adminAuthMiddleware)

// GET / — 分页查询所有药品（含停用）
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const result = await drugService.listAllDrugs(page, pageSize)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// POST / — 新增药品
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { key, name, category, sortOrder } = req.body
    const drug = await drugService.createDrug({ key, name, category, sortOrder })
    // 写后缓存失效
    await redisClient.del(CACHE_KEY)
    res.status(201).json({ code: 200, data: drug })
  } catch (err) {
    next(err)
  }
})

// PUT /:id — 更新药品
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Number(req.params.id)
    const { name, category, sortOrder, isActive } = req.body
    const drug = await drugService.updateDrug(id, { name, category, sortOrder, isActive })
    // 写后缓存失效
    await redisClient.del(CACHE_KEY)
    res.json({ code: 200, data: drug })
  } catch (err) {
    next(err)
  }
})

export default router
