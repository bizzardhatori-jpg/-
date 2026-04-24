import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { env } from '../config/env.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, TOKEN_EXPIRY_SECONDS } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

// 时序攻击防护 — Top-level Await（纯 ESM 原生支持）
const DUMMY_HASH = await bcrypt.hash('dummy_password_for_timing', 10)

interface AdminLoginInput {
  username: string
  password: string
}

interface AdminLoginResult {
  token: string
  admin: { id: number; username: string }
}

export async function loginAdmin(data: AdminLoginInput): Promise<AdminLoginResult> {
  const { username, password } = data

  // 1. 输入校验
  if (!username || !password) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请输入账号和密码')
  }

  // 2. 查询管理员
  const admin = await prisma.admin.findUnique({ where: { username } })

  // 3. 时序攻击防护：用户不存在时仍执行 bcrypt.compare
  if (!admin) {
    await bcrypt.compare(password, DUMMY_HASH)
    throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
  }

  // 4. 密码比对
  const valid = await bcrypt.compare(password, admin.passwordHash)
  if (!valid) {
    throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
  }

  // 5. 签发 Admin JWT — payload 含 role: 'admin' 与用户 JWT 区分
  const token = jwt.sign(
    { adminId: admin.id, username: admin.username, role: 'admin' },
    env.JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY_SECONDS }
  )

  // 6. 写入 Redis session（Admin 独立 key 前缀）
  await redisClient.set(
    `admin:${admin.id}:session`,
    JSON.stringify({ token }),
    'EX',
    TOKEN_EXPIRY_SECONDS
  )

  logger.info(`Admin login: ${admin.username}`)

  return {
    token,
    admin: { id: admin.id, username: admin.username },
  }
}
