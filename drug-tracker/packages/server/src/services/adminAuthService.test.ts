import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const { mockPrismaAdmin, mockBcrypt, mockJwt, mockRedisClient } = vi.hoisted(() => ({
  mockPrismaAdmin: {
    findUnique: vi.fn(),
  },
  mockBcrypt: {
    hash: vi.fn(async () => '$2b$10$hashedpasswordmock'),
    compare: vi.fn(),
  },
  mockJwt: {
    sign: vi.fn(() => 'mock-admin-jwt-token'),
    verify: vi.fn(),
    decode: vi.fn(),
  },
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
  },
}))

vi.mock('../config/database.js', () => ({
  prisma: { admin: mockPrismaAdmin },
}))

vi.mock('bcryptjs', () => ({
  default: mockBcrypt,
}))

vi.mock('jsonwebtoken', () => ({
  default: mockJwt,
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../config/env.js', () => ({
  env: {
    JWT_SECRET: 'test-secret',
    DB_HOST: 'localhost',
    DB_PORT: 3306,
    REDIS_HOST: 'localhost',
    REDIS_PORT: 6379,
    PORT: 3000,
    NODE_ENV: 'test',
  },
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { loginAdmin } from './adminAuthService.js'

describe('adminAuthService - loginAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const mockAdmin = {
    id: 1,
    username: 'admin',
    passwordHash: '$2b$10$realhashedpassword',
    createdAt: new Date(),
  }

  it('should login successfully and return token + admin info', async () => {
    mockPrismaAdmin.findUnique.mockResolvedValue(mockAdmin)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('signed-admin-jwt')
    mockRedisClient.set.mockResolvedValue('OK')

    const result = await loginAdmin({ username: 'admin', password: 'admin123' })

    expect(result.token).toBe('signed-admin-jwt')
    expect(result.admin).toEqual({ id: 1, username: 'admin' })
    expect(mockJwt.sign).toHaveBeenCalledWith(
      { adminId: 1, username: 'admin', role: 'admin' },
      'test-secret',
      { expiresIn: 86400 }
    )
  })

  it('should return 401 when username does not exist (timing attack protection)', async () => {
    mockPrismaAdmin.findUnique.mockResolvedValue(null)
    mockBcrypt.compare.mockResolvedValue(false)

    try {
      await loginAdmin({ username: 'nonexistent', password: 'pass123' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(401)
      expect((err as AppError).error).toBe('INVALID_CREDENTIALS')
      expect((err as AppError).message).toBe('账号或密码错误')
      // 验证仍执行了 bcrypt.compare（防时序攻击）
      expect(mockBcrypt.compare).toHaveBeenCalled()
    }
  })

  it('should return 401 when password is wrong', async () => {
    mockPrismaAdmin.findUnique.mockResolvedValue(mockAdmin)
    mockBcrypt.compare.mockResolvedValue(false)

    try {
      await loginAdmin({ username: 'admin', password: 'wrongpass' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(401)
      expect((err as AppError).error).toBe('INVALID_CREDENTIALS')
      expect((err as AppError).message).toBe('账号或密码错误')
    }
  })

  it('should return 400 when username is empty', async () => {
    try {
      await loginAdmin({ username: '', password: 'pass123' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
      expect((err as AppError).message).toBe('请输入账号和密码')
    }
  })

  it('should return 400 when password is empty', async () => {
    try {
      await loginAdmin({ username: 'admin', password: '' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
      expect((err as AppError).message).toBe('请输入账号和密码')
    }
  })

  it('should write Redis session with admin: prefix and correct TTL', async () => {
    mockPrismaAdmin.findUnique.mockResolvedValue(mockAdmin)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('new-admin-token')
    mockRedisClient.set.mockResolvedValue('OK')

    await loginAdmin({ username: 'admin', password: 'admin123' })

    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'admin:1:session',
      JSON.stringify({ token: 'new-admin-token' }),
      'EX',
      86400
    )
  })

  it('should include adminId and role:admin in JWT payload', async () => {
    mockPrismaAdmin.findUnique.mockResolvedValue(mockAdmin)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.set.mockResolvedValue('OK')

    await loginAdmin({ username: 'admin', password: 'admin123' })

    const signCall = mockJwt.sign.mock.calls[0]
    expect(signCall[0]).toEqual({
      adminId: 1,
      username: 'admin',
      role: 'admin',
    })
  })
})
