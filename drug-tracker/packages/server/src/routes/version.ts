import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { getVersionInfo } from '../services/versionService.js'

const router = Router()

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')

    const versionInfo = await getVersionInfo()
    res.json({ code: 200, data: versionInfo })
  } catch (err) {
    next(err)
  }
})

export default router
