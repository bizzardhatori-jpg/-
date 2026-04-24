import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { authMiddleware } from '../middleware/authMiddleware.js'
import { createRoom, joinRoom, findUserActiveRoom, RoomExistsError } from '../services/roomService.js'
import { isValidRoomId, isValidRoomPassword, ErrorCode } from '@drug-tracker/shared'
import { AppError } from '../middleware/errorHandler.js'
import { redisClient } from '../config/redis.js'

const router = Router()

// GET /api/rooms/active — 检测用户是否有活跃房间
router.get(
  '/active',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const roomId = await findUserActiveRoom(req.user!.userId)
      if (!roomId) {
        res.json({ code: 200, data: { hasActiveRoom: false } })
        return
      }
      // 读取房间基础信息
      const meta = await redisClient.hgetall(`room:${roomId}:meta`)
      const members = meta.members ? JSON.parse(meta.members) : []
      res.json({
        code: 200,
        data: {
          hasActiveRoom: true,
          roomId,
          hostUsername: meta.hostUsername || '',
          memberCount: members.length,
        },
      })
    } catch (err) {
      next(err)
    }
  },
)

// POST /api/rooms — 创建房间
router.post(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // VIP 校验
      if (!req.user!.isVip) {
        throw new AppError(403, ErrorCode.VIP_REQUIRED, '需要 VIP 权限才能创建房间')
      }

      const { password } = req.body as { password?: string }
      if (!password) {
        throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请设置房间密码')
      }

      const result = await createRoom(req.user!.userId, req.user!.username, password)

      res.status(201).json({ code: 201, data: result })
    } catch (err) {
      // 补丁 3：ROOM_EXISTS 必须携带 roomId，防止状态孤岛锁死用户
      if (err instanceof RoomExistsError) {
        res.status(409).json({
          code: 409,
          error: err.error,
          message: err.message,
          data: { roomId: err.roomId },
        })
        return
      }
      next(err)
    }
  },
)

// POST /api/rooms/join
router.post(
  '/join',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { roomId, password } = req.body as { roomId?: string; password?: string }

      // 基础正则校验
      if (!roomId || !isValidRoomId(roomId)) {
        throw new AppError(400, ErrorCode.VALIDATION_ERROR, '房间号格式错误（4-6位数字）')
      }
      if (!password || !isValidRoomPassword(password)) {
        throw new AppError(400, ErrorCode.VALIDATION_ERROR, '密码格式错误（4-8位数字）')
      }

      const user = req.user!
      const result = await joinRoom(user.userId, user.username, roomId, password)

      res.status(200).json({ code: 200, data: result })
    } catch (err) {
      if (err instanceof RoomExistsError) {
        res.status(409).json({
          code: 409,
          error: err.error,
          message: err.message,
          data: { roomId: err.roomId },
        })
        return
      }
      next(err)
    }
  },
)

export default router
