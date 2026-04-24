import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { errorHandler } from '../../middleware/errorHandler.js'

const { mockListAllDrugs, mockCreateDrug, mockUpdateDrug, mockAdminAuthMiddleware, mockRedisClient } =
  vi.hoisted(() => ({
    mockListAllDrugs: vi.fn(),
    mockCreateDrug: vi.fn(),
    mockUpdateDrug: vi.fn(),
    mockAdminAuthMiddleware: vi.fn(),
    mockRedisClient: {
      get: vi.fn(),
      set: vi.fn(),
      setex: vi.fn(),
      del: vi.fn(),
    },
  }))

vi.mock('../../services/drugService.js', () => ({
  listAllDrugs: (...args: unknown[]) => mockListAllDrugs(...args),
  createDrug: (...args: unknown[]) => mockCreateDrug(...args),
  updateDrug: (...args: unknown[]) => mockUpdateDrug(...args),
}))

vi.mock('../../middleware/adminAuthMiddleware.js', () => ({
  adminAuthMiddleware: (...args: unknown[]) => mockAdminAuthMiddleware(...args),
}))

vi.mock('../../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET' | 'POST' | 'PUT',
  body?: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const options: http.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
    }

    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body: JSON.parse(data) })
      })
    })
    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

describe('admin/drugs routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()
    // adminAuthMiddleware 默认通过
    mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: () => void) =>
      next(),
    )

    const adminDrugsModule = await import('./drugs.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/drugs', adminDrugsModule.default)
    app.use(errorHandler)

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address()
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`
        }
        resolve()
      })
    })
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  describe('GET /api/admin/drugs', () => {
    it('should return paginated drug list', async () => {
      const mockResult = {
        items: [{ id: 1, key: 'dajin', name: '大金', category: '恢复', sortOrder: 1, isActive: true }],
        total: 1,
        page: 1,
        pageSize: 20,
      }
      mockListAllDrugs.mockResolvedValue(mockResult)

      const res = await httpRequest(`${baseUrl}/api/admin/drugs?page=1&pageSize=20`, 'GET')

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ code: 200, data: mockResult })
    })
  })

  describe('POST /api/admin/drugs', () => {
    it('should create a drug and invalidate cache', async () => {
      const newDrug = { id: 12, key: 'test', name: '测试', category: '恢复', sortOrder: 12, isActive: true }
      mockCreateDrug.mockResolvedValue(newDrug)

      const res = await httpRequest(`${baseUrl}/api/admin/drugs`, 'POST', {
        key: 'test',
        name: '测试',
        category: '恢复',
        sortOrder: 12,
      })

      expect(res.status).toBe(201)
      expect(res.body).toEqual({ code: 200, data: newDrug })
      expect(mockCreateDrug).toHaveBeenCalledWith({
        key: 'test',
        name: '测试',
        category: '恢复',
        sortOrder: 12,
      })
      // 验证缓存失效
      expect(mockRedisClient.del).toHaveBeenCalledWith('cache:drug_dictionary')
    })
  })

  describe('PUT /api/admin/drugs/:id', () => {
    it('should update a drug and invalidate cache', async () => {
      const updated = { id: 1, key: 'dajin', name: '大金改', category: '恢复', sortOrder: 1, isActive: true }
      mockUpdateDrug.mockResolvedValue(updated)

      const res = await httpRequest(`${baseUrl}/api/admin/drugs/1`, 'PUT', {
        name: '大金改',
      })

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ code: 200, data: updated })
      expect(mockUpdateDrug).toHaveBeenCalledWith(1, {
        name: '大金改',
        category: undefined,
        sortOrder: undefined,
        isActive: undefined,
      })
      // 验证缓存失效
      expect(mockRedisClient.del).toHaveBeenCalledWith('cache:drug_dictionary')
    })
  })
})
