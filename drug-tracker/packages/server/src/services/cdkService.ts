import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, CDK_MAX_ATTEMPTS, CDK_LOCK_MINUTES, TOKEN_EXPIRY_SECONDS } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

export async function activateCdk(
  userId: number,
  cdkCode: string
): Promise<{ token: string; isVip: boolean; vipExpireAt: string }> {
  // 1. 输入校验
  if (!cdkCode || typeof cdkCode !== 'string' || cdkCode.trim().length === 0) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请输入卡密')
  }

  // 2. 检查锁定状态（先查锁，再计数 — SM 补丁 1）
  const lockKey = `ratelimit:cdk:lock:${userId}`
  const isLocked = await redisClient.exists(lockKey)
  if (isLocked) {
    throw new AppError(429, ErrorCode.CDK_LOCKED, '激活尝试过于频繁，请 30 分钟后再试')
  }

  // 3. 查询 CDK
  const cdk = await prisma.cdkCode.findUnique({ where: { code: cdkCode.trim() } })

  if (!cdk) {
    await incrementCdkFailure(userId)
    throw new AppError(400, ErrorCode.CDK_INVALID, '该卡密不存在或已作废')
  }

  if (cdk.status === 'revoked') {
    await incrementCdkFailure(userId)
    throw new AppError(400, ErrorCode.CDK_INVALID, '该卡密不存在或已作废')
  }

  if (cdk.status === 'used') {
    await incrementCdkFailure(userId)
    throw new AppError(400, ErrorCode.CDK_USED, '该卡密已被使用')
  }

  // 4. 原子事务：更新 CDK + 更新用户 VIP（SM 补丁 2：乐观更新）
  const result = await prisma.$transaction(async (tx) => {
    // 4a. 乐观锁更新：仅 unused → used（防并发双重激活）
    const updated = await tx.cdkCode.updateMany({
      where: { code: cdkCode.trim(), status: 'unused' },
      data: {
        status: 'used',
        activatedBy: userId,
        activatedAt: new Date(),
      },
    })

    if (updated.count === 0) {
      // 并发冲突：另一事务已先激活
      throw new AppError(400, ErrorCode.CDK_USED, '该卡密已被使用')
    }

    // 4b. 计算新的 vipExpireAt（SM 补丁 4：毫秒时间戳绝对累加）
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } })
    const now = new Date()
    const baseDate = (user.vipExpireAt && user.vipExpireAt > now)
      ? user.vipExpireAt  // VIP 未过期，从当前到期日累加
      : now               // 非 VIP 或已过期，从现在开始

    const newExpireAt = new Date(baseDate.getTime() + cdk.durationDays * 24 * 60 * 60 * 1000)

    // 4c. 更新用户 VIP 状态
    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: { isVip: true, vipExpireAt: newExpireAt },
    })

    return {
      isVip: updatedUser.isVip,
      vipExpireAt: updatedUser.vipExpireAt!.toISOString(),
      username: updatedUser.username,
    }
  })

  // 5. 重新签发 JWT Token（SM 补丁 3：payload 含 isVip: true）
  const newToken = jwt.sign(
    { userId, username: result.username, isVip: result.isVip },
    env.JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY_SECONDS }
  )

  // 6. 覆写 Redis session（新 token，保留原 socketId）
  const sessionStr = await redisClient.get(`user:${userId}:session`)
  const oldSession = sessionStr ? JSON.parse(sessionStr) as { socketId: string | null } : { socketId: null }
  await redisClient.set(
    `user:${userId}:session`,
    JSON.stringify({ token: newToken, socketId: oldSession.socketId }),
    'EX',
    TOKEN_EXPIRY_SECONDS
  )

  logger.info('CDK activated', { userId, cdkCode: cdkCode.trim(), vipExpireAt: result.vipExpireAt })

  return { token: newToken, isVip: result.isVip, vipExpireAt: result.vipExpireAt }
}

/** 递增 CDK 失败计数，超限则设置锁定 */
async function incrementCdkFailure(userId: number): Promise<void> {
  const counterKey = `ratelimit:cdk:${userId}`
  const count = await redisClient.incr(counterKey)

  if (count === 1) {
    // 首次失败，设置 1 小时窗口
    await redisClient.expire(counterKey, 3600)
  }

  if (count >= CDK_MAX_ATTEMPTS) {
    const lockKey = `ratelimit:cdk:lock:${userId}`
    await redisClient.set(lockKey, '1', 'EX', CDK_LOCK_MINUTES * 60)
    logger.warn('CDK activation locked', { userId, failCount: count })
  }
}
