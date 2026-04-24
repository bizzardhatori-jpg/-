import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../../middleware/errorHandler.js'

const { mockLoginAdmin, mockAdminAuthMiddleware, mockRedisClient } = vi.hoisted(() => ({
  mockLoginAdmin: vi.fn(),
  mockAdminAuthMiddleware: vi.fn(),
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}))

vi.mock('../../services/adminAuthService.js', () => ({
  loginAdmin: (...args: unknown[]) => mockLoginAdmin(...args),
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
  method: 'GET' | 'POST',
  body?: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const options: http.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname,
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

describe('admin auth routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    const authModule = await import('./auth.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/auth', authModule.default)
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

  describe('POST /api/admin/auth/login', () => {
    it('should return 200 with token and admin on successful login', async () => {
      mockLoginAdmin.mockResolvedValue({
        token: 'admin-jwt-token',
        admin: { id: 1, username: 'admin' },
      })

      const { status, body } = await httpRequest(`${baseUrl}/api/admin/auth/login`, 'POST', {
        username: 'admin',
        password: 'admin123',
      })

      expect(status).toBe(200)
      expect(body).toEqual({
        code: 200,
        data: {
          token: 'admin-jwt-token',
          admin: { id: 1, username: 'admin' },
        },
      })
    })

    it('should return 401 on invalid credentials', async () => {
      mockLoginAdmin.mockRejectedValue(
        new AppError(401, 'INVALID_CREDENTIALS', '账号或密码错误')
      )

      const { status, body } = await httpRequest(`${baseUrl}/api/admin/auth/login`, 'POST', {
        username: 'admin',
        password: 'wrong',
      })

      expect(status).toBe(401)
      expect(body.error).toBe('INVALID_CREDENTIALS')
      expect(body.message).toBe('账号或密码错误')
    })

    it('should return 400 on empty parameters', async () => {
      mockLoginAdmin.mockRejectedValue(
        new AppError(400, 'VALIDATION_ERROR', '请输入账号和密码')
      )

      const { status, body } = await httpRequest(`${baseUrl}/api/admin/auth/login`, 'POST', {
        username: '',
        password: '',
      })

      expect(status).toBe(400)
      expect(body.error).toBe('VALIDATION_ERROR')
    })
  })

  describe('POST /api/admin/auth/logout', () => {
    it('should return 200 and delete Redis session on successful logout', async () => {
      mockAdminAuthMiddleware.mockImplementation((req: { admin?: unknown }, _res: unknown, next: () => void) => {
        req.admin = { adminId: 1, username: 'admin' }
        next()
      })
      mockRedisClient.del.mockResolvedValue(1)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/auth/logout`,
        'POST',
        {},
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: { message: '登出成功' } })
      expect(mockRedisClient.del).toHaveBeenCalledWith('admin:1:session')
    })

    it('should return 401 when no token provided', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/auth/logout`,
        'POST',
      )

      expect(status).toBe(401)
      expect(body.error).toBe('NOT_ADMIN')
    })
  })
})
