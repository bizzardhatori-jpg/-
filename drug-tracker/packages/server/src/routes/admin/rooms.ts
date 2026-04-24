import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import * as adminRoomService from '../../services/adminRoomService.js'

const router = Router()
router.use(adminAuthMiddleware)

// GET / — 在线房间列表
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rooms = await adminRoomService.listActiveRooms()
    const search = (req.query.roomId as string | undefined)?.trim()
    const filtered = search ? rooms.filter(r => r.roomId.includes(search)) : rooms
    res.json({ code: 200, data: filtered })
  } catch (err) {
    next(err)
  }
})

// POST /:roomId/dissolve — 强制解散
router.post('/:roomId/dissolve', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const operator = { id: req.admin!.adminId, username: req.admin!.username }
    const result = await adminRoomService.forceDissolveRoom(req.params.roomId, operator)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

export default router
