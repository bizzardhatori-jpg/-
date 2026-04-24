import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import {
  generateCdkBatch,
  listCdkCodes,
  exportCdkCodes,
  revokeBatch,
  generateCsvExport,
  generateTextExport,
} from '../../services/adminCdkService.js'

const router = Router()

// 所有 admin/cdk-codes 路由需要管理员鉴权
router.use(adminAuthMiddleware)

// POST /api/admin/cdk-codes/generate — 批量生成卡密
router.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const operator = { id: req.admin!.adminId, username: req.admin!.username }
    const result = await generateCdkBatch(req.body, operator)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// GET /api/admin/cdk-codes — 分页列表查询
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20))
    const status = req.query.status as string | undefined
    const batchId = req.query.batchId as string | undefined
    const code = req.query.code as string | undefined

    const result = await listCdkCodes({ page, pageSize, status, batchId, code })
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// GET /api/admin/cdk-codes/export — 文件导出
router.get('/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const format = (req.query.format as string) || 'csv'
    const status = req.query.status as string | undefined
    const batchId = req.query.batchId as string | undefined
    const code = req.query.code as string | undefined

    const records = await exportCdkCodes({ status, batchId, code })
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

    if (format === 'txt') {
      const content = generateTextExport(records)
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="cdk-export-${timestamp}.txt"`)
      res.send(content)
    } else {
      const content = generateCsvExport(records)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="cdk-export-${timestamp}.csv"`)
      res.send(content)
    }
  } catch (err) {
    next(err)
  }
})

// PUT /api/admin/cdk-codes/revoke-batch — 批次作废
router.put('/revoke-batch', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const operator = { id: req.admin!.adminId, username: req.admin!.username }
    const result = await revokeBatch(req.body.batchId, operator)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
