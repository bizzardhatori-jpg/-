import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const { mockPrismaCreateMany, mockPrismaFindMany, mockPrismaCount, mockPrismaFindFirst, mockPrismaUpdateMany } = vi.hoisted(() => ({
  mockPrismaCreateMany: vi.fn().mockResolvedValue({ count: 10 }),
  mockPrismaFindMany: vi.fn().mockResolvedValue([]),
  mockPrismaCount: vi.fn().mockResolvedValue(0),
  mockPrismaFindFirst: vi.fn().mockResolvedValue(null),
  mockPrismaUpdateMany: vi.fn().mockResolvedValue({ count: 0 }),
}))

vi.mock('../config/database.js', () => ({
  prisma: {
    cdkCode: {
      createMany: mockPrismaCreateMany,
      findMany: mockPrismaFindMany,
      count: mockPrismaCount,
      findFirst: mockPrismaFindFirst,
      updateMany: mockPrismaUpdateMany,
    },
  },
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('./adminAuditLogService.js', () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
  AuditAction: { BAN_VIP: 'BAN_VIP', DISSOLVE_ROOM: 'DISSOLVE_ROOM', GENERATE_CDK: 'GENERATE_CDK', REVOKE_CDK_BATCH: 'REVOKE_CDK_BATCH' },
  AuditTargetType: { USER: 'User', ROOM: 'Room', CDK_BATCH: 'CdkBatch' },
}))

vi.mock('../middleware/errorHandler.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/errorHandler.js')>()
  return actual
})

import { generateCdkBatch, generateCdkCode, validateCdkChecksum, listCdkCodes, exportCdkCodes, revokeBatch, generateCsvExport, generateTextExport } from './adminCdkService.js'

