import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminAuditLogService from '../../services/adminAuditLogService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET / — 分页查询审计日志
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const action = req.query.action as string | undefined
    const operatorName = req.query.operatorName as string | undefined
    const startDate = req.query.startDate as string | undefined
    const endDate = req.query.endDate as string | undefined

    const result = await adminAuditLogService.listAuditLogs({
      page,
      pageSize,
      action,
      operatorName,
      startDate,
      endDate,
    })

    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
