import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../../middleware/errorHandler.js'

const { mockListAuditLogs, mockAdminAuthMiddleware } = vi.hoisted(() => ({
  mockListAuditLogs: vi.fn(),
  mockAdminAuthMiddleware: vi.fn(),
}))

vi.mock('../../services/adminAuditLogService.js', () => ({
  listAuditLogs: (...args: unknown[]) => mockListAuditLogs(...args),
}))

vi.mock('../../middleware/adminAuthMiddleware.js', () => ({
  adminAuthMiddleware: (...args: unknown[]) => mockAdminAuthMiddleware(...args),
}))

vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET',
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
        let parsed: Record<string, unknown> = {}
        try { parsed = JSON.parse(data) } catch { /* non-JSON */ }
        resolve({ status: res.statusCode || 0, body: parsed })
      })
    })
    req.on('error', reject)
    req.end()
  })
}

describe('admin auditLogs routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    mockAdminAuthMiddleware.mockImplementation((req: { admin?: unknown }, _res: unknown, next: () => void) => {
      req.admin = { adminId: 1, username: 'admin' }
      next()
    })

    const auditLogsModule = await import('./auditLogs.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/audit-logs', auditLogsModule.default)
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

  describe('GET /api/admin/audit-logs', () => {
    it('should return 200 with paginated audit logs', async () => {
      const mockData = {
        items: [{ id: 1, operatorName: 'admin', action: 'BAN_VIP', targetType: 'User', targetId: '42', detail: null, createdAt: '2026-03-20T10:00:00.000Z' }],
        total: 1,
        page: 1,
        pageSize: 20,
      }
      mockListAuditLogs.mockResolvedValue(mockData)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/audit-logs`,
        'GET',
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: mockData })
    })

    it('should pass filter params to service', async () => {
      mockListAuditLogs.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 })

      await httpRequest(
        `${baseUrl}/api/admin/audit-logs?action=BAN_VIP&operatorName=admin&startDate=2026-03-01&endDate=2026-03-31`,
        'GET',
        { Authorization: 'Bearer admin-token' },
      )

      expect(mockListAuditLogs).toHaveBeenCalledWith({
        page: 1,
        pageSize: 20,
        action: 'BAN_VIP',
        operatorName: 'admin',
        startDate: '2026-03-01',
        endDate: '2026-03-31',
      })
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/audit-logs`,
        'GET',
      )

      expect(status).toBe(401)
    })
  })
})
