import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../middleware/errorHandler.js'

const { mockGenerateCaptcha, mockRegisterUser, mockLoginUser, mockActivateCdk, mockAuthMiddleware } = vi.hoisted(() => ({
  mockGenerateCaptcha: vi.fn(),
  mockRegisterUser: vi.fn(),
  mockLoginUser: vi.fn(),
  mockActivateCdk: vi.fn(),
  mockAuthMiddleware: vi.fn(),
}))

vi.mock('../services/captchaService.js', () => ({
  generateCaptcha: (...args: unknown[]) => mockGenerateCaptcha(...args),
}))

vi.mock('../services/authService.js', () => ({
  registerUser: (...args: unknown[]) => mockRegisterUser(...args),
  loginUser: (...args: unknown[]) => mockLoginUser(...args),
}))

vi.mock('../middleware/rateLimiter.js', () => ({
  registerRateLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}))

vi.mock('../services/cdkService.js', () => ({
  activateCdk: (...args: unknown[]) => mockActivateCdk(...args),
}))

vi.mock('../middleware/authMiddleware.js', () => ({
  authMiddleware: (...args: unknown[]) => mockAuthMiddleware(...args),
}))

vi.mock('../config/logger.js', () => ({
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

describe('auth routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    const authModule = await import('./auth.js')
    const app = express()
    app.use(express.json())
    app.use('/api/auth', authModule.default)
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

  describe('GET /api/auth/captcha', () => {
    it('should return captcha data on success', async () => {
      mockGenerateCaptcha.mockResolvedValue({ captchaId: 'id-1', svg: '<svg/>' })

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/captcha`, 'GET')

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: { captchaId: 'id-1', svg: '<svg/>' } })
    })

    it('should return 500 on service error', async () => {
      mockGenerateCaptcha.mockRejectedValue(new Error('Redis down'))

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/captcha`, 'GET')

      expect(status).toBe(500)
      expect(body.code).toBe(500)
    })
  })

  describe('POST /api/auth/register', () => {
    it('should return 201 on successful registration', async () => {
      mockRegisterUser.mockResolvedValue({ userId: 1, username: 'testuser' })

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/register`, 'POST', {
        username: 'testuser',
        password: 'pass123',
        captchaId: 'cap-id',
        captchaAnswer: 'abcd',
      })

      expect(status).toBe(201)
      expect(body).toEqual({ code: 201, data: { userId: 1, username: 'testuser' } })
    })

    it('should return 400 on captcha error', async () => {
      mockRegisterUser.mockRejectedValue(new AppError(400, 'CAPTCHA_INVALID', '验证码错误'))

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/register`, 'POST', {
        username: 'testuser',
        password: 'pass123',
        captchaId: 'cap-id',
        captchaAnswer: 'wrong',
      })

      expect(status).toBe(400)
      expect(body.error).toBe('CAPTCHA_INVALID')
    })

    it('should return 409 on duplicate username', async () => {
      mockRegisterUser.mockRejectedValue(new AppError(409, 'USERNAME_EXISTS', '该用户名已被注册'))

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/register`, 'POST', {
        username: 'existing',
        password: 'pass123',
        captchaId: 'cap-id',
        captchaAnswer: 'abcd',
      })

      expect(status).toBe(409)
      expect(body.error).toBe('USERNAME_EXISTS')
    })
  })

  describe('POST /api/auth/login', () => {
    it('should return 200 with token and user on successful login', async () => {
      mockLoginUser.mockResolvedValue({
        token: 'jwt-token',
        user: {
          id: 1,
          username: 'player001',
          isVip: true,
          vipExpireAt: '2026-04-15T00:00:00.000Z',
        },
      })

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/login`, 'POST', {
        username: 'player001',
        password: 'pass123',
      })

      expect(status).toBe(200)
      expect(body).toEqual({
        code: 200,
        data: {
          token: 'jwt-token',
          user: {
            id: 1,
            username: 'player001',
            isVip: true,
            vipExpireAt: '2026-04-15T00:00:00.000Z',
          },
        },
      })
    })

    it('should return 401 on invalid credentials', async () => {
      mockLoginUser.mockRejectedValue(
        new AppError(401, 'INVALID_CREDENTIALS', '账号或密码错误')
      )

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/login`, 'POST', {
        username: 'player001',
        password: 'wrong',
      })

      expect(status).toBe(401)
      expect(body.error).toBe('INVALID_CREDENTIALS')
      expect(body.message).toBe('账号或密码错误')
    })

    it('should return 400 on missing input', async () => {
      mockLoginUser.mockRejectedValue(
        new AppError(400, 'VALIDATION_ERROR', '请输入账号和密码')
      )

      const { status, body } = await httpRequest(`${baseUrl}/api/auth/login`, 'POST', {
        username: '',
        password: '',
      })

      expect(status).toBe(400)
      expect(body.error).toBe('VALIDATION_ERROR')
    })
  })

  describe('POST /api/auth/activate-cdk', () => {
    beforeEach(() => {
      // 模拟 authMiddleware：注入 req.user 后调用 next()
      mockAuthMiddleware.mockImplementation((req: { user?: unknown }, _res: unknown, next: () => void) => {
        req.user = { userId: 1, username: 'player001', isVip: false }
        next()
      })
    })

    it('should return 200 with new token on successful activation', async () => {
      mockActivateCdk.mockResolvedValue({
        token: 'new-jwt-token',
        isVip: true,
        vipExpireAt: '2026-04-16T12:00:00.000Z',
      })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/auth/activate-cdk`,
        'POST',
        { cdkCode: 'ABCD-1234-EFGH-5678' },
        { Authorization: 'Bearer mock-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({
        code: 200,
        data: {
          token: 'new-jwt-token',
          isVip: true,
          vipExpireAt: '2026-04-16T12:00:00.000Z',
        },
      })
      expect(mockActivateCdk).toHaveBeenCalledWith(1, 'ABCD-1234-EFGH-5678')
    })

    it('should return 400 on CDK_INVALID error', async () => {
      mockActivateCdk.mockRejectedValue(
        new AppError(400, 'CDK_INVALID', '该卡密不存在或已作废')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/auth/activate-cdk`,
        'POST',
        { cdkCode: 'BAD-CDK' },
        { Authorization: 'Bearer mock-token' },
      )

      expect(status).toBe(400)
      expect(body.error).toBe('CDK_INVALID')
      expect(body.message).toBe('该卡密不存在或已作废')
    })

    it('should return 400 on CDK_USED error', async () => {
      mockActivateCdk.mockRejectedValue(
        new AppError(400, 'CDK_USED', '该卡密已被使用')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/auth/activate-cdk`,
        'POST',
        { cdkCode: 'USED-CDK' },
        { Authorization: 'Bearer mock-token' },
      )

      expect(status).toBe(400)
      expect(body.error).toBe('CDK_USED')
    })

    it('should return 429 on CDK_LOCKED error', async () => {
      mockActivateCdk.mockRejectedValue(
        new AppError(429, 'CDK_LOCKED', '激活尝试过于频繁，请 30 分钟后再试')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/auth/activate-cdk`,
        'POST',
        { cdkCode: 'ANY-CDK' },
        { Authorization: 'Bearer mock-token' },
      )

      expect(status).toBe(429)
      expect(body.error).toBe('CDK_LOCKED')
    })

    it('should return 401 when authMiddleware rejects (no token)', async () => {
      mockAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'TOKEN_EXPIRED', '登录已过期，请重新登录'))
      })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/auth/activate-cdk`,
        'POST',
        { cdkCode: 'ANY-CDK' },
      )

      expect(status).toBe(401)
      expect(body.error).toBe('TOKEN_EXPIRED')
    })
  })
})
