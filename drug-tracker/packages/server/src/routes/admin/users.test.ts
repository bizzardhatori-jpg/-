import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../../middleware/errorHandler.js'

const { mockListUsers, mockBanVip, mockAdminAuthMiddleware } = vi.hoisted(() => ({
  mockListUsers: vi.fn(),
  mockBanVip: vi.fn(),
  mockAdminAuthMiddleware: vi.fn(),
}))

vi.mock('../../services/adminUserService.js', () => ({
  listUsers: (...args: unknown[]) => mockListUsers(...args),
  banVip: (...args: unknown[]) => mockBanVip(...args),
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
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

describe('admin users routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    mockAdminAuthMiddleware.mockImplementation((req: { admin?: unknown }, _res: unknown, next: () => void) => {
      req.admin = { adminId: 1, username: 'admin' }
      next()
    })

    const usersModule = await import('./users.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/users', usersModule.default)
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

  describe('GET /api/admin/users', () => {
    it('should return 200 with paginated result', async () => {
      const mockResult = {
        items: [{ id: 1, username: 'user1', isVip: true }],
        total: 1,
        page: 1,
        pageSize: 20,
      }
      mockListUsers.mockResolvedValue(mockResult)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/users`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: mockResult })
    })

    it('should pass username search param', async () => {
      mockListUsers.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 })

      await httpRequest(
        `${baseUrl}/api/admin/users?username=test`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(mockListUsers).toHaveBeenCalledWith(
        expect.objectContaining({ username: 'test' })
      )
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/users`,
        'GET',
      )

      expect(status).toBe(401)
    })
  })

  describe('PUT /api/admin/users/:userId/ban-vip', () => {
    it('should return 200 on successful ban', async () => {
      mockBanVip.mockResolvedValue({ userId: 1, username: 'user1' })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/users/1/ban-vip`,
        'PUT',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: { userId: 1, username: 'user1' } })
      expect(mockBanVip).toHaveBeenCalledWith(1, { id: 1, username: 'admin' })
    })

    it('should return 400 when user not found', async () => {
      mockBanVip.mockRejectedValue(
        new AppError(400, 'VALIDATION_ERROR', '用户不存在')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/users/999/ban-vip`,
        'PUT',
        undefined,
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
        `${baseUrl}/api/admin/users/1/ban-vip`,
        'PUT',
      )

      expect(status).toBe(401)
    })
  })
})
