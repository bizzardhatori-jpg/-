import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const { mockPrismaDrugConfig } = vi.hoisted(() => ({
  mockPrismaDrugConfig: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
}))

vi.mock('../config/database.js', () => ({
  prisma: { drugConfig: mockPrismaDrugConfig },
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('../config/env.js', () => ({
  env: {
    JWT_SECRET: 'test-secret',
    DB_HOST: 'localhost',
    DB_PORT: 3306,
    DB_USER: 'root',
    DB_PASSWORD: '',
    DB_NAME: 'test',
    REDIS_HOST: 'localhost',
    REDIS_PORT: 6379,
  },
}))

const { getDictionary, createDrug, updateDrug, listAllDrugs } = await import(
  './drugService.js'
)

describe('drugService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getDictionary', () => {
    it('should return only active drugs sorted by sortOrder', async () => {
      const mockDrugs = [
        { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
        { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
      ]
      mockPrismaDrugConfig.findMany.mockResolvedValue(mockDrugs)

      const result = await getDictionary()

      expect(result).toEqual(mockDrugs)
      expect(mockPrismaDrugConfig.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { key: true, name: true, category: true, sortOrder: true },
      })
    })

    it('should return empty array when no active drugs', async () => {
      mockPrismaDrugConfig.findMany.mockResolvedValue([])

      const result = await getDictionary()

      expect(result).toEqual([])
    })
  })

  describe('createDrug', () => {
    it('should create a new drug when key does not exist', async () => {
      mockPrismaDrugConfig.findUnique.mockResolvedValue(null)
      const input = { key: 'newdrug', name: '新药', category: '恢复', sortOrder: 12 }
      mockPrismaDrugConfig.create.mockResolvedValue({ id: 1, ...input, isActive: true })

      const result = await createDrug(input)

      expect(result).toEqual({ id: 1, ...input, isActive: true })
      expect(mockPrismaDrugConfig.findUnique).toHaveBeenCalledWith({
        where: { key: 'newdrug' },
      })
      expect(mockPrismaDrugConfig.create).toHaveBeenCalledWith({ data: input })
    })

    it('should throw 409 DRUG_KEY_EXISTS when key already exists', async () => {
      mockPrismaDrugConfig.findUnique.mockResolvedValue({ id: 1, key: 'dajin' })

      await expect(
        createDrug({ key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 }),
      ).rejects.toThrow(AppError)

      try {
        await createDrug({ key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 })
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(409)
        expect((err as AppError).error).toBe('DRUG_KEY_EXISTS')
      }
    })
  })

  describe('updateDrug', () => {
    it('should update an existing drug', async () => {
      mockPrismaDrugConfig.findUnique.mockResolvedValue({ id: 1, key: 'dajin' })
      mockPrismaDrugConfig.update.mockResolvedValue({
        id: 1,
        key: 'dajin',
        name: '大金改名',
        category: '恢复',
        sortOrder: 1,
        isActive: true,
      })

      const result = await updateDrug(1, { name: '大金改名' })

      expect(result.name).toBe('大金改名')
      expect(mockPrismaDrugConfig.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { name: '大金改名' },
      })
    })

    it('should throw 404 DRUG_NOT_FOUND when id does not exist', async () => {
      mockPrismaDrugConfig.findUnique.mockResolvedValue(null)

      await expect(updateDrug(999, { name: '不存在' })).rejects.toThrow(AppError)

      try {
        await updateDrug(999, { name: '不存在' })
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(404)
        expect((err as AppError).error).toBe('DRUG_NOT_FOUND')
      }
    })

    it('should support toggling isActive (soft delete)', async () => {
      mockPrismaDrugConfig.findUnique.mockResolvedValue({ id: 1, key: 'dajin', isActive: true })
      mockPrismaDrugConfig.update.mockResolvedValue({ id: 1, isActive: false })

      const result = await updateDrug(1, { isActive: false })

      expect(result.isActive).toBe(false)
      expect(mockPrismaDrugConfig.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { isActive: false },
      })
    })
  })

  describe('listAllDrugs', () => {
    it('should return paginated results including inactive drugs', async () => {
      const mockItems = [
        { id: 1, key: 'dajin', name: '大金', category: '恢复', sortOrder: 1, isActive: true },
        { id: 2, key: 'wuhun', name: '无魂', category: '控制', sortOrder: 5, isActive: false },
      ]
      mockPrismaDrugConfig.findMany.mockResolvedValue(mockItems)
      mockPrismaDrugConfig.count.mockResolvedValue(11)

      const result = await listAllDrugs(1, 20)

      expect(result).toEqual({ items: mockItems, total: 11, page: 1, pageSize: 20 })
      expect(mockPrismaDrugConfig.findMany).toHaveBeenCalledWith({
        orderBy: { sortOrder: 'asc' },
        skip: 0,
        take: 20,
      })
    })

    it('should calculate skip correctly for page 2', async () => {
      mockPrismaDrugConfig.findMany.mockResolvedValue([])
      mockPrismaDrugConfig.count.mockResolvedValue(0)

      await listAllDrugs(2, 10)

      expect(mockPrismaDrugConfig.findMany).toHaveBeenCalledWith({
        orderBy: { sortOrder: 'asc' },
        skip: 10,
        take: 10,
      })
    })
  })
})
