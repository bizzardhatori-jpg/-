import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../../middleware/errorHandler.js'

const { mockGetRealtimeStats, mockGetDashboardStats, mockAdminAuthMiddleware } = vi.hoisted(() => ({
  mockGetRealtimeStats: vi.fn(),
  mockGetDashboardStats: vi.fn(),
  mockAdminAuthMiddleware: vi.fn(),
}))

vi.mock('../../services/adminDashboardService.js', () => ({
  getRealtimeStats: (...args: unknown[]) => mockGetRealtimeStats(...args),
  getDashboardStats: (...args: unknown[]) => mockGetDashboardStats(...args),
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

describe('admin dashboard routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    mockAdminAuthMiddleware.mockImplementation((req: { admin?: unknown }, _res: unknown, next: () => void) => {
      req.admin = { adminId: 1, username: 'admin' }
      next()
    })

    const dashboardModule = await import('./dashboard.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/dashboard', dashboardModule.default)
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

  describe('GET /api/admin/dashboard/realtime', () => {
    it('should return 200 with realtime stats', async () => {
      mockGetRealtimeStats.mockResolvedValue({ onlineUsers: 10, activeRooms: 3 })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/dashboard/realtime`,
        'GET',
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: { onlineUsers: 10, activeRooms: 3 } })
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/dashboard/realtime`,
        'GET',
      )

      expect(status).toBe(401)
    })
  })

  describe('GET /api/admin/dashboard/stats', () => {
    it('should return 200 with dashboard stats', async () => {
      const mockStats = {
        dau: 100,
        weeklyNewUsers: 15,
        cdkRedemptionRate: 25,
        cdkTotalGenerated: 200,
        cdkTotalUsed: 50,
        expiringVips: [],
        anomalousLogins: [],
      }
      mockGetDashboardStats.mockResolvedValue(mockStats)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/dashboard/stats`,
        'GET',
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: mockStats })
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/dashboard/stats`,
        'GET',
      )

      expect(status).toBe(401)
    })
  })
})
