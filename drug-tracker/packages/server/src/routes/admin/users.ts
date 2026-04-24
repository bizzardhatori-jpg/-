import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminUserService from '../../services/adminUserService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET / — 用户分页列表
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const username = req.query.username as string | undefined

    const result = await adminUserService.listUsers({ page, pageSize, username })
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// PUT /:userId/ban-vip — 封停 VIP
router.put('/:userId/ban-vip', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = Number(req.params.userId)
    const operator = { id: req.admin!.adminId, username: req.admin!.username }
    const result = await adminUserService.banVip(userId, operator)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
