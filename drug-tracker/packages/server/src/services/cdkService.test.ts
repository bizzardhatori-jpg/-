import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const { mockPrismaCdkCode, mockPrismaUser, mockPrismaTransaction, mockRedisClient, mockJwt } = vi.hoisted(() => ({
  mockPrismaCdkCode: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  mockPrismaUser: {
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
  },
  mockPrismaTransaction: vi.fn(),
  mockRedisClient: {
    exists: vi.fn(),
    get: vi.fn(),
    set: vi.fn(),
    incr: vi.fn(),
    expire: vi.fn(),
  },
  mockJwt: {
    sign: vi.fn(() => 'new-jwt-token'),
  },
}))

vi.mock('../config/database.js', () => ({
  prisma: {
    cdkCode: mockPrismaCdkCode,
    user: mockPrismaUser,
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => mockPrismaTransaction(fn),
  },
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('jsonwebtoken', () => ({
  default: mockJwt,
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

vi.mock('../middleware/errorHandler.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/errorHandler.js')>()
  return actual
})

import { activateCdk } from './cdkService.js'

// Helper: 模拟 $transaction 执行传入的回调
function setupTransaction() {
  mockPrismaTransaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      cdkCode: mockPrismaCdkCode,
      user: mockPrismaUser,
    }
    return fn(tx)
  })
}

const baseCdk = {
  id: 1,
  code: 'ABCD-1234-EFGH-5678',
  type: 'day_30',
  durationDays: 30,
  batchId: 'batch-uuid-001',
  status: 'unused',
  activatedBy: null,
  activatedAt: null,
  createdAt: new Date(),
}

describe('cdkService - activateCdk', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRedisClient.exists.mockResolvedValue(0)
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockRedisClient.incr.mockResolvedValue(1)
    mockRedisClient.expire.mockResolvedValue(1)
  })

  describe('激活成功', () => {
    it('should activate CDK and return new token with isVip=true', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(baseCdk)
      mockPrismaCdkCode.updateMany.mockResolvedValue({ count: 1 })
      mockPrismaUser.findUniqueOrThrow.mockResolvedValue({
        id: 1, username: 'player001', isVip: false, vipExpireAt: null,
      })
      const now = new Date()
      const expectedExpire = new Date(now.getTime() + 30 * 86400000)
      mockPrismaUser.update.mockResolvedValue({
        id: 1, username: 'player001', isVip: true, vipExpireAt: expectedExpire,
      })
      setupTransaction()

      const result = await activateCdk(1, 'ABCD-1234-EFGH-5678')

      expect(result.isVip).toBe(true)
      expect(result.token).toBe('new-jwt-token')
      expect(result.vipExpireAt).toBeDefined()
      expect(mockJwt.sign).toHaveBeenCalledWith(
        { userId: 1, username: 'player001', isVip: true },
        'test-secret',
        { expiresIn: 86400 }
      )
    })

    it('should preserve existing socketId when overwriting Redis session', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(baseCdk)
      mockPrismaCdkCode.updateMany.mockResolvedValue({ count: 1 })
      mockPrismaUser.findUniqueOrThrow.mockResolvedValue({
        id: 1, username: 'player001', isVip: false, vipExpireAt: null,
      })
      mockPrismaUser.update.mockResolvedValue({
        id: 1, username: 'player001', isVip: true, vipExpireAt: new Date(),
      })
      setupTransaction()
      mockRedisClient.get.mockResolvedValue(JSON.stringify({ token: 'old-token', socketId: 'socket-xyz' }))

      await activateCdk(1, 'ABCD-1234-EFGH-5678')

      // 验证 Redis session 保留了 socketId
      const setCall = mockRedisClient.set.mock.calls.find(
        (call: unknown[]) => (call[0] as string) === 'user:1:session'
      )
      expect(setCall).toBeDefined()
      const savedSession = JSON.parse(setCall![1] as string)
      expect(savedSession.socketId).toBe('socket-xyz')
      expect(savedSession.token).toBe('new-jwt-token')
    })
  })

  describe('VIP 累加逻辑', () => {
    it('should accumulate VIP days when user already has active VIP (FR-108)', async () => {
      const futureExpiry = new Date('2026-04-01T00:00:00.000Z')
      mockPrismaCdkCode.findUnique.mockResolvedValue({ ...baseCdk, durationDays: 30 })
      mockPrismaCdkCode.updateMany.mockResolvedValue({ count: 1 })
      mockPrismaUser.findUniqueOrThrow.mockResolvedValue({
        id: 1, username: 'player001', isVip: true, vipExpireAt: futureExpiry,
      })
      const expectedExpire = new Date(futureExpiry.getTime() + 30 * 86400000)
      mockPrismaUser.update.mockResolvedValue({
        id: 1, username: 'player001', isVip: true, vipExpireAt: expectedExpire,
      })
      setupTransaction()

      const result = await activateCdk(1, 'ABCD-1234-EFGH-5678')

      // 验证 update 调用中的 vipExpireAt 是从原到期日累加
      const updateCall = mockPrismaUser.update.mock.calls[0]
      const updateData = updateCall[0].data
      expect(updateData.vipExpireAt.getTime()).toBe(expectedExpire.getTime())
      expect(result.vipExpireAt).toBe(expectedExpire.toISOString())
    })

    it('should calculate from now when VIP has expired', async () => {
      const pastExpiry = new Date('2026-01-01T00:00:00.000Z')
      mockPrismaCdkCode.findUnique.mockResolvedValue({ ...baseCdk, durationDays: 30 })
      mockPrismaCdkCode.updateMany.mockResolvedValue({ count: 1 })
      mockPrismaUser.findUniqueOrThrow.mockResolvedValue({
        id: 1, username: 'player001', isVip: false, vipExpireAt: pastExpiry,
      })

      // Capture the actual new expire date passed to user.update
      mockPrismaUser.update.mockImplementation(async (args: { data: { vipExpireAt: Date } }) => ({
        id: 1, username: 'player001', isVip: true, vipExpireAt: args.data.vipExpireAt,
      }))
      setupTransaction()

      const beforeCall = Date.now()
      const result = await activateCdk(1, 'ABCD-1234-EFGH-5678')
      const afterCall = Date.now()

      // 新到期时间应该从 now() 开始，不是从过去的 vipExpireAt 累加
      const resultExpire = new Date(result.vipExpireAt).getTime()
      const expectedMin = beforeCall + 30 * 86400000
      const expectedMax = afterCall + 30 * 86400000
      expect(resultExpire).toBeGreaterThanOrEqual(expectedMin)
      expect(resultExpire).toBeLessThanOrEqual(expectedMax)
    })

    it('should calculate from now when vipExpireAt is null', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue({ ...baseCdk, durationDays: 1 })
      mockPrismaCdkCode.updateMany.mockResolvedValue({ count: 1 })
      mockPrismaUser.findUniqueOrThrow.mockResolvedValue({
        id: 1, username: 'player001', isVip: false, vipExpireAt: null,
      })
      mockPrismaUser.update.mockImplementation(async (args: { data: { vipExpireAt: Date } }) => ({
        id: 1, username: 'player001', isVip: true, vipExpireAt: args.data.vipExpireAt,
      }))
      setupTransaction()

      const beforeCall = Date.now()
      const result = await activateCdk(1, 'ABCD-1234-EFGH-5678')
      const afterCall = Date.now()

      const resultExpire = new Date(result.vipExpireAt).getTime()
      expect(resultExpire).toBeGreaterThanOrEqual(beforeCall + 1 * 86400000)
      expect(resultExpire).toBeLessThanOrEqual(afterCall + 1 * 86400000)
    })
  })

  describe('CDK 不存在', () => {
    it('should throw CDK_INVALID when CDK not found', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(null)

      try {
        await activateCdk(1, 'NONEXISTENT-CDK')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('CDK_INVALID')
        expect((err as AppError).message).toBe('该卡密不存在或已作废')
      }

      // 验证失败计数器递增
      expect(mockRedisClient.incr).toHaveBeenCalledWith('ratelimit:cdk:1')
    })
  })

  describe('CDK 已使用', () => {
    it('should throw CDK_USED when CDK status is used', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue({ ...baseCdk, status: 'used' })

      try {
        await activateCdk(1, 'ABCD-1234-EFGH-5678')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('CDK_USED')
        expect((err as AppError).message).toBe('该卡密已被使用')
      }

      expect(mockRedisClient.incr).toHaveBeenCalledWith('ratelimit:cdk:1')
    })
  })

  describe('CDK 已作废', () => {
    it('should throw CDK_INVALID when CDK status is revoked', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue({ ...baseCdk, status: 'revoked' })

      try {
        await activateCdk(1, 'ABCD-1234-EFGH-5678')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('CDK_INVALID')
        expect((err as AppError).message).toBe('该卡密不存在或已作废')
      }

      expect(mockRedisClient.incr).toHaveBeenCalledWith('ratelimit:cdk:1')
    })
  })

  describe('频率锁定 (AC-4)', () => {
    it('should throw CDK_LOCKED when user is locked', async () => {
      mockRedisClient.exists.mockResolvedValue(1) // lock key exists

      try {
        await activateCdk(1, 'ABCD-1234-EFGH-5678')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(429)
        expect((err as AppError).error).toBe('CDK_LOCKED')
        expect((err as AppError).message).toBe('激活尝试过于频繁，请 30 分钟后再试')
      }

      // 验证没有查询 DB（锁定时跳过）
      expect(mockPrismaCdkCode.findUnique).not.toHaveBeenCalled()
    })

    it('should set lock key after reaching CDK_MAX_ATTEMPTS failures', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(null) // CDK 不存在
      mockRedisClient.incr.mockResolvedValue(5) // 第 5 次失败

      try {
        await activateCdk(1, 'BAD-CDK')
      } catch {
        // expected
      }

      // 验证设置了锁定 key
      expect(mockRedisClient.set).toHaveBeenCalledWith(
        'ratelimit:cdk:lock:1',
        '1',
        'EX',
        1800 // CDK_LOCK_MINUTES(30) * 60
      )
    })

    it('should set counter TTL on first failure', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(null)
      mockRedisClient.incr.mockResolvedValue(1)

      try {
        await activateCdk(1, 'BAD-CDK')
      } catch {
        // expected
      }

      expect(mockRedisClient.expire).toHaveBeenCalledWith('ratelimit:cdk:1', 3600)
    })

    it('should not set counter TTL on subsequent failures', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(null)
      mockRedisClient.incr.mockResolvedValue(3)

      try {
        await activateCdk(1, 'BAD-CDK')
      } catch {
        // expected
      }

      expect(mockRedisClient.expire).not.toHaveBeenCalled()
    })
  })

  describe('并发激活竞态 (SM 补丁 2)', () => {
    it('should throw CDK_USED when concurrent activation loses optimistic update', async () => {
      mockPrismaCdkCode.findUnique.mockResolvedValue(baseCdk)
      mockPrismaCdkCode.updateMany.mockResolvedValue({ count: 0 }) // 乐观更新失败
      setupTransaction()

      try {
        await activateCdk(1, 'ABCD-1234-EFGH-5678')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('CDK_USED')
      }
    })
  })

  describe('输入校验', () => {
    it('should throw VALIDATION_ERROR when cdkCode is empty', async () => {
      try {
        await activateCdk(1, '')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('VALIDATION_ERROR')
        expect((err as AppError).message).toBe('请输入卡密')
      }
    })

    it('should throw VALIDATION_ERROR when cdkCode is whitespace only', async () => {
      try {
        await activateCdk(1, '   ')
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('VALIDATION_ERROR')
      }
    })
  })
})