describe('adminCdkService', () => {
  const testOperator = { id: 1, username: 'admin' }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('generateCdkCode', () => {
    it('should generate code in CDK-XXXX-XXXX-XXXX format', () => {
      const code = generateCdkCode()
      expect(code).toMatch(/^CDK-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/)
    })

    it('should not contain confusable characters (0/O/1/I/l)', () => {
      for (let i = 0; i < 100; i++) {
        const code = generateCdkCode()
        const raw = code.replace(/^CDK-/, '').replace(/-/g, '')
        expect(raw).not.toMatch(/[0O1Il]/)
      }
    })

    it('should generate unique codes', () => {
      const codes = new Set<string>()
      for (let i = 0; i < 100; i++) {
        codes.add(generateCdkCode())
      }
      expect(codes.size).toBe(100)
    })
  })

  describe('validateCdkChecksum', () => {
    it('should return true for valid generated codes', () => {
      for (let i = 0; i < 50; i++) {
        const code = generateCdkCode()
        expect(validateCdkChecksum(code)).toBe(true)
      }
    })

    it('should return false for tampered codes', () => {
      const code = generateCdkCode()
      // 修改最后一个字符
      const parts = code.split('-')
      const lastGroup = parts[3]
      const tamperedChar = lastGroup[3] === 'A' ? 'B' : 'A'
      parts[3] = lastGroup.slice(0, 3) + tamperedChar
      const tampered = parts.join('-')
      expect(validateCdkChecksum(tampered)).toBe(false)
    })

    it('should return false for invalid length', () => {
      expect(validateCdkChecksum('CDK-ABCD-EFGH')).toBe(false)
    })

    it('should return false for invalid characters', () => {
      expect(validateCdkChecksum('CDK-0000-1111-OOOO')).toBe(false)
    })
  })

  describe('generateCdkBatch', () => {
    it('should generate batch with correct count and format', async () => {
      const result = await generateCdkBatch({ count: 10, durationType: 'day_30' as const }, testOperator)

      expect(result.count).toBe(10)
      expect(result.durationType).toBe('day_30')
      expect(result.batchId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
      expect(result.codes).toHaveLength(10)

      // 验证所有卡密格式
      for (const code of result.codes) {
        expect(code).toMatch(/^CDK-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/)
      }
    })

    it('should generate unique codes within batch', async () => {
      const result = await generateCdkBatch({ count: 10, durationType: 'day_30' as const }, testOperator)
      const unique = new Set(result.codes)
      expect(unique.size).toBe(10)
    })

    it('should validate all generated codes pass checksum', async () => {
      const result = await generateCdkBatch({ count: 10, durationType: 'day_1' as const }, testOperator)
      for (const code of result.codes) {
        expect(validateCdkChecksum(code)).toBe(true)
      }
    })

    it('should call Prisma createMany with correct data', async () => {
      const result = await generateCdkBatch({ count: 5, durationType: 'day_90' as const }, testOperator)

      expect(mockPrismaCreateMany).toHaveBeenCalledTimes(1)
      const callArg = mockPrismaCreateMany.mock.calls[0][0]
      expect(callArg.data).toHaveLength(5)

      for (const row of callArg.data) {
        expect(row.type).toBe('day_90')
        expect(row.durationDays).toBe(90)
        expect(row.batchId).toBe(result.batchId)
        expect(row.status).toBe('unused')
        expect(row.code).toMatch(/^CDK-/)
      }
    })

    it('should map durationType correctly: day_1 → 1', async () => {
      await generateCdkBatch({ count: 1, durationType: 'day_1' as const }, testOperator)
      expect(mockPrismaCreateMany.mock.calls[0][0].data[0].durationDays).toBe(1)
    })

    it('should map durationType correctly: day_30 → 30', async () => {
      await generateCdkBatch({ count: 1, durationType: 'day_30' as const }, testOperator)
      expect(mockPrismaCreateMany.mock.calls[0][0].data[0].durationDays).toBe(30)
    })

    it('should map durationType correctly: day_90 → 90', async () => {
      await generateCdkBatch({ count: 1, durationType: 'day_90' as const }, testOperator)
      expect(mockPrismaCreateMany.mock.calls[0][0].data[0].durationDays).toBe(90)
    })

    describe('input validation', () => {
      it('should throw VALIDATION_ERROR when count is 0', async () => {
        try {
          await generateCdkBatch({ count: 0, durationType: 'day_30' as const }, testOperator)
          expect.fail('Should have thrown')
        } catch (err) {
          expect(err).toBeInstanceOf(AppError)
          expect((err as AppError).code).toBe(400)
          expect((err as AppError).error).toBe('VALIDATION_ERROR')
        }
      })

      it('should throw VALIDATION_ERROR when count exceeds 500', async () => {
        try {
          await generateCdkBatch({ count: 501, durationType: 'day_30' as const }, testOperator)
          expect.fail('Should have thrown')
        } catch (err) {
          expect(err).toBeInstanceOf(AppError)
          expect((err as AppError).code).toBe(400)
          expect((err as AppError).error).toBe('VALIDATION_ERROR')
        }
      })

      it('should throw VALIDATION_ERROR when count is negative', async () => {
        try {
          await generateCdkBatch({ count: -1, durationType: 'day_30' as const }, testOperator)
          expect.fail('Should have thrown')
        } catch (err) {
          expect(err).toBeInstanceOf(AppError)
          expect((err as AppError).code).toBe(400)
        }
      })

      it('should throw VALIDATION_ERROR for invalid durationType', async () => {
        try {
          await generateCdkBatch({ count: 10, durationType: 'day_999' as never }, testOperator)
          expect.fail('Should have thrown')
        } catch (err) {
          expect(err).toBeInstanceOf(AppError)
          expect((err as AppError).code).toBe(400)
          expect((err as AppError).error).toBe('VALIDATION_ERROR')
          expect((err as AppError).message).toBe('无效的时长类型')
        }
      })
    })
  })

  // ============================================================
  // Story 7.3: listCdkCodes / exportCdkCodes / revokeBatch / CSV/TXT
  // ============================================================

  describe('listCdkCodes', () => {
    it('should return paginated items and total', async () => {
      const mockItems = [
        {
          id: 1, code: 'CDK-ABCD-EFGH-JKLM', status: 'unused', type: 'day_30',
          durationDays: 30, batchId: 'batch-1', activatedBy: null, activatedAt: null,
          createdAt: new Date('2026-03-20T10:00:00Z'), user: null,
        },
      ]
      mockPrismaFindMany.mockResolvedValue(mockItems)
      mockPrismaCount.mockResolvedValue(1)

      const result = await listCdkCodes({ page: 1, pageSize: 20 })

      expect(result.items).toHaveLength(1)
      expect(result.total).toBe(1)
      expect(result.page).toBe(1)
      expect(result.pageSize).toBe(20)
      expect(result.items[0].expireAt).toBeNull()
      expect(result.items[0].activatedUsername).toBeNull()
    })

    it('should filter by status', async () => {
      mockPrismaFindMany.mockResolvedValue([])
      mockPrismaCount.mockResolvedValue(0)

      await listCdkCodes({ page: 1, pageSize: 20, status: 'unused' })

      expect(mockPrismaFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'unused' } })
      )
    })

    it('should filter by batchId (exact match)', async () => {
      mockPrismaFindMany.mockResolvedValue([])
      mockPrismaCount.mockResolvedValue(0)

      await listCdkCodes({ page: 1, pageSize: 20, batchId: 'batch-1' })

      expect(mockPrismaFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { batchId: 'batch-1' } })
      )
    })

    it('should filter by code (contains match)', async () => {
      mockPrismaFindMany.mockResolvedValue([])
      mockPrismaCount.mockResolvedValue(0)

      await listCdkCodes({ page: 1, pageSize: 20, code: 'ABCD' })

      expect(mockPrismaFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { code: { contains: 'ABCD' } } })
      )
    })

    it('should compute expireAt for activated CDKs', async () => {
      const activatedAt = new Date('2026-03-01T00:00:00Z')
      mockPrismaFindMany.mockResolvedValue([{
        id: 1, code: 'CDK-ABCD-EFGH-JKLM', status: 'used', type: 'day_30',
        durationDays: 30, batchId: 'batch-1', activatedBy: 1, activatedAt,
        createdAt: new Date('2026-02-01T00:00:00Z'), user: { username: 'testuser' },
      }])
      mockPrismaCount.mockResolvedValue(1)

      const result = await listCdkCodes({ page: 1, pageSize: 20 })

      expect(result.items[0].expireAt).toBe(new Date(activatedAt.getTime() + 30 * 86400000).toISOString())
      expect(result.items[0].activatedUsername).toBe('testuser')
    })
  })

  describe('revokeBatch', () => {
    it('should revoke unused CDKs and return count', async () => {
      mockPrismaFindFirst.mockResolvedValue({ id: 1, batchId: 'batch-1' })
      mockPrismaUpdateMany.mockResolvedValue({ count: 5 })

      const result = await revokeBatch('batch-1', testOperator)

      expect(result.batchId).toBe('batch-1')
      expect(result.revokedCount).toBe(5)
      expect(mockPrismaUpdateMany).toHaveBeenCalledWith({
        where: { batchId: 'batch-1', status: 'unused' },
        data: { status: 'revoked' },
      })
    })

    it('should throw 400 when batchId is empty', async () => {
      try {
        await revokeBatch('', testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
      }
    })

    it('should throw 400 when batchId does not exist', async () => {
      mockPrismaFindFirst.mockResolvedValue(null)

      try {
        await revokeBatch('non-existent', testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).message).toBe('批次号不存在')
      }
    })
  })

  describe('exportCdkCodes', () => {
    it('should return all matching records without pagination', async () => {
      const mockItems = [
        {
          id: 1, code: 'CDK-ABCD-EFGH-JKLM', status: 'unused', type: 'day_30',
          durationDays: 30, batchId: 'batch-1', activatedBy: null, activatedAt: null,
          createdAt: new Date('2026-03-20T10:00:00Z'), user: null,
        },
      ]
      mockPrismaCount.mockResolvedValue(1)
      mockPrismaFindMany.mockResolvedValue(mockItems)

      const result = await exportCdkCodes({})

      expect(result).toHaveLength(1)
      expect(mockPrismaFindMany).toHaveBeenCalledWith(
        expect.not.objectContaining({ skip: expect.anything(), take: expect.anything() })
      )
    })

    it('should throw 400 when data exceeds EXPORT_MAX_ROWS', async () => {
      mockPrismaCount.mockResolvedValue(10001)

      try {
        await exportCdkCodes({})
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).message).toContain('10000')
      }
    })
  })

  describe('generateCsvExport', () => {
    const sampleRecords = [
      {
        id: 1, code: 'CDK-ABCD-EFGH-JKLM', status: 'unused', type: 'day_30',
        durationDays: 30, batchId: 'batch-1', activatedBy: null, activatedAt: null,
        expireAt: null, createdAt: '2026-03-20T10:00:00.000Z', activatedUsername: null,
      },
    ]

    it('should start with BOM header and contain Chinese column names', () => {
      const csv = generateCsvExport(sampleRecords)
      expect(csv.startsWith('\uFEFF')).toBe(true)
      expect(csv).toContain('卡密码,状态,时长类型,批次号,激活账号,激活时间,到期时间,创建时间')
    })

    it('should escape fields with commas and quotes', () => {
      const records = [{
        ...sampleRecords[0],
        activatedUsername: 'user,with"quotes',
      }]
      const csv = generateCsvExport(records)
      expect(csv).toContain('"user,with""quotes"')
    })

    it('should sanitize CSV injection characters (= + - @)', () => {
      const records = [{
        ...sampleRecords[0],
        activatedUsername: '=cmd|calc',
      }]
      const csv = generateCsvExport(records)
      expect(csv).toContain('\t=cmd|calc')
    })

    it('should format times as local timezone YYYY-MM-DD HH:mm:ss', () => {
      const records = [{
        ...sampleRecords[0],
        activatedAt: '2026-03-20T10:00:00.000Z',
        expireAt: '2026-04-19T10:00:00.000Z',
      }]
      const csv = generateCsvExport(records)
      // 本地时区输出，不应该包含 T 和 Z
      expect(csv).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
    })
  })

  describe('generateTextExport', () => {
    it('should output one code per line', () => {
      const records = [
        { id: 1, code: 'CDK-AAAA-BBBB-CCCC', status: 'unused', type: 'day_30', durationDays: 30, batchId: 'b1', activatedBy: null, activatedAt: null, expireAt: null, createdAt: '2026-03-20T10:00:00Z', activatedUsername: null },
        { id: 2, code: 'CDK-DDDD-EEEE-FFFF', status: 'unused', type: 'day_30', durationDays: 30, batchId: 'b1', activatedBy: null, activatedAt: null, expireAt: null, createdAt: '2026-03-20T10:00:00Z', activatedUsername: null },
      ]
      const txt = generateTextExport(records)
      expect(txt).toBe('CDK-AAAA-BBBB-CCCC\nCDK-DDDD-EEEE-FFFF')
    })
  })
})
