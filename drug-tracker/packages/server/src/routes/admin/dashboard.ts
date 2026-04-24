import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminDashboardService from '../../services/adminDashboardService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET /realtime — 实时监控数据（前端高频轮询）
router.get('/realtime', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await adminDashboardService.getRealtimeStats()
    res.json({ code: 200, data: stats })
  } catch (err) {
    next(err)
  }
})

// GET /stats — 全量统计数据（页面加载时调用一次）
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await adminDashboardService.getDashboardStats()
    res.json({ code: 200, data: stats })
  } catch (err) {
    next(err)
  }
})

export default router
