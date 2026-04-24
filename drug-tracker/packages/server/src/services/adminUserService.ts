import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, SOCKET_EVENTS } from '@drug-tracker/shared'
import { getIO } from '../config/socketInstance.js'
import { logger } from '../config/logger.js'
import { writeAuditLog, AuditAction, AuditTargetType } from './adminAuditLogService.js'
import type { AuditOperator } from './adminAuditLogService.js'

interface ListUsersParams {
  page: number
  pageSize: number
  username?: string
}

interface UserListItem {
  id: number
  username: string
  isVip: boolean
  vipExpireAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

interface ListUsersResult {
  items: UserListItem[]
  total: number
  page: number
  pageSize: number
}

export async function listUsers(params: ListUsersParams): Promise<ListUsersResult> {
  const { page, pageSize, username } = params

  const where: Record<string, unknown> = {}
  if (username) where.username = { contains: username }

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        isVip: true,
        vipExpireAt: true,
        lastLoginAt: true,
        createdAt: true,
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ])

  return {
    items: items.map(item => ({
      id: item.id,
      username: item.username,
      isVip: item.isVip,
      vipExpireAt: item.vipExpireAt?.toISOString() ?? null,
      lastLoginAt: item.lastLoginAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  }
}

interface BanVipResult {
  userId: number
  username: string
}

export async function banVip(userId: number, operator: AuditOperator): Promise<BanVipResult> {
  if (!userId || !Number.isInteger(userId)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '用户 ID 无效')
  }

  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '用户不存在')
  }

  // 1. 更新数据库：撤销 VIP
  await prisma.user.update({
    where: { id: userId },
    data: { isVip: false, vipExpireAt: null },
  })

  // 2. 销毁 Redis Session 使 JWT 立即失效
  const sessionKey = `user:${userId}:session`
  const prefsKey = `user:${userId}:prefs`

  const oldSessionStr = await redisClient.get(sessionKey)
  if (oldSessionStr) {
    const oldSession = JSON.parse(oldSessionStr) as { token: string; socketId: string | null }
    if (oldSession.socketId) {
      // 3. Socket.io 强制下线
      const io = getIO()
      io.to(oldSession.socketId).emit(SOCKET_EVENTS.AUTH_FORCE_LOGOUT, {
        message: '您的 VIP 已被管理员封停，请重新登录',
      })
      io.in(oldSession.socketId).disconnectSockets(true)
    }
  }

  // 4. 物理删除 Session + 偏好缓存
  await redisClient.del(sessionKey, prefsKey)

  logger.info(`Admin ban VIP: userId=${userId}, username=${user.username}`)

  await writeAuditLog({
    operatorId: operator.id,
    operatorName: operator.username,
    action: AuditAction.BAN_VIP,
    targetType: AuditTargetType.USER,
    targetId: String(userId),
    detail: { username: user.username },
  })

  return { userId: user.id, username: user.username }
}
