import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, TOKEN_EXPIRY_SECONDS, SOCKET_EVENTS } from '@drug-tracker/shared'
import { verifyCaptcha } from './captchaService.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
import { getIO } from '../config/socketInstance.js'

interface RegisterInput {
  username: string
  password: string
  captchaId: string
  captchaAnswer: string
}

const USERNAME_REGEX = /^[a-zA-Z0-9]{4,20}$/

function validateRegisterInput(data: RegisterInput): void {
  if (!data.username || !USERNAME_REGEX.test(data.username)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '账号仅支持字母和数字，4-20 位')
  }
  if (!data.password || data.password.length < 6 || data.password.length > 20) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '密码长度 6-20 位')
  }
  if (!data.captchaId || typeof data.captchaId !== 'string' || data.captchaId.length === 0) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '缺少验证码 ID')
  }
  if (!data.captchaAnswer || typeof data.captchaAnswer !== 'string' || data.captchaAnswer.length === 0) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请输入验证码')
  }
}

export async function registerUser(data: RegisterInput): Promise<{ userId: number; username: string }> {
  // 步骤 1：输入校验
  validateRegisterInput(data)

  // 步骤 2：验证码校验
  const captchaValid = await verifyCaptcha(data.captchaId, data.captchaAnswer)
  if (!captchaValid) {
    throw new AppError(400, ErrorCode.CAPTCHA_INVALID, '验证码错误')
  }

  // 步骤 3：检查用户名唯一
  const existing = await prisma.user.findUnique({ where: { username: data.username } })
  if (existing) {
    throw new AppError(409, ErrorCode.USERNAME_EXISTS, '该用户名已被注册')
  }

  // 步骤 4：密码哈希
  const passwordHash = await bcrypt.hash(data.password, 10)

  // 步骤 5：创建用户
  const user = await prisma.user.create({
    data: { username: data.username, passwordHash },
  })

  logger.info('User registered', { userId: user.id, username: user.username })

  // 步骤 6：返回
  return { userId: user.id, username: user.username }
}

// 时序攻击防护：用户不存在时仍执行 bcrypt.compare 保证恒定耗时
const DUMMY_HASH = await bcrypt.hash('dummy_password_for_timing', 10)

interface LoginInput {
  username: string
  password: string
  ip: string
}

interface LoginUserResponse {
  id: number
  username: string
  isVip: boolean
  vipExpireAt: string | null
}

export async function loginUser(data: LoginInput): Promise<{ token: string; user: LoginUserResponse }> {
  // 步骤 1：输入校验
  if (!data.username || !data.password) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请输入账号和密码')
  }

  // 步骤 2：查询用户
  const user = await prisma.user.findUnique({ where: { username: data.username } })

  // 步骤 3：用户不存在 — 仍执行 bcrypt.compare 防时序攻击
  if (!user) {
    await bcrypt.compare(data.password, DUMMY_HASH)
    throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
  }

  // 步骤 4：密码比对
  const valid = await bcrypt.compare(data.password, user.passwordHash)
  if (!valid) {
    throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
  }

  // 步骤 5：签发 JWT
  const token = jwt.sign(
    { userId: user.id, username: user.username, isVip: user.isVip },
    env.JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY_SECONDS }
  )

  // 步骤 6：读旧 session，执行互踢
  const oldSessionStr = await redisClient.get(`user:${user.id}:session`)
  if (oldSessionStr) {
    const oldSession = JSON.parse(oldSessionStr) as { token: string; socketId: string | null }
    if (oldSession.socketId) {
      const io = getIO()
      io.to(oldSession.socketId).emit(SOCKET_EVENTS.AUTH_FORCE_LOGOUT, {
        message: '您的账号已在其他设备登录',
      })
      // 延迟断连，确保 AUTH_FORCE_LOGOUT 事件先送达客户端
      const capturedSocketId = oldSession.socketId
      setTimeout(() => {
        io.in(capturedSocketId).disconnectSockets(true)
      }, 500)
      logger.info('Force logout sent to old session', {
        userId: user.id,
        oldSocketId: oldSession.socketId,
      })
    } else {
      logger.info('Overwriting session without active socket', { userId: user.id })
    }
  }

  // 步骤 7：写入 Redis session
  await redisClient.set(
    `user:${user.id}:session`,
    JSON.stringify({ token, socketId: null }),
    'EX',
    TOKEN_EXPIRY_SECONDS
  )

  logger.info('User logged in', { userId: user.id, username: user.username })

  // 更新最后登录时间
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  })

  // ====== Story 7.5: 登录 IP 记录 + 风控判定 ======

  const clientIp = data.ip || 'unknown'

  // 1. 持久化审计底表（LoginLog）
  await prisma.loginLog.create({
    data: { userId: user.id, ip: clientIp },
  })

  // 2. Redis ZSET 追踪近 10 分钟 IP（score = timestamp, member = IP）
  const ipSetKey = `user:${user.id}:recent_ips`
  const tenMinsAgo = Date.now() - 10 * 60 * 1000
  await redisClient.zadd(ipSetKey, Date.now(), clientIp)
  await redisClient.zremrangebyscore(ipSetKey, 0, tenMinsAgo)
  await redisClient.expire(ipSetKey, 600)

  // 3. 风控判定：同账号 10 分钟内 >= 3 个不同 IP → 推入告警队列
  const distinctIps = await redisClient.zcard(ipSetKey)
  if (distinctIps >= 3) {
    const alertKey = 'dashboard:risk_alerts'
    const allIps = await redisClient.zrange(ipSetKey, 0, -1)
    const alertData = JSON.stringify({
      userId: user.id,
      username: user.username,
      ipCount: distinctIps,
      ips: allIps,
      latestAt: new Date().toISOString(),
    })
    await redisClient.lpush(alertKey, alertData)
    await redisClient.ltrim(alertKey, 0, 49)
    logger.warn(`Risk alert: userId=${user.id} has ${distinctIps} IPs in 10min`, { ips: allIps })
  }

  // 步骤 8：返回（显式字段投影，禁止透传 Prisma 实体）
  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      isVip: user.isVip,
      vipExpireAt: user.vipExpireAt?.toISOString() ?? null,
    },
  }
}

export async function updateSessionSocketId(userId: number, socketId: string): Promise<void> {
  const sessionStr = await redisClient.get(`user:${userId}:session`)
  if (!sessionStr) return

  const session = JSON.parse(sessionStr) as { token: string; socketId: string | null }
  session.socketId = socketId

  await redisClient.set(
    `user:${userId}:session`,
    JSON.stringify(session),
    'KEEPTTL'
  )
}
