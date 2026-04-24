import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../../middleware/errorHandler.js'

const { mockGenerateCdkBatch, mockAdminAuthMiddleware, mockListCdkCodes, mockExportCdkCodes, mockRevokeBatch, mockGenerateCsvExport, mockGenerateTextExport } = vi.hoisted(() => ({
  mockGenerateCdkBatch: vi.fn(),
  mockAdminAuthMiddleware: vi.fn(),
  mockListCdkCodes: vi.fn(),
  mockExportCdkCodes: vi.fn(),
  mockRevokeBatch: vi.fn(),
  mockGenerateCsvExport: vi.fn(),
  mockGenerateTextExport: vi.fn(),
}))

vi.mock('../../services/adminCdkService.js', () => ({
  generateCdkBatch: (...args: unknown[]) => mockGenerateCdkBatch(...args),
  listCdkCodes: (...args: unknown[]) => mockListCdkCodes(...args),
  exportCdkCodes: (...args: unknown[]) => mockExportCdkCodes(...args),
  revokeBatch: (...args: unknown[]) => mockRevokeBatch(...args),
  generateCsvExport: (...args: unknown[]) => mockGenerateCsvExport(...args),
  generateTextExport: (...args: unknown[]) => mockGenerateTextExport(...args),
}))

vi.mock('../../middleware/adminAuthMiddleware.js', () => ({
  adminAuthMiddleware: (...args: unknown[]) => mockAdminAuthMiddleware(...args),
}))

vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET' | 'POST' | 'PUT',
  body?: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown>; rawBody: string; headers: http.IncomingHttpHeaders }> {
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
        let parsed: Record<string, unknown> = {}
        try { parsed = JSON.parse(data) } catch { /* non-JSON response */ }
        resolve({ status: res.statusCode || 0, body: parsed, rawBody: data, headers: res.headers })
      })
    })
    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

describe('admin cdkCodes routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    // 默认 adminAuthMiddleware 放行
    mockAdminAuthMiddleware.mockImplementation((req: { admin?: unknown }, _res: unknown, next: () => void) => {
      req.admin = { adminId: 1, username: 'admin' }
      next()
    })

    const cdkModule = await import('./cdkCodes.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/cdk-codes', cdkModule.default)
    app.use(errorHandler)

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address()
        if (addr && typeof addr === 'object') {
          baseUrl = `http://localhost:${addr.port}`
        }
        resolve()
      })
    })
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  describe('POST /api/admin/cdk-codes/generate', () => {
    it('should return 200 with generated CDK batch', async () => {
      const mockResult = {
        batchId: 'test-batch-uuid',
        count: 10,
        durationType: 'day_30',
        codes: ['CDK-ABCD-EFGH-JKLM'],
      }
      mockGenerateCdkBatch.mockResolvedValue(mockResult)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/generate`,
        'POST',
        { count: 10, durationType: 'day_30' },
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: mockResult })
      expect(mockGenerateCdkBatch).toHaveBeenCalledWith({ count: 10, durationType: 'day_30' }, { id: 1, username: 'admin' })
    })

    it('should return 401 when no admin token provided', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/generate`,
        'POST',
        { count: 10, durationType: 'day_30' },
      )

      expect(status).toBe(401)
      expect(body.error).toBe('NOT_ADMIN')
    })

    it('should return 400 on validation error from service', async () => {
      mockGenerateCdkBatch.mockRejectedValue(
        new AppError(400, 'VALIDATION_ERROR', '生成数量需在 1-500 之间')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/generate`,
        'POST',
        { count: 0, durationType: 'day_30' },
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(400)
      expect(body.error).toBe('VALIDATION_ERROR')
      expect(body.message).toBe('生成数量需在 1-500 之间')
    })
  })

  // ============================================================
  // Story 7.3: GET / (list), GET /export, PUT /revoke-batch
  // ============================================================

  describe('GET /api/admin/cdk-codes', () => {
    it('should return 200 with paginated results', async () => {
      const mockResult = { items: [], total: 0, page: 1, pageSize: 20 }
      mockListCdkCodes.mockResolvedValue(mockResult)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes?page=1&pageSize=20`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: mockResult })
    })

    it('should pass status filter to service', async () => {
      mockListCdkCodes.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 })

      await httpRequest(
        `${baseUrl}/api/admin/cdk-codes?status=unused`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(mockListCdkCodes).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'unused' })
      )
    })

    it('should clamp page and pageSize to valid ranges', async () => {
      mockListCdkCodes.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 })

      await httpRequest(
        `${baseUrl}/api/admin/cdk-codes?page=-1&pageSize=999`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(mockListCdkCodes).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, pageSize: 100 })
      )
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes`,
        'GET',
      )

      expect(status).toBe(401)
    })
  })

  describe('GET /api/admin/cdk-codes/export', () => {
    it('should return CSV with correct Content-Type', async () => {
      mockExportCdkCodes.mockResolvedValue([])
      mockGenerateCsvExport.mockReturnValue('\uFEFF卡密码,状态\n')

      const { status, headers } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/export?format=csv`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(headers['content-type']).toContain('text/csv')
      expect(headers['content-disposition']).toContain('cdk-export-')
      expect(headers['content-disposition']).toContain('.csv')
    })

    it('should return TXT with correct Content-Type', async () => {
      mockExportCdkCodes.mockResolvedValue([])
      mockGenerateTextExport.mockReturnValue('CDK-AAAA-BBBB-CCCC\n')

      const { status, headers } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/export?format=txt`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(headers['content-type']).toContain('text/plain')
      expect(headers['content-disposition']).toContain('.txt')
    })

    it('should return 400 when export exceeds limit', async () => {
      mockExportCdkCodes.mockRejectedValue(
        new AppError(400, 'VALIDATION_ERROR', '导出数据量超过上限')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/export`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(400)
      expect(body.error).toBe('VALIDATION_ERROR')
    })
  })

  describe('PUT /api/admin/cdk-codes/revoke-batch', () => {
    it('should return 200 with revokedCount', async () => {
      mockRevokeBatch.mockResolvedValue({ batchId: 'batch-1', revokedCount: 5 })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/revoke-batch`,
        'PUT',
        { batchId: 'batch-1' },
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: { batchId: 'batch-1', revokedCount: 5 } })
    })

    it('should return 400 when batchId is empty', async () => {
      mockRevokeBatch.mockRejectedValue(
        new AppError(400, 'VALIDATION_ERROR', '批次号不能为空')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/revoke-batch`,
        'PUT',
        { batchId: '' },
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(400)
      expect(body.error).toBe('VALIDATION_ERROR')
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/cdk-codes/revoke-batch`,
        'PUT',
        { batchId: 'batch-1' },
      )

      expect(status).toBe(401)
    })
  })
})
