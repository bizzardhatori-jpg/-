import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const {
  mockPrismaUserFindMany,
  mockPrismaUserCount,
  mockPrismaUserFindUnique,
  mockPrismaUserUpdate,
  mockRedisGet,
  mockRedisDel,
  mockGetIO,
} = vi.hoisted(() => ({
  mockPrismaUserFindMany: vi.fn().mockResolvedValue([]),
  mockPrismaUserCount: vi.fn().mockResolvedValue(0),
  mockPrismaUserFindUnique: vi.fn().mockResolvedValue(null),
  mockPrismaUserUpdate: vi.fn().mockResolvedValue({}),
  mockRedisGet: vi.fn().mockResolvedValue(null),
  mockRedisDel: vi.fn().mockResolvedValue(0),
  mockGetIO: vi.fn(),
}))

vi.mock('../config/database.js', () => ({
  prisma: {
    user: {
      findMany: mockPrismaUserFindMany,
      count: mockPrismaUserCount,
      findUnique: mockPrismaUserFindUnique,
      update: mockPrismaUserUpdate,
    },
  },
}))

vi.mock('../config/redis.js', () => ({
  redisClient: {
    get: mockRedisGet,
    del: mockRedisDel,
  },
}))

vi.mock('../config/socketInstance.js', () => ({
  getIO: (...args: unknown[]) => mockGetIO(...args),
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('./adminAuditLogService.js', () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
  AuditAction: { BAN_VIP: 'BAN_VIP', DISSOLVE_ROOM: 'DISSOLVE_ROOM', GENERATE_CDK: 'GENERATE_CDK', REVOKE_CDK_BATCH: 'REVOKE_CDK_BATCH' },
  AuditTargetType: { USER: 'User', ROOM: 'Room', CDK_BATCH: 'CdkBatch' },
}))

import { listUsers, banVip } from './adminUserService.js'

describe('adminUserService', () => {
  const testOperator = { id: 1, username: 'admin' }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('listUsers', () => {
    it('should return paginated items and total', async () => {
      const mockItems = [
        {
          id: 1,
          username: 'user1',
          isVip: true,
          vipExpireAt: new Date('2026-05-01T00:00:00.000Z'),
          lastLoginAt: new Date('2026-03-20T10:00:00.000Z'),
          createdAt: new Date('2026-03-01T00:00:00.000Z'),
        },
      ]
      mockPrismaUserFindMany.mockResolvedValue(mockItems)
      mockPrismaUserCount.mockResolvedValue(1)

      const result = await listUsers({ page: 1, pageSize: 20 })

      expect(result.items).toHaveLength(1)
      expect(result.total).toBe(1)
      expect(result.page).toBe(1)
      expect(result.pageSize).toBe(20)
      expect(result.items[0]).toEqual({
        id: 1,
        username: 'user1',
        isVip: true,
        vipExpireAt: '2026-05-01T00:00:00.000Z',
        lastLoginAt: '2026-03-20T10:00:00.000Z',
        createdAt: '2026-03-01T00:00:00.000Z',
      })
    })

    it('should filter by username with contains', async () => {
      mockPrismaUserFindMany.mockResolvedValue([])
      mockPrismaUserCount.mockResolvedValue(0)

      await listUsers({ page: 1, pageSize: 20, username: 'test' })

      expect(mockPrismaUserFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { username: { contains: 'test' } },
        })
      )
    })

    it('should not include passwordHash in select', async () => {
      mockPrismaUserFindMany.mockResolvedValue([])
      mockPrismaUserCount.mockResolvedValue(0)

      await listUsers({ page: 1, pageSize: 20 })

      const selectArg = mockPrismaUserFindMany.mock.calls[0][0].select
      expect(selectArg.passwordHash).toBeUndefined()
      expect(selectArg.id).toBe(true)
      expect(selectArg.username).toBe(true)
    })

    it('should handle null vipExpireAt and lastLoginAt', async () => {
      const mockItems = [
        {
          id: 2,
          username: 'user2',
          isVip: false,
          vipExpireAt: null,
          lastLoginAt: null,
          createdAt: new Date('2026-03-01T00:00:00.000Z'),
        },
      ]
      mockPrismaUserFindMany.mockResolvedValue(mockItems)
      mockPrismaUserCount.mockResolvedValue(1)

      const result = await listUsers({ page: 1, pageSize: 20 })

      expect(result.items[0].vipExpireAt).toBeNull()
      expect(result.items[0].lastLoginAt).toBeNull()
    })
  })

  describe('banVip', () => {
    const mockUser = {
      id: 1,
      username: 'player001',
      isVip: true,
      vipExpireAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    it('should set isVip=false and vipExpireAt=null', async () => {
      mockPrismaUserFindUnique.mockResolvedValue(mockUser)
      mockPrismaUserUpdate.mockResolvedValue({ ...mockUser, isVip: false, vipExpireAt: null })
      mockRedisGet.mockResolvedValue(null)

      const result = await banVip(1, testOperator)

      expect(result).toEqual({ userId: 1, username: 'player001' })
      expect(mockPrismaUserUpdate).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { isVip: false, vipExpireAt: null },
      })
    })

    it('should delete Redis session and prefs keys', async () => {
      mockPrismaUserFindUnique.mockResolvedValue(mockUser)
      mockPrismaUserUpdate.mockResolvedValue(mockUser)
      mockRedisGet.mockResolvedValue(null)

      await banVip(1, testOperator)

      expect(mockRedisDel).toHaveBeenCalledWith('user:1:session', 'user:1:prefs')
    })

    it('should send FORCE_LOGOUT and disconnect when user has active socket', async () => {
      const mockEmit = vi.fn()
      const mockDisconnectSockets = vi.fn()
      mockGetIO.mockReturnValue({
        to: vi.fn(() => ({ emit: mockEmit })),
        in: vi.fn(() => ({ disconnectSockets: mockDisconnectSockets })),
      })

      mockPrismaUserFindUnique.mockResolvedValue(mockUser)
      mockPrismaUserUpdate.mockResolvedValue(mockUser)
      mockRedisGet.mockResolvedValue(JSON.stringify({ token: 'old-token', socketId: 'socket-123' }))

      await banVip(1, testOperator)

      expect(mockGetIO).toHaveBeenCalled()
      expect(mockEmit).toHaveBeenCalledWith('auth:force-logout', {
        message: '您的 VIP 已被管理员封停，请重新登录',
      })
      expect(mockDisconnectSockets).toHaveBeenCalledWith(true)
    })

    it('should not call socket operations when user has no active socket', async () => {
      mockPrismaUserFindUnique.mockResolvedValue(mockUser)
      mockPrismaUserUpdate.mockResolvedValue(mockUser)
      mockRedisGet.mockResolvedValue(JSON.stringify({ token: 'token', socketId: null }))

      await banVip(1, testOperator)

      expect(mockGetIO).not.toHaveBeenCalled()
      expect(mockRedisDel).toHaveBeenCalledWith('user:1:session', 'user:1:prefs')
    })

    it('should not error when no Redis session exists', async () => {
      mockPrismaUserFindUnique.mockResolvedValue(mockUser)
      mockPrismaUserUpdate.mockResolvedValue(mockUser)
      mockRedisGet.mockResolvedValue(null)

      await expect(banVip(1, testOperator)).resolves.toEqual({ userId: 1, username: 'player001' })
      expect(mockGetIO).not.toHaveBeenCalled()
    })

    it('should throw 400 when userId does not exist', async () => {
      mockPrismaUserFindUnique.mockResolvedValue(null)

      try {
        await banVip(999, testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('VALIDATION_ERROR')
      }
    })

    it('should throw 400 when userId is invalid (NaN)', async () => {
      try {
        await banVip(NaN, testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('VALIDATION_ERROR')
      }
    })

    it('should throw 400 when userId is 0', async () => {
      try {
        await banVip(0, testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
      }
    })
  })
})
