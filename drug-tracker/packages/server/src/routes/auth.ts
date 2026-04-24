import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { generateCaptcha } from '../services/captchaService.js'
import { registerUser, loginUser } from '../services/authService.js'
import { activateCdk } from '../services/cdkService.js'
import { registerRateLimiter } from '../middleware/rateLimiter.js'
import { authMiddleware } from '../middleware/authMiddleware.js'

const router = Router()

router.get('/captcha', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await generateCaptcha()
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

router.post('/register', registerRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await registerUser(req.body)
    res.status(201).json({ code: 201, data: result })
  } catch (err) {
    next(err)
  }
})

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await loginUser({ ...req.body, ip: req.ip || 'unknown' })
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

router.post('/activate-cdk', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await activateCdk(req.user!.userId, req.body.cdkCode)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
