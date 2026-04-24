import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { loginAdmin } from '../../services/adminAuthService.js'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import { redisClient } from '../../config/redis.js'

const router = Router()

// POST /api/admin/auth/login — 管理员登录（公开接口，无需中间件）
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await loginAdmin(req.body)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// POST /api/admin/auth/logout — 管理员登出（需鉴权，物理销毁 Redis session）
router.post('/logout', adminAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await redisClient.del(`admin:${req.admin!.adminId}:session`)
    res.json({ code: 200, data: { message: '登出成功' } })
  } catch (err) {
    next(err)
  }
})

export default router
