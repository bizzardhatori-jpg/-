import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockAuditLogCreate, mockAuditLogFindMany, mockAuditLogCount } = vi.hoisted(() => ({
  mockAuditLogCreate: vi.fn().mockResolvedValue({ id: 1 }),
  mockAuditLogFindMany: vi.fn().mockResolvedValue([]),
  mockAuditLogCount: vi.fn().mockResolvedValue(0),
}))

const { mockLoggerError } = vi.hoisted(() => ({
  mockLoggerError: vi.fn(),
}))

vi.mock('../config/database.js', () => ({
  prisma: {
    auditLog: {
      create: mockAuditLogCreate,
      findMany: mockAuditLogFindMany,
      count: mockAuditLogCount,
    },
  },
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: mockLoggerError, debug: vi.fn() },
}))

import { writeAuditLog, listAuditLogs, AuditAction, AuditTargetType } from './adminAuditLogService.js'

describe('adminAuditLogService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('writeAuditLog', () => {
    const baseParams = {
      operatorId: 1,
      operatorName: 'admin',
      action: AuditAction.BAN_VIP,
      targetType: AuditTargetType.USER,
      targetId: '42',
    } as const

    it('should call prisma.auditLog.create with correct params', async () => {
      await writeAuditLog({ ...baseParams, detail: { username: 'testuser' } })

      expect(mockAuditLogCreate).toHaveBeenCalledWith({
        data: {
          operatorId: 1,
          operatorName: 'admin',
          action: 'BAN_VIP',
          targetType: 'User',
          targetId: '42',
          detail: JSON.stringify({ username: 'testuser' }),
        },
      })
    })

    it('should pass null when detail is undefined', async () => {
      await writeAuditLog(baseParams)

      expect(mockAuditLogCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ detail: null }),
      })
    })

    it('should not throw when prisma create fails', async () => {
      mockAuditLogCreate.mockRejectedValueOnce(new Error('DB error'))

      await expect(writeAuditLog(baseParams)).resolves.toBeUndefined()
      expect(mockLoggerError).toHaveBeenCalledWith('Failed to write audit log', expect.objectContaining({
        error: 'DB error',
      }))
    })
  })

  describe('listAuditLogs', () => {
    it('should return paginated data', async () => {
      const mockItems = [{
        id: 1,
        operatorId: 1,
        operatorName: 'admin',
        action: 'BAN_VIP',
        targetType: 'User',
        targetId: '42',
        detail: '{"username":"testuser"}',
        createdAt: new Date('2026-03-20T10:00:00Z'),
      }]
      mockAuditLogFindMany.mockResolvedValue(mockItems)
      mockAuditLogCount.mockResolvedValue(1)

      const result = await listAuditLogs({ page: 1, pageSize: 20 })

      expect(result.items).toHaveLength(1)
      expect(result.total).toBe(1)
      expect(result.page).toBe(1)
      expect(result.pageSize).toBe(20)
    })

    it('should filter by action', async () => {
      mockAuditLogFindMany.mockResolvedValue([])
      mockAuditLogCount.mockResolvedValue(0)

      await listAuditLogs({ page: 1, pageSize: 20, action: 'BAN_VIP' })

      expect(mockAuditLogFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ action: 'BAN_VIP' }) })
      )
    })

    it('should filter by operatorName using contains', async () => {
      mockAuditLogFindMany.mockResolvedValue([])
      mockAuditLogCount.mockResolvedValue(0)

      await listAuditLogs({ page: 1, pageSize: 20, operatorName: 'adm' })

      expect(mockAuditLogFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ operatorName: { contains: 'adm' } }),
        })
      )
    })

    it('should filter by date range', async () => {
      mockAuditLogFindMany.mockResolvedValue([])
      mockAuditLogCount.mockResolvedValue(0)

      await listAuditLogs({
        page: 1,
        pageSize: 20,
        startDate: '2026-03-01T00:00:00',
        endDate: '2026-03-31T23:59:59',
      })

      expect(mockAuditLogFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            createdAt: {
              gte: new Date('2026-03-01T00:00:00'),
              lte: new Date('2026-03-31T23:59:59'),
            },
          }),
        })
      )
    })

    it('should parse detail JSON correctly', async () => {
      mockAuditLogFindMany.mockResolvedValue([{
        id: 1,
        operatorId: 1,
        operatorName: 'admin',
        action: 'GENERATE_CDK',
        targetType: 'CdkBatch',
        targetId: 'batch-1',
        detail: '{"count":10,"durationType":"day_30"}',
        createdAt: new Date('2026-03-20T10:00:00Z'),
      }])
      mockAuditLogCount.mockResolvedValue(1)

      const result = await listAuditLogs({ page: 1, pageSize: 20 })

      expect(result.items[0].detail).toEqual({ count: 10, durationType: 'day_30' })
    })

    it('should return null detail when JSON parse fails', async () => {
      mockAuditLogFindMany.mockResolvedValue([{
        id: 1,
        operatorId: 1,
        operatorName: 'admin',
        action: 'BAN_VIP',
        targetType: 'User',
        targetId: '42',
        detail: 'invalid-json',
        createdAt: new Date('2026-03-20T10:00:00Z'),
      }])
      mockAuditLogCount.mockResolvedValue(1)

      const result = await listAuditLogs({ page: 1, pageSize: 20 })

      expect(result.items[0].detail).toBeNull()
    })

    it('should return null detail when detail field is null', async () => {
      mockAuditLogFindMany.mockResolvedValue([{
        id: 1,
        operatorId: 1,
        operatorName: 'admin',
        action: 'BAN_VIP',
        targetType: 'User',
        targetId: '42',
        detail: null,
        createdAt: new Date('2026-03-20T10:00:00Z'),
      }])
      mockAuditLogCount.mockResolvedValue(1)

      const result = await listAuditLogs({ page: 1, pageSize: 20 })

      expect(result.items[0].detail).toBeNull()
    })

    it('should order by createdAt desc', async () => {
      mockAuditLogFindMany.mockResolvedValue([])
      mockAuditLogCount.mockResolvedValue(0)

      await listAuditLogs({ page: 1, pageSize: 20 })

      expect(mockAuditLogFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'desc' } })
      )
    })
  })
})
